import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { env } from './config/env.js';
import { connectDatabase, disconnectDatabase } from './config/database.js';
import routes from './routes/index.js';
import { errorHandler, notFound } from './middleware/errorHandler.js';
import { corsOptions } from './config/cors.js';
import { protectCookieRequests } from './middleware/requestSecurity.js';
import { User } from './models/User.js';
import { Session } from './models/Session.js';
import { prepareReportCategories } from './database/seedCategories.js';
import { describeDatabaseError } from './utils/databaseError.js';

// 1. Create our Express application.
const app = express();
app.disable('x-powered-by');

// 2. Allow requests from the frontend addresses listed in .env.
app.use(cors(corsOptions));

// 3. Read JSON sent in requests. Limit each body to 1 MB.
app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());
app.use('/api', protectCookieRequests);
app.use('/api', (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  res.set('X-Content-Type-Options', 'nosniff');
  next();
});

// 4. Register our routes. For example: GET /api/health.
app.use('/api', routes);

// 5. Handle unknown routes and errors after all other middleware.
app.use(notFound);
app.use(errorHandler);

// Use the type of server returned by Express's listen() method.
let server: ReturnType<typeof app.listen> | undefined;
let shuttingDown = false;

// 6. Connect to MongoDB first, then start accepting HTTP requests.
async function startServer() {
  try {
    await connectDatabase();
    // Ensure the unique email index exists before accepting registrations.
    await Promise.all([User.init(), Session.init()]);
    await prepareReportCategories();
    server = app.listen(env.port, (error) => {
      if (error) {
        console.error('Could not start the server. Check whether PORT is already in use.');
        shutdown(1);
        return;
      }
      console.info(`TRACENET PRO API listening on http://localhost:${env.port}`);
    });
  } catch (error) {
    console.error(describeDatabaseError(error));
    shutdown(1);
  }
}

// 7. Clean up when you press Ctrl+C or Nodemon restarts the server.
async function shutdown(exitCode = 0) {
  if (shuttingDown) return;
  shuttingDown = true;

  // Do not wait forever if a request or database connection gets stuck.
  const timeout = setTimeout(() => process.exit(1), 10000);
  timeout.unref();

  if (server && server.listening) {
    // Finish active requests before disconnecting from the database.
    server.close(() => closeDatabase(exitCode));
  } else {
    await closeDatabase(exitCode);
  }
}

async function closeDatabase(exitCode: number) {
  try {
    await disconnectDatabase();
    process.exit(exitCode);
  } catch {
    console.error('Could not close the database connection.');
    process.exit(1);
  }
}

process.on('SIGINT', () => shutdown());
process.on('SIGTERM', () => shutdown());

startServer();
