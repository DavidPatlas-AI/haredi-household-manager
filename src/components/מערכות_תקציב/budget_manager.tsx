import React, { useState, useEffect } from 'react';
import { Download, Upload, Plus, Trash2, DollarSign, Home, Users, Book, ShoppingCart, Heart, Zap } from 'lucide-react';

const BudgetManager = () => {
  const [categories, setCategories] = useState([
    { id: 1, name: 'דיור', icon: Home, planned: 0, actual: 0, color: 'bg-blue-500' },
    { id: 2, name: 'מזון', icon: ShoppingCart, planned: 0, actual: 0, color: 'bg-green-500' },
    { id: 3, name: 'חינוך ולימודים', icon: Book, planned: 0, actual: 0, color: 'bg-purple-500' },
    { id: 4, name: 'בריאות', icon: Heart, planned: 0, actual: 0, color: 'bg-red-500' },
    { id: 5, name: 'משפחה וילדים', icon: Users, planned: 0, actual: 0, color: 'bg-orange-500' },
    { id: 6, name: 'שירותים וחשמל', icon: Zap, planned: 0, actual: 0, color: 'bg-yellow-500' }
  ]);
  
  const [income, setIncome] = useState(0);
  const [transactions, setTransactions] = useState([]);
  const [newTransaction, setNewTransaction] = useState({
    description: '',
    amount: '',
    category: 1,
    date: new Date().toISOString().split('T')[0]
  });

  // חישוב סיכומים
  const totalPlanned = categories.reduce((sum, cat) => sum + cat.planned, 0);
  const totalActual = categories.reduce((sum, cat) => sum + cat.actual, 0);
  const remainingBudget = income - totalActual;

  // הוספת הוצאה חדשה
  const addTransaction = () => {
    if (!newTransaction.description || !newTransaction.amount) return;
    
    const transaction = {
      id: Date.now(),
      ...newTransaction,
      amount: parseFloat(newTransaction.amount)
    };
    
    setTransactions(prev => [...prev, transaction]);
    
    // עדכון ההוצאה בקטגוריה
    setCategories(prev => prev.map(cat => 
      cat.id === transaction.category 
        ? { ...cat, actual: cat.actual + transaction.amount }
        : cat
    ));
    
    // איפוס הטופס
    setNewTransaction({
      description: '',
      amount: '',
      category: 1,
      date: new Date().toISOString().split('T')[0]
    });
  };

  // מחיקת הוצאה
  const deleteTransaction = (transactionId) => {
    const transaction = transactions.find(t => t.id === transactionId);
    if (!transaction) return;
    
    setTransactions(prev => prev.filter(t => t.id !== transactionId));
    
    // עדכון ההוצאה בקטגוריה
    setCategories(prev => prev.map(cat => 
      cat.id === transaction.category 
        ? { ...cat, actual: cat.actual - transaction.amount }
        : cat
    ));
  };

  // עדכון תקציב מתוכנן לקטגוריה
  const updatePlannedBudget = (categoryId, amount) => {
    setCategories(prev => prev.map(cat => 
      cat.id === categoryId 
        ? { ...cat, planned: parseFloat(amount) || 0 }
        : cat
    ));
  };

  // ייצוא לאקסל
  const exportToExcel = () => {
    const data = [
      ['דוח תקציב משפחתי'],
      [''],
      ['הכנסות:', income],
      [''],
      ['קטגוריה', 'מתוכנן', 'בפועל', 'הפרש'],
      ...categories.map(cat => [
        cat.name, 
        cat.planned, 
        cat.actual, 
        cat.planned - cat.actual
      ]),
      [''],
      ['סה"כ מתוכנן:', totalPlanned],
      ['סה"כ בפועל:', totalActual],
      ['יתרה:', remainingBudget],
      [''],
      ['פירוט הוצאות:'],
      ['תאריך', 'תיאור', 'סכום', 'קטגוריה'],
      ...transactions.map(t => [
        t.date,
        t.description,
        t.amount,
        categories.find(c => c.id === t.category)?.name
      ])
    ];

    const csvContent = "data:text/csv;charset=utf-8," + 
      data.map(row => row.join(",")).join("\n");
    
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `תקציב_משפחתי_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="max-w-6xl mx-auto p-6 bg-gray-50 min-h-screen" dir="rtl">
      {/* כותרת ופעולות */}
      <div className="bg-white rounded-lg shadow-md p-6 mb-6">
        <div className="flex justify-between items-center mb-4">
          <h1 className="text-3xl font-bold text-gray-800">ניהול תקציב משפחתי</h1>
          <button
            onClick={exportToExcel}
            className="bg-green-600 text-white px-4 py-2 rounded-md hover:bg-green-700 flex items-center gap-2"
          >
            <Download size={20} />
            ייצוא לאקסל
          </button>
        </div>
        
        {/* הכנסות */}
        <div className="mb-4">
          <label className="block text-sm font-medium text-gray-700 mb-2">
            הכנסות חודשיות (ש"ח)
          </label>
          <input
            type="number"
            value={income}
            onChange={(e) => setIncome(parseFloat(e.target.value) || 0)}
            className="w-full p-3 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500"
            placeholder="הזן סכום הכנסות"
          />
        </div>

        {/* סיכום כללי */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mt-6">
          <div className="bg-blue-100 p-4 rounded-lg text-center">
            <div className="text-2xl font-bold text-blue-800">₪{income.toLocaleString()}</div>
            <div className="text-sm text-blue-600">הכנסות</div>
          </div>
          <div className="bg-orange-100 p-4 rounded-lg text-center">
            <div className="text-2xl font-bold text-orange-800">₪{totalPlanned.toLocaleString()}</div>
            <div className="text-sm text-orange-600">מתוכנן</div>
          </div>
          <div className="bg-red-100 p-4 rounded-lg text-center">
            <div className="text-2xl font-bold text-red-800">₪{totalActual.toLocaleString()}</div>
            <div className="text-sm text-red-600">בפועל</div>
          </div>
          <div className={`p-4 rounded-lg text-center ${remainingBudget >= 0 ? 'bg-green-100' : 'bg-red-100'}`}>
            <div className={`text-2xl font-bold ${remainingBudget >= 0 ? 'text-green-800' : 'text-red-800'}`}>
              ₪{remainingBudget.toLocaleString()}
            </div>
            <div className={`text-sm ${remainingBudget >= 0 ? 'text-green-600' : 'text-red-600'}`}>
              יתרה
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* קטגוריות תקציב */}
        <div className="bg-white rounded-lg shadow-md p-6">
          <h2 className="text-xl font-semibold mb-4">קטגוריות תקציב</h2>
          <div className="space-y-4">
            {categories.map(category => {
              const Icon = category.icon;
              const percentage = category.planned > 0 ? (category.actual / category.planned) * 100 : 0;
              
              return (
                <div key={category.id} className="border border-gray-200 rounded-lg p-4">
                  <div className="flex items-center gap-3 mb-3">
                    <div className={`p-2 rounded-full ${category.color} text-white`}>
                      <Icon size={20} />
                    </div>
                    <h3 className="font-medium text-gray-800">{category.name}</h3>
                  </div>
                  
                  <div className="grid grid-cols-2 gap-3 mb-3">
                    <div>
                      <label className="block text-xs text-gray-500 mb-1">מתוכנן</label>
                      <input
                        type="number"
                        value={category.planned}
                        onChange={(e) => updatePlannedBudget(category.id, e.target.value)}
                        className="w-full p-2 border border-gray-300 rounded text-sm"
                        placeholder="0"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-gray-500 mb-1">בפועל</label>
                      <div className="p-2 bg-gray-100 rounded text-sm">
                        ₪{category.actual.toLocaleString()}
                      </div>
                    </div>
                  </div>
                  
                  {category.planned > 0 && (
                    <div className="w-full bg-gray-200 rounded-full h-2">
                      <div 
                        className={`h-2 rounded-full ${percentage > 100 ? 'bg-red-500' : category.color}`}
                        style={{ width: `${Math.min(percentage, 100)}%` }}
                      ></div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* הוספת הוצאה והיסטוריה */}
        <div className="space-y-6">
          {/* הוספת הוצאה */}
          <div className="bg-white rounded-lg shadow-md p-6">
            <h2 className="text-xl font-semibold mb-4">הוספת הוצאה</h2>
            <div className="space-y-4">
              <input
                type="text"
                value={newTransaction.description}
                onChange={(e) => setNewTransaction(prev => ({ ...prev, description: e.target.value }))}
                className="w-full p-3 border border-gray-300 rounded-md"
                placeholder="תיאור ההוצאה"
              />
              
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="number"
                  value={newTransaction.amount}
                  onChange={(e) => setNewTransaction(prev => ({ ...prev, amount: e.target.value }))}
                  className="p-3 border border-gray-300 rounded-md"
                  placeholder="סכום"
                />
                <input
                  type="date"
                  value={newTransaction.date}
                  onChange={(e) => setNewTransaction(prev => ({ ...prev, date: e.target.value }))}
                  className="p-3 border border-gray-300 rounded-md"
                />
              </div>
              
              <select
                value={newTransaction.category}
                onChange={(e) => setNewTransaction(prev => ({ ...prev, category: parseInt(e.target.value) }))}
                className="w-full p-3 border border-gray-300 rounded-md"
              >
                {categories.map(cat => (
                  <option key={cat.id} value={cat.id}>{cat.name}</option>
                ))}
              </select>
              
              <button
                onClick={addTransaction}
                className="w-full bg-blue-600 text-white p-3 rounded-md hover:bg-blue-700 flex items-center justify-center gap-2"
              >
                <Plus size={20} />
                הוסף הוצאה
              </button>
            </div>
          </div>

          {/* היסטוריית הוצאות */}
          <div className="bg-white rounded-lg shadow-md p-6">
            <h2 className="text-xl font-semibold mb-4">הוצאות אחרונות</h2>
            <div className="space-y-2 max-h-96 overflow-y-auto">
              {transactions.slice(-10).reverse().map(transaction => {
                const category = categories.find(c => c.id === transaction.category);
                return (
                  <div key={transaction.id} className="flex items-center justify-between p-3 border border-gray-200 rounded-lg">
                    <div className="flex-1">
                      <div className="font-medium">{transaction.description}</div>
                      <div className="text-sm text-gray-500">
                        {category?.name} • {transaction.date}
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-bold text-red-600">₪{transaction.amount.toLocaleString()}</span>
                      <button
                        onClick={() => deleteTransaction(transaction.id)}
                        className="text-red-500 hover:text-red-700"
                      >
                        <Trash2 size={18} />
                      </button>
                    </div>
                  </div>
                );
              })}
              {transactions.length === 0 && (
                <div className="text-center text-gray-500 py-8">
                  עדיין לא נוספו הוצאות
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default BudgetManager;