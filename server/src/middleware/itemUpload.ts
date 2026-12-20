import multer from 'multer';
import { rateLimit } from 'express-rate-limit';
import type { Request, Response, NextFunction } from 'express';
import { AppError } from '../utils/AppError.js';

export const reportWriteLimit = rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, keyGenerator: req => req.user!.id, standardHeaders: 'draft-8', legacyHeaders: false,
  message: { success: false, error: { message: 'Too many report changes. Please try again in 15 minutes.' } } });

export const uploadItemImages = multer({
  storage: multer.memoryStorage(),
  // Busboy emits partsLimit when the count reaches the limit, so allow 7 total parts.
  limits: { fileSize: 10 * 1024 * 1024, files: 6, fields: 1, fieldSize: 32 * 1024, parts: 8 },
  fileFilter(req, file, callback) {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype) || !/\.(jpe?g|png|webp)$/i.test(file.originalname)) {
      callback(new AppError('Upload JPG, PNG, or WEBP images only.', 400));
    } else callback(null, true);
  },
}).array('images', 6);

export function parseItemBody(req: Request, res: Response, next: NextFunction) {
  if (req.is('multipart/form-data')) {
    if (Object.keys(req.body).some(key => key !== 'data') || typeof req.body.data !== 'string') throw new AppError('Multipart requests need a JSON data field and optional images.', 400);
    try { req.body = JSON.parse(req.body.data); } catch { throw new AppError('Invalid report JSON.', 400); }
  }
  next();
}
