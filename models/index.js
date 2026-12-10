// MongoDB has no foreign keys: each user-owned document stores `userId`, and every
// query filters by it, so users only ever see their own data.
const User = require("./User");
const Expense = require("./Expense");
const Order = require("./Order");
const ForgotPasswordRequest = require("./ForgotPasswordRequest");
const Note = require("./Note");

module.exports = { User, Expense, Order, ForgotPasswordRequest, Note };
