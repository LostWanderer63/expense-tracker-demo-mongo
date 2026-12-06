const mongoose = require('mongoose');
const Expense = require('../models/expense');

const pickFields = (body = {}) => {
  const fields = {};
  for (const key of ['amount', 'description', 'category']) {
    if (body[key] !== undefined) fields[key] = body[key];
  }
  return fields;
};

const handleError = (res, err) => {
  if (err.name === 'ValidationError') {
    return res.status(400).json({ message: Object.values(err.errors)
      .map((e) => (e.name === 'CastError' ? `${e.path} must be a number` : e.message))
      .join(', ') });
  }
  if (err.name === 'CastError') {
    return res.status(400).json({ message: `${err.path} is not valid` });
  }
  console.error(err);
  return res.status(500).json({ message: 'Something went wrong' });
};

exports.getExpenses = async (req, res) => {
  try {
    const expenses = await Expense.find().sort({ createdAt: 1 });
    res.status(200).json(expenses);
  } catch (err) {
    handleError(res, err);
  }
};

exports.addExpense = async (req, res) => {
  try {
    const expense = await Expense.create(pickFields(req.body));
    res.status(201).json(expense);
  } catch (err) {
    handleError(res, err);
  }
};

exports.updateExpense = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ message: 'Expense not found' });
    const expense = await Expense.findById(req.params.id);
    if (!expense) return res.status(404).json({ message: 'Expense not found' });

    expense.set(pickFields(req.body));
    await expense.save();
    res.status(200).json(expense);
  } catch (err) {
    handleError(res, err);
  }
};

exports.deleteExpense = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ message: 'Expense not found' });
    const deleted = await Expense.findByIdAndDelete(req.params.id);
    if (!deleted) return res.status(404).json({ message: 'Expense not found' });
    res.status(204).end();
  } catch (err) {
    handleError(res, err);
  }
};
