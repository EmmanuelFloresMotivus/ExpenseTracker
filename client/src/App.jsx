import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  DollarSign, List, PlusCircle, Share2, CornerDownLeft, CheckCircle, Clock, XCircle, Users, Eye, Edit
} from 'lucide-react'; // Iconos modernos

// --- CONFIGURACIÓN DE ACCESO AL API LOCAL ---
const API_BASE_URL = 'http://localhost:3001/api/expenses';

// ID de usuario predeterminado. Ahora manejado por useState.
const DEFAULT_USER_ID = 'user-dev-123'; 

// Función auxiliar para formatear la fecha (adaptada para recibir strings de fecha)
const formatDate = (dateString) => {
  if (!dateString) return 'N/A';
  // Crea un objeto Date. Si viene de PostgreSQL, debería ser un string ISO
  const date = new Date(dateString); 
  return date.toLocaleDateString('es-ES', { 
    year: 'numeric', month: 'short', day: 'numeric' 
  });
};

// --- ESTILOS COMPARTIDOS (TAILWIND CSS) ---
const buttonClass = "w-full sm:w-auto px-4 py-2 font-semibold rounded-xl transition duration-150 ease-in-out flex items-center justify-center space-x-2";
const inputClass = "w-full p-3 border border-gray-300 rounded-xl focus:ring-blue-500 focus:border-blue-500 transition duration-150";
// Clase de input específica para el formulario de pago, con mejor contraste
const paymentInputClass = "w-full p-3 border border-blue-400 bg-white rounded-xl focus:ring-blue-600 focus:border-blue-600 transition duration-150 shadow-sm text-gray-800";


// --- COMPONENTE PRINCIPAL DE LA APLICACIÓN ---

