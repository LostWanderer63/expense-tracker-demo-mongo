const mongoose = require("mongoose");
const env = require("./env");

async function initDB() {
  await mongoose.connect(env.db.uri, { dbName: env.db.name, maxPoolSize: 10 });

  // MongoDB creates collections on first insert. init() also builds the indexes
  // declared in the schemas (unique email, unique orderId, ...) before requests arrive.
  const models = require("../models");
  await Promise.all(Object.values(models).map((model) => model.init()));

  return mongoose.connection;
}

function closeDB() {
  return mongoose.disconnect();
}

module.exports = { mongoose, initDB, closeDB };
