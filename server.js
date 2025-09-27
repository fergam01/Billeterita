const express = require('express');
const cors = require('cors');
const { v4: uuidv4 } = require('uuid');

const app = express();
const PORT = process.env.PORT || 3001;

// Middleware
app.use(cors());
app.use(express.json());

// In-memory storage (en producción usar base de datos)
let accounts = [];
let transactions = [];

// Rutas para Cuentas
app.get('/api/accounts', (req, res) => {
  res.json(accounts);
});

app.post('/api/accounts', (req, res) => {
  const { name, balance, type } = req.body;
  
  if (!name || balance === undefined || !type) {
    return res.status(400).json({ error: 'Faltan campos requeridos' });
  }

  const account = {
    id: uuidv4(),
    name,
    balance: parseFloat(balance),
    type,
    createdAt: new Date().toISOString()
  };

  accounts.push(account);
  res.status(201).json(account);
});

app.put('/api/accounts/:id', (req, res) => {
  const { id } = req.params;
  const { name, balance, type } = req.body;
  
  const accountIndex = accounts.findIndex(acc => acc.id === id);
  if (accountIndex === -1) {
    return res.status(404).json({ error: 'Cuenta no encontrada' });
  }

  accounts[accountIndex] = {
    ...accounts[accountIndex],
    name: name || accounts[accountIndex].name,
    balance: balance !== undefined ? parseFloat(balance) : accounts[accountIndex].balance,
    type: type || accounts[accountIndex].type,
    updatedAt: new Date().toISOString()
  };

  res.json(accounts[accountIndex]);
});

app.delete('/api/accounts/:id', (req, res) => {
  const { id } = req.params;
  const accountIndex = accounts.findIndex(acc => acc.id === id);
  
  if (accountIndex === -1) {
    return res.status(404).json({ error: 'Cuenta no encontrada' });
  }

  // Eliminar transacciones relacionadas
  transactions = transactions.filter(t => t.accountId !== id);
  accounts.splice(accountIndex, 1);
  
  res.status(204).send();
});

// Rutas para Transacciones
app.get('/api/transactions', (req, res) => {
  const { accountId, type, limit } = req.query;
  let filteredTransactions = [...transactions];

  if (accountId) {
    filteredTransactions = filteredTransactions.filter(t => t.accountId === accountId);
  }

  if (type) {
    filteredTransactions = filteredTransactions.filter(t => t.type === type);
  }

  // Ordenar por fecha descendente
  filteredTransactions.sort((a, b) => new Date(b.date) - new Date(a.date));

  if (limit) {
    filteredTransactions = filteredTransactions.slice(0, parseInt(limit));
  }

  res.json(filteredTransactions);
});

app.post('/api/transactions', (req, res) => {
  const { accountId, type, amount, description, category, date } = req.body;
  
  if (!accountId || !type || !amount || !category) {
    return res.status(400).json({ error: 'Faltan campos requeridos' });
  }

  const account = accounts.find(acc => acc.id === accountId);
  if (!account) {
    return res.status(404).json({ error: 'Cuenta no encontrada' });
  }

  const transaction = {
    id: uuidv4(),
    accountId,
    type,
    amount: parseFloat(amount),
    description: description || '',
    category,
    date: date || new Date().toISOString().split('T')[0],
    createdAt: new Date().toISOString()
  };

  // Actualizar balance de la cuenta
  const balanceChange = type === 'income' ? parseFloat(amount) : -parseFloat(amount);
  account.balance += balanceChange;
  account.updatedAt = new Date().toISOString();

  transactions.push(transaction);
  res.status(201).json(transaction);
});

app.delete('/api/transactions/:id', (req, res) => {
  const { id } = req.params;
  const transactionIndex = transactions.findIndex(t => t.id === id);
  
  if (transactionIndex === -1) {
    return res.status(404).json({ error: 'Transacción no encontrada' });
  }

  const transaction = transactions[transactionIndex];
  const account = accounts.find(acc => acc.id === transaction.accountId);
  
  if (account) {
    // Revertir el cambio en el balance
    const balanceChange = transaction.type === 'income' ? -transaction.amount : transaction.amount;
    account.balance += balanceChange;
    account.updatedAt = new Date().toISOString();
  }

  transactions.splice(transactionIndex, 1);
  res.status(204).send();
});

// Rutas de estadísticas
app.get('/api/stats/summary', (req, res) => {
  const totalBalance = accounts.reduce((sum, acc) => sum + acc.balance, 0);
  
  const currentMonth = new Date().getMonth();
  const currentYear = new Date().getFullYear();
  
  const monthlyIncome = transactions
    .filter(t => {
      const tDate = new Date(t.date);
      return t.type === 'income' && 
             tDate.getMonth() === currentMonth && 
             tDate.getFullYear() === currentYear;
    })
    .reduce((sum, t) => sum + t.amount, 0);

  const monthlyExpenses = transactions
    .filter(t => {
      const tDate = new Date(t.date);
      return t.type === 'expense' && 
             tDate.getMonth() === currentMonth && 
             tDate.getFullYear() === currentYear;
    })
    .reduce((sum, t) => sum + t.amount, 0);

  res.json({
    totalBalance,
    monthlyIncome,
    monthlyExpenses,
    netIncome: monthlyIncome - monthlyExpenses,
    accountsCount: accounts.length,
    transactionsCount: transactions.length
  });
});

app.get('/api/stats/categories', (req, res) => {
  const { type = 'expense' } = req.query;
  
  const categoryStats = transactions
    .filter(t => t.type === type)
    .reduce((acc, t) => {
      acc[t.category] = (acc[t.category] || 0) + t.amount;
      return acc;
    }, {});

  const sortedCategories = Object.entries(categoryStats)
    .map(([category, amount]) => ({ category, amount }))
    .sort((a, b) => b.amount - a.amount);

  res.json(sortedCategories);
});

// Ruta de salud del servidor
app.get('/health', (req, res) => {
  res.json({ status: 'OK', timestamp: new Date().toISOString() });
});

// Manejo de errores
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ error: 'Error interno del servidor' });
});

// Ruta 404
app.use((req, res) => {
  res.status(404).json({ error: 'Ruta no encontrada' });
});

app.listen(PORT, () => {
  console.log(`Servidor ejecutándose en puerto ${PORT}`);
  console.log(`API disponible en http://localhost:${PORT}`);
});

module.exports = app;