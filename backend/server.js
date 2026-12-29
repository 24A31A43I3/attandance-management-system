const env = require('./config/env');
const { connectDB } = require('./config/db');
const { seedDatabase } = require('./scripts/seed');
const { finalizeUnsubmittedWorkingDays } = require('./services/autoAbsentService');
const app = require('./app');

async function startWithMemoryFallback() {
  let MongoMemoryReplSet;
  try {
    ({ MongoMemoryReplSet } = require('mongodb-memory-server'));
  } catch {
    throw new Error(
      'Local MongoDB is not running on 127.0.0.1:27017 and mongodb-memory-server is not installed. ' +
        'Start MongoDB locally or set MONGODB_URI in .env to a MongoDB Atlas connection string.'
    );
  }

  console.warn(
    'MongoDB not reachable at 127.0.0.1:27017. Starting in-memory MongoDB replica set for development...'
  );
  const replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  const uri = replSet.getUri();
  await connectDB(uri);
  console.log('Connected to in-memory MongoDB replica set');

  const shutdown = async () => {
    await replSet.stop();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

const PING_INTERVAL_MS = 13 * 60 * 1000; // 13 minutes

function startAutoPing() {
  const targetUrl =
    env.keepAliveUrl ||
    (env.renderExternalUrl ? `${env.renderExternalUrl.replace(/\/+$/, '')}/api/health` : '');

  if (!targetUrl) {
    return;
  }

  console.log(`Keep-alive auto-ping enabled every 13 minutes -> ${targetUrl}`);
  const timer = setInterval(async () => {
    try {
      const res = await fetch(targetUrl);
      console.log(`[Keep-Alive] Ping ${targetUrl} -> ${res.status}`);
    } catch (err) {
      console.warn(`[Keep-Alive] Ping failed: ${err.message}`);
    }
  }, PING_INTERVAL_MS);

  timer.unref();
}

async function startServer() {
  try {
    try {
      await connectDB(env.mongodbUri);
      console.log('Connected to MongoDB');
    } catch (connErr) {
      const isLocalDefault =
        env.nodeEnv !== 'production' &&
        env.mongodbUri.includes('127.0.0.1:27017') &&
        process.env.ALLOW_MEMORY_FALLBACK !== 'false';

      if (!isLocalDefault) {
        throw connErr;
      }
      await startWithMemoryFallback();
    }

    const seeded = await seedDatabase({ includeStudents: true, includeUsers: true });
    console.log(
      `Database ready (${seeded.sectionsCount} sections, ${seeded.studentsInserted} new students added).`
    );

    app.listen(env.port, () => {
      console.log(`AI Department Attendance System running on http://localhost:${env.port}`);
      startAutoPing();
      finalizeUnsubmittedWorkingDays({ autoDeclareHoliday: true }).catch((e) =>
        console.warn('[Auto-Absent] Startup check failed:', e.message)
      );
      const autoAbsentTimer = setInterval(() => {
        finalizeUnsubmittedWorkingDays({ autoDeclareHoliday: true }).catch((e) =>
          console.warn('[Auto-Absent] Periodic check failed:', e.message)
        );
      }, 5 * 60 * 1000);
      autoAbsentTimer.unref();
    });
  } catch (err) {
    console.error('Failed to start server:', err.message);
    process.exit(1);
  }
}

startServer();
