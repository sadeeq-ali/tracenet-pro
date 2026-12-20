import type { Request, Response, NextFunction } from 'express';
import { rateLimit } from 'express-rate-limit';
import { env } from '../config/env.js';
import { AppError } from '../utils/AppError.js';

export function protectCookieRequests(req: Request, res: Response, next: NextFunction) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  // Cookies are sent automatically. Check origin and a custom header to prevent CSRF.
  const origin = req.get('Origin');
  if (!origin || !env.corsOrigins.includes(origin) || req.get('X-Requested-With') !== 'TRACENET') {
    throw new AppError('This request did not come from an allowed frontend.', 403);
  }
  const itemUpload = ['POST', 'PATCH'].includes(req.method) && /^\/items(?:\/[a-f\d]{24})?\/?$/i.test(req.path) && req.is('multipart/form-data');
  if (!req.is('application/json') && !itemUpload) throw new AppError('Use application/json, or multipart/form-data for report uploads.', 415);
  next();
}

export const authRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { success: false, error: { message: 'Too many attempts. Please try again in 15 minutes.' } },
});