// Nuevo componente para cambiar de usuario
const UserSwitcher = ({ userId, setUserId, fetchExpenses }) => {
    const [isEditing, setIsEditing] = useState(false);
    const [tempId, setTempId] = useState(userId);

    const handleSave = () => {
        if (tempId.trim() && tempId !== userId) {
            setUserId(tempId.trim());
            setIsEditing(false);
            // Llama a fetchExpenses para recargar la lista con el nuevo ID
            fetchExpenses();
        } else {
            setIsEditing(false);
        }
    };

    if (isEditing) {
        return (
            <div className="flex items-center space-x-2 p-2 bg-yellow-100 rounded-lg shadow-sm w-full max-w-xs absolute right-4 top-16 sm:static sm:w-auto">
                <input
                    type="text"
                    value={tempId}
                    onChange={(e) => setTempId(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleSave()}
                    className="p-1 border border-yellow-300 rounded-md text-sm w-full"
                    placeholder="Nuevo User ID"
                />
                <button onClick={handleSave} className="text-sm px-2 py-1 bg-yellow-600 text-white rounded-md hover:bg-yellow-700">
                    Guardar
                </button>
            </div>
        );
    }

    return (
        <div className="text-sm text-gray-500 flex items-center space-x-1 cursor-pointer hover:text-blue-600 transition duration-150" onClick={() => setIsEditing(true)} title="Haz clic para cambiar de usuario">
            <Users size={16} />
            <span className="truncate max-w-[80px] sm:max-w-none font-semibold text-gray-700">
                ID Activo: {userId}
            </span>
            <Edit size={14} className="ml-1" />
        </div>
    );
};


const App = () => {
  const [userId, setUserId] = useState(DEFAULT_USER_ID); // Ahora es un estado
  const [expenses, setExpenses] = useState([]);
  const [currentView, setCurrentView] = useState('list'); // 'list', 'add', 'detail', 'share_view', 'share_input'
  const [selectedExpense, setSelectedExpense] = useState(null);
  const [shareKeyInput, setShareKeyInput] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [fetchError, setFetchError] = useState(null);

  // --- LÓGICA DE DATOS Y AYUDANTES ---

  // Calcula el progreso de un gasto
  const calculateProgress = useCallback((expense) => {
    // Los pagos ahora pueden ser objetos simples sin método .toDate()
    const totalPaid = (expense.payments || []).reduce((sum, payment) => sum + (Number(payment.amount) || 0), 0);
    const remaining = expense.totalAmount - totalPaid;
    const progress = (totalPaid / expense.totalAmount) * 100;

    return {
      totalPaid,
      remaining: Math.max(0, remaining), 
      progress: Math.min(100, progress),
      isCompleted: remaining <= 0.01,
    };
  }, []);
  
  // Función para obtener los gastos del usuario desde el API
  const fetchExpenses = useCallback(async () => {
    setIsLoading(true);
    setFetchError(null);
    try {
        // Solicitamos solo los gastos del usuario actual (filtrado en el backend)
        const response = await fetch(`${API_BASE_URL}?userId=${userId}`);
        if (!response.ok) {
            throw new Error(`Error ${response.status}: No se pudo cargar la lista de gastos.`);
        }
        let fetchedData = await response.json();
        
        // Aseguramos que los pagos estén ordenados por fecha de forma descendente (más reciente primero)
        const expensesWithSortedPayments = fetchedData.map(expense => ({
            ...expense,
            payments: expense.payments ? expense.payments.sort((a, b) => new Date(b.date) - new Date(a.date)) : [],
        }));

        setExpenses(expensesWithSortedPayments);
    } catch (error) {
        console.error("Error al obtener gastos:", error);
        setFetchError("Error de conexión con el servidor (Node/Postgres). Asegúrate de que el servidor esté corriendo en el puerto 3001.");
        setExpenses([]);
    } finally {
        setIsLoading(false);
    }
  }, [userId]);

  // Ejecutar la carga de gastos al inicio y cuando cambia el userId
  useEffect(() => {
    fetchExpenses();
  }, [fetchExpenses, userId]); 


  // Encontrar gasto por clave de compartir (vía API)
  const findExpenseByShareKey = async (key) => {
    try {
      const response = await fetch(`${API_BASE_URL}/shared/${key}`);
      
      // El backend devuelve 404 y un JSON de null si no lo encuentra.
      if (response.status === 404) {
          return null;
      }
      
      if (!response.ok) {
        // Error diferente a 404 (ej. 500)
        console.error(`Error al buscar por clave. Estado: ${response.status}`);
        return null; 
      }

      const expense = await response.json();
      
      if (!expense) return null;
      
      // Aseguramos que los pagos estén ordenados
      expense.payments = expense.payments ? expense.payments.sort((a, b) => new Date(b.date) - new Date(a.date)) : [];
      
      return expense;

    } catch (error) {
      console.error("Error al buscar por clave de compartir:", error);
      // Devolvemos null en caso de error de red o parseo
      return null;
    }
  };
  
  // --- FUNCIONES CRUD (API) ---

  // Añadir nuevo gasto (API POST)
  const handleAddExpense = async (description, totalAmount) => {
    try {
      const response = await fetch(API_BASE_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ownerId: userId,
          description: description,
          totalAmount: Number(totalAmount),
        }),
      });

      if (!response.ok) {
        throw new Error(`Error ${response.status}: No se pudo guardar el gasto.`);
      }
      
      await response.json(); // Leer la respuesta (opcional)
      await fetchExpenses(); // Recargar la lista
      setCurrentView('list');
    } catch (error) {
      console.error("Error al agregar gasto:", error);
      alert("Error al guardar el gasto. Revisa la consola del servidor.");
    }
  };

  // Añadir nuevo pago a un gasto existente (API PUT)
  const handleAddPayment = async (expenseId, paymentAmount, paymentDescription) => {
    try {
      const response = await fetch(`${API_BASE_URL}/${expenseId}/payment`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount: Number(paymentAmount),
          description: paymentDescription || 'Pago sin descripción',
        }),
      });

      if (!response.ok) {
        throw new Error(`Error ${response.status}: No se pudo registrar el pago.`);
      }

      const updatedExpense = await response.json();

      // Sincronizar el estado local con la respuesta del servidor
      setExpenses(prevExpenses => prevExpenses.map(exp => 
        exp.id === expenseId ? {...exp, ...updatedExpense, payments: updatedExpense.payments.sort((a, b) => new Date(b.date) - new Date(a.date))} : exp
      ));
      
      // Actualizar el gasto seleccionado si es el que estamos viendo
      setSelectedExpense(prev => ({
          ...prev, 
          ...updatedExpense, // Aseguramos que todos los campos se actualicen
          payments: updatedExpense.payments.sort((a, b) => new Date(b.date) - new Date(a.date))
      }));
      

    } catch (error) {
      console.error("Error al agregar pago:", error);
      alert("Error al registrar el pago. Revisa la consola del servidor.");
    }
  };

  // --- PANTALLAS (COMPONENTES DE VISTA) ---

  const Header = ({ title, backAction = null }) => (
    <header className="flex items-center justify-between p-4 bg-white border-b border-gray-200 sticky top-0 z-10 shadow-sm relative"> {/* Relative para posicionar UserSwitcher */}
      <div className='flex items-center space-x-2'>
        {backAction && (
          <button onClick={backAction} className="text-gray-600 hover:text-blue-600 p-2 rounded-full transition duration-150">
            <CornerDownLeft size={24} />
          </button>
        )}
        <h1 className="text-2xl font-bold text-gray-800">{title}</h1>
      </div>
      {/* Integración del UserSwitcher */}
      <UserSwitcher userId={userId} setUserId={setUserId} fetchExpenses={fetchExpenses} />
    </header>
  );

  // Pantalla 1: Lista de Gastos
  const ExpenseList = () => (
    <div className="p-4 space-y-4">
      <div className="flex justify-between items-center mb-4">
        <h2 className="text-xl font-semibold text-gray-700">Tus Registros de Gasto ({expenses.length})</h2>
        <button 
          onClick={() => setCurrentView('add')}
          className={`${buttonClass} bg-blue-600 text-white hover:bg-blue-700`}
        >
          <PlusCircle size={20} />
          <span className='hidden sm:inline'>Nuevo Gasto</span>
        </button>
      </div>
      
      <button 
          onClick={() => setCurrentView('share_input')}
          className={`${buttonClass} bg-indigo-600 text-white hover:bg-indigo-700`}
        >
          <Eye size={20} />
          Ver Gasto Compartido
        </button>
        
      {fetchError && (
        <div className="bg-red-100 p-3 rounded-xl border border-red-300 text-red-700">
            <XCircle size={18} className="inline mr-2" />
            {fetchError}
        </div>
      )}

      {expenses.length === 0 && !isLoading && !fetchError ? (
        <p className="text-center text-gray-500 py-10">
          Aún no tienes gastos registrados. ¡Empieza agregando uno!
        </p>
      ) : (
        <div className="space-y-3">
          {expenses.map(expense => {
            const { remaining, progress, isCompleted } = calculateProgress(expense);
            
            return (
              <div 
                key={expense.id} 
                className={`bg-white p-4 rounded-xl shadow-lg cursor-pointer transition duration-150 hover:shadow-xl border-l-4 ${isCompleted ? 'border-green-500' : 'border-blue-500'}`}
                onClick={() => {
                  setSelectedExpense(expense);
                  setCurrentView('detail');
                }}
              >
                <div className="flex justify-between items-start">
                  <h3 className="text-lg font-bold truncate max-w-[70%] text-gray-800">{expense.description}</h3>
                  <p className={`text-sm font-semibold px-2 py-1 rounded-full ${isCompleted ? 'bg-green-100 text-green-700' : 'bg-yellow-100 text-yellow-700'}`}>
                    {isCompleted ? 'PAGADO' : 'PENDIENTE'}
                  </p>
                </div>
                <div className="mt-2 text-sm text-gray-600">
                  <p>Total: **${expense.totalAmount.toFixed(2)}**</p>
                  <p className='font-medium'>Falta por pagar: **${remaining.toFixed(2)}**</p>
                </div>
                
                {/* Barra de progreso */}
                <div className="w-full bg-gray-200 rounded-full h-2.5 mt-3">
                  <div 
                    className="h-2.5 rounded-full" 
                    style={{ 
                      width: `${progress}%`, 
                      backgroundColor: isCompleted ? '#10B981' : '#3B82F6' // verde o azul
                    }}
                  ></div>
                </div>
                <p className="text-xs text-right mt-1 text-gray-500">{progress.toFixed(1)}% Pagado</p>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );

  // Pantalla 2: Agregar Gasto
  const AddExpenseForm = () => {
    const [description, setDescription] = useState('');
    const [amount, setAmount] = useState('');

    const handleSubmit = (e) => {
      e.preventDefault();
      if (description.trim() && Number(amount) > 0) {
        handleAddExpense(description.trim(), amount);
      }
    };

    return (
      <div className="p-4 max-w-lg mx-auto">
        <h2 className="text-2xl font-bold mb-6 text-gray-800">Registrar Nuevo Gasto</h2>
        <form onSubmit={handleSubmit} className="space-y-4 bg-white p-6 rounded-xl shadow-lg">
          <div>
            <label htmlFor="description" className="block text-sm font-medium text-gray-700 mb-1">Descripción del Gasto</label>
            <input
              id="description"
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Ej: Televisor nuevo, Pago de coche"
              className={inputClass}
              required
            />
          </div>
          <div>
            <label htmlFor="amount" className="block text-sm font-medium text-gray-700 mb-1">Monto Total ($)</label>
            <input
              id="amount"
              type="number"
              step="0.01"
              min="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="1200.50"
              className={inputClass}
              required
            />
          </div>
          <button type="submit" className={`${buttonClass} bg-green-600 text-white hover:bg-green-700`}>
            <PlusCircle size={20} />
            Guardar Gasto
          </button>
        </form>
      </div>
    );
  };

  // Pantalla 3: Detalle y Pagos
  const ExpenseDetail = () => {
    const [newPaymentAmount, setNewPaymentAmount] = useState('');
    const [newPaymentDescription, setNewPaymentDescription] = useState(''); 
    
    // Usamos useMemo para garantizar que el cálculo solo se ejecute si el gasto cambia
    const currentExpense = useMemo(() => expenses.find(e => e.id === selectedExpense?.id) || selectedExpense, [expenses, selectedExpense]);
    
    if (!currentExpense) {
      if (selectedExpense) {
        setCurrentView('list'); 
      }
      return null;
    }

    const { totalPaid, remaining, progress, isCompleted } = calculateProgress(currentExpense);
    const isOwner = currentExpense.ownerId === userId; 

    const handlePaymentSubmit = (e) => {
      e.preventDefault();
      const payment = Number(newPaymentAmount);
      const description = newPaymentDescription.trim(); 
      
      if (payment > 0 && currentExpense.id) {
        const paymentToSend = Math.min(payment, remaining); 
        handleAddPayment(currentExpense.id, paymentToSend, description); 
        setNewPaymentAmount('');
        setNewPaymentDescription(''); 
      }
    };
    
    // Función para copiar la clave de compartir al portapapeles
    const copyShareKey = () => {
      if (currentExpense.shareKey) {
        try {
          const tempInput = document.createElement("textarea");
          tempInput.value = currentExpense.shareKey;
          document.body.appendChild(tempInput);
          tempInput.select();
          document.execCommand('copy');
          document.body.removeChild(tempInput);
          alert('Clave de compartir copiada: ' + currentExpense.shareKey); 
        } catch (err) {
          console.error('No se pudo copiar el texto', err);
          alert('Error al copiar. Clave: ' + currentExpense.shareKey);
        }
      }
    };

    return (
      <div className="p-4 space-y-6 max-w-xl mx-auto">
        <h2 className="text-3xl font-extrabold text-blue-600 border-b pb-2 mb-4">{currentExpense.description}</h2>
        
        {/* Información General y Progreso */}
        <div className="bg-white p-6 rounded-xl shadow-lg border border-gray-100 space-y-3">
          <p className="text-sm font-medium text-gray-500 flex items-center"><DollarSign size={18} className="mr-2 text-blue-500" /> Monto Total: <span className="text-xl font-bold ml-2 text-gray-800">${currentExpense.totalAmount.toFixed(2)}</span></p>
          <div className="flex justify-between text-base font-semibold">
            <p className="text-green-600 flex items-center"><CheckCircle size={18} className="mr-1" /> Pagado: ${totalPaid.toFixed(2)}</p>
            <p className="text-red-500 flex items-center"><Clock size={18} className="mr-1" /> Pendiente: ${remaining.toFixed(2)}</p>
          </div>

          <div className="w-full bg-gray-200 rounded-full h-3 mt-3">
            <div 
              className="h-3 rounded-full transition-all duration-500" 
              style={{ 
                width: `${progress}%`, 
                backgroundColor: isCompleted ? '#10B981' : '#3B82F6' // verde o azul
              }}
            ></div>
          </div>
          <p className="text-lg font-bold text-center mt-2 text-gray-700">{progress.toFixed(1)}% de Progreso</p>
        </div>
        
        {/* Compartir Avance */}
        <div className="bg-gray-50 p-4 rounded-xl shadow-inner border border-dashed border-gray-300">
          <p className="font-semibold text-gray-700 flex items-center mb-2"><Share2 size={18} className="mr-2 text-indigo-500" /> Comparte el Avance de Pago</p>
          <div className="flex flex-col sm:flex-row space-y-2 sm:space-y-0 sm:space-x-2">
            <div className="flex-grow bg-white p-3 border border-indigo-300 rounded-xl font-mono text-gray-800 text-center truncate">
              {currentExpense.shareKey}
            </div>
            <button 
              onClick={copyShareKey}
              className={`${buttonClass} bg-indigo-500 text-white hover:bg-indigo-600 flex-shrink-0`}
            >
              Copiar Clave
            </button>
          </div>
          <p className="text-xs mt-2 text-gray-500">Cualquier usuario con esta clave podrá ver el progreso de tus pagos.</p>
        </div>


        {/* Formulario para Agregar Pago (Solo para el dueño) */}
        {isOwner && remaining > 0.01 && (
          <form onSubmit={handlePaymentSubmit} className="space-y-3 bg-blue-100 p-4 rounded-xl shadow-inner border-blue-300 border">
            <h3 className="text-lg font-bold text-blue-800">Registrar Nuevo Pago</h3>
            
            {/* Campo de Monto */}
            <div>
              <label htmlFor="paymentAmount" className="block text-sm font-medium text-blue-800 mb-1">Monto del Pago ($)</label>
              <input
                id="paymentAmount"
                type="number"
                step="0.01"
                min="0.01"
                max={remaining.toFixed(2)}
                value={newPaymentAmount}
                onChange={(e) => setNewPaymentAmount(e.target.value)}
                placeholder={`Monto (Máx: ${remaining.toFixed(2)})`}
                className={paymentInputClass} /* APLICANDO NUEVA CLASE AQUÍ */
                required
              />
            </div>

            {/* Campo de Descripción del Pago */}
            <div>
              <label htmlFor="paymentDescription" className="block text-sm font-medium text-blue-800 mb-1">Descripción del Pago (Opcional)</label>
              <input
                id="paymentDescription"
                type="text"
                value={newPaymentDescription}
                onChange={(e) => setNewPaymentDescription(e.target.value)}
                placeholder="Ej: Transferencia, Pago en efectivo..."
                className={paymentInputClass} /* Y AQUÍ */
              />
            </div>

            <button type="submit" className={`${buttonClass} bg-blue-600 text-white hover:bg-blue-700`}>
              Pagar
            </button>
            
            {newPaymentAmount > remaining && (
                <p className='text-xs text-red-500'>El monto excede lo restante. Se ajustará al máximo pendiente.</p>
            )}
          </form>
        )}
        {isOwner && isCompleted && (
             <div className="bg-green-100 p-4 rounded-xl border border-green-300 text-center">
                 <p className="text-lg font-bold text-green-800 flex items-center justify-center space-x-2">
                    <CheckCircle size={20} /> ¡Gasto Completamente Pagado!
                 </p>
             </div>
        )}

        {/* Historial de Pagos */}
        {isOwner && ( /* MODIFICACIÓN APLICADA AQUÍ: Solo se muestra si es el dueño */
          <div className="mt-6">
            <h3 className="text-xl font-bold text-gray-700 mb-3 flex items-center"><List size={20} className="mr-2 text-gray-500" /> Historial de Pagos ({currentExpense.payments?.length || 0})</h3>
            <ul className="space-y-2">
              {currentExpense.payments && currentExpense.payments.length > 0 ? (
                currentExpense.payments.map((payment, index) => (
                  // Usamos el ID del pago si estuviera disponible, sino el índice
                  <li key={payment.id || index} className="flex justify-between items-center bg-white p-3 rounded-xl shadow-md border-l-4 border-green-400">
                    <div>
                      <span className="font-semibold text-gray-800 block">${Number(payment.amount).toFixed(2)}</span>
                      {/* Mostrar la descripción del pago */}
                      <span className="text-xs text-gray-600 italic">{payment.description}</span>
                    </div>
                    <span className="text-sm text-gray-500">{formatDate(payment.date)}</span>
                  </li>
                ))
              ) : (
                <p className="text-gray-500 italic">Aún no hay pagos registrados.</p>
              )}
            </ul>
          </div>
        )}
      </div>
    );
  };
  
  // Pantalla 4: Vista de Gasto Compartido
  const ShareViewer = () => {
    const [viewingExpense, setViewingExpense] = useState(null);
    const [viewLoading, setViewLoading] = useState(false);
    const [viewError, setViewError] = useState(null);

    const handleSearch = async (e) => {
        e.preventDefault();
        setViewLoading(true);
        setViewError(null);
        setViewingExpense(null);
        
        // La clave es siempre en mayúsculas de 8 caracteres
        const keyToSearch = shareKeyInput.toUpperCase().trim();
        
        const expense = await findExpenseByShareKey(keyToSearch);
        
        if (expense && expense.id) { // Aseguramos que el objeto tiene un ID
            setViewingExpense(expense);
            // No limpiamos el input para que el usuario pueda intentar otra búsqueda
        } else {
            setViewError("No se encontró ningún gasto con esa clave. Verifica la clave.");
            setViewingExpense(null);
        }
        setViewLoading(false);
    }
    
    // Calcular progreso para la vista compartida
    const progressData = viewingExpense ? calculateProgress(viewingExpense) : null;


    return (
        <div className="p-4 max-w-lg mx-auto space-y-4">
            <h2 className="text-2xl font-bold mb-4 text-gray-800">Ver Avance Compartido</h2>
            <form onSubmit={handleSearch} className='bg-white p-6 rounded-xl shadow-lg space-y-3'>
                <label htmlFor="shareKey" className="block text-sm font-medium text-gray-700 mb-1">Ingresa la Clave de Compartir (8 dígitos)</label>
                <div className='flex space-x-2'>
                    <input
                        id="shareKey"
                        type="text"
                        value={shareKeyInput}
                        onChange={(e) => setShareKeyInput(e.target.value.toUpperCase().slice(0, 8))}
                        placeholder="EJ: A1B2C3D4"
                        className={inputClass}
                        maxLength={8}
                        required
                    />
                    <button 
                      type="submit" 
                      className={`${buttonClass} bg-indigo-600 text-white hover:bg-indigo-700`}
                      disabled={viewLoading || shareKeyInput.length !== 8}
                    >
                        {viewLoading ? 'Buscando...' : 'Buscar'}
                    </button>
                </div>
            </form>
            
            {viewError && (
                <div className="bg-red-100 p-3 rounded-xl border border-red-300 text-red-700">
                    <XCircle size={18} className="inline mr-2" />
                    {viewError}
                </div>
            )}
            
            {viewingExpense && progressData && (
                <div className="bg-white p-6 rounded-xl shadow-lg border-l-4 border-indigo-500 space-y-4">
                    <h3 className="text-xl font-extrabold text-indigo-700">{viewingExpense.description}</h3>
                    <p className="text-sm text-gray-600">Total del Gasto: **${viewingExpense.totalAmount.toFixed(2)}**</p>
                    
                    <div className="flex justify-between text-base font-semibold">
                        <p className="text-green-600">Pagado: ${progressData.totalPaid.toFixed(2)}</p>
                        <p className="text-red-500">Pendiente: ${progressData.remaining.toFixed(2)}</p>
                    </div>

                    <div className="w-full bg-gray-200 rounded-full h-3">
                        <div 
                        className="h-3 rounded-full" 
                        style={{ 
                            width: `${progressData.progress}%`, 
                            backgroundColor: progressData.isCompleted ? '#10B981' : '#6366F1'
                        }}
                        ></div>
                    </div>
                    <p className="text-lg font-bold text-center mt-2 text-gray-700">{progressData.progress.toFixed(1)}% de Progreso</p>
                    
                    {/* El historial de pagos se MUESTRA aquí para la vista de invitado, lo cual es correcto */}
                    <h4 className="text-base font-semibold mt-4 border-t pt-3">Historial de Pagos</h4>
                     <ul className="space-y-2 text-sm max-h-40 overflow-y-auto">
                        {viewingExpense.payments && viewingExpense.payments.length > 0 ? (
                        viewingExpense.payments.map((payment, index) => (
                            <li key={payment.id || index} className="flex justify-between items-center bg-gray-50 p-2 rounded-lg">
                                <div>
                                    <span className="font-medium text-gray-800 block">${Number(payment.amount).toFixed(2)}</span>
                                    {/* Mostrar la descripción en la vista compartida */}
                                    <span className="text-xs text-gray-600 italic">{payment.description}</span>
                                </div>
                            <span className="text-xs text-gray-500">{formatDate(payment.date)}</span>
                            </li>
                        ))
                        ) : (
                        <p className="text-gray-500 italic text-sm">Aún no hay pagos registrados.</p>
                        )}
                     </ul>
                     <p className='text-xs text-center text-gray-400 mt-4'>Última actualización: {formatDate(new Date())}</p>
                </div>
            )}
        </div>
    );
  };


  // Renderizado principal basado en la vista actual
  let content;
  let headerTitle = "Control de Pagos y Gastos (Local)";
  let backAction = null;

  switch (currentView) {
    case 'add':
      content = <AddExpenseForm />;
      headerTitle = "Nuevo Gasto";
      backAction = () => setCurrentView('list');
      break;
    case 'detail':
      content = <ExpenseDetail />;
      headerTitle = "Detalle del Gasto";
      backAction = () => {
        setSelectedExpense(null);
        setCurrentView('list');
      }
      break;
    case 'share_input':
      content = <ShareViewer />;
      headerTitle = "Ver Gasto Compartido";
      backAction = () => setCurrentView('list');
      break;
    case 'list':
    default:
      content = isLoading ? (
        <div className='text-center p-8 text-gray-500'>Cargando datos del servidor local...</div>
      ) : (
        <ExpenseList />
      );
      break;
  }

  return (
    <div className="min-h-screen bg-gray-100 font-sans antialiased">
      <Header title={headerTitle} backAction={backAction} />
      <main className="pb-8">
        {content}
      </main>
    </div>
  );
};

// Exportar el componente principal
export default App;
