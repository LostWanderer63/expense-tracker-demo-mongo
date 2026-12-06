const mongoose = require('mongoose');

const uri = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017';
const dbName = process.env.MONGO_DB || 'expense_tracker';

function connect() {
  return mongoose.connect(uri, { dbName });
}

function disconnect() {
  return mongoose.disconnect();
}

module.exports = { connect, disconnect };
