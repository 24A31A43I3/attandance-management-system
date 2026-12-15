const mongoose = require('mongoose');
const env = require('./env');

let transactionsSupported = null;

async function connectDB(uri = env.mongodbUri) {
  mongoose.set('strictQuery', true);
  const isLocalUri = uri.includes('127.0.0.1') || uri.includes('localhost');
  const options =
    env.nodeEnv !== 'production' && isLocalUri
      ? { serverSelectionTimeoutMS: 4000 }
      : { serverSelectionTimeoutMS: 15000 };
  const conn = await mongoose.connect(uri, options);
  await detectTransactionSupport();
  return conn;
}

async function detectTransactionSupport() {
  try {
    const admin = mongoose.connection.db.admin();
    const info = await admin.command({ hello: 1 });
    transactionsSupported = Boolean(info.setName || info.msg === 'isdbgrid');
  } catch {
    transactionsSupported = false;
  }
  return transactionsSupported;
}

function isTransactionSupported() {
  return Boolean(transactionsSupported);
}

/**
 * Executes work inside a MongoDB transaction when running on a replica set/mongos,
 * and falls back to non-transactional execution on standalone instances.
 */
async function runWithOptionalTransaction(work) {
  if (!isTransactionSupported()) {
    return work(null);
  }

  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      result = await work(session);
    });
    return result;
  } finally {
    await session.endSession();
  }
}

module.exports = {
  connectDB,
  detectTransactionSupport,
  isTransactionSupported,
  runWithOptionalTransaction,
};
