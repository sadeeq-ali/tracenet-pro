import type { CorsOptions } from 'cors';
import { env } from './env.js';
import { AppError } from '../utils/AppError.js';

export const corsOptions: CorsOptions = {
  // Allow the browser to send the HttpOnly login cookie.
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'X-Requested-With'],
  maxAge: 600,
  optionsSuccessStatus: 204,
  origin(origin, callback) {
    // Requests without an Origin header, such as health checks, are allowed.
    // State-changing requests still have separate CSRF checks.
    if (!origin || env.corsOrigins.includes(origin)) {
      callback(null, true);
    } else {
      callback(new AppError('Origin is not allowed.', 403));
    }
  },
};
