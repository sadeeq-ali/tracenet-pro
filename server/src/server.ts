import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import routes from './routes/index.js';
import { errorHandler, notFound } from './middleware/errorHandler.js';
import { corsOptions } from './config/cors.js';
import { protectCookieRequests } from './middleware/requestSecurity.js';
import { env } from './config/env.js';
import { connectDB } from './config/database.js';
import { handleShutdown } from './utils/shutdown.js';

const app = express();
app.disable('x-powered-by');

// Middleware
app.use(cors(corsOptions));

app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());
app.use('/api', protectCookieRequests);
app.use('/api', (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  res.set('X-Content-Type-Options', 'nosniff');
  next();
});

// API routes, including /api/health
app.use('/api', routes);

// Error handling
app.use(notFound);
app.use(errorHandler);

// Connect to MongoDB before accepting requests.
await connectDB();

const PORT = env.port;

const server = app.listen(PORT, () => {
  console.log(`API running on http://localhost:${PORT}`);
});

// Close the server and database safely when the app stops.
handleShutdown(server);
