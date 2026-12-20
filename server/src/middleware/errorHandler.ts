import { AppError } from '../utils/AppError.js';
import type { Request, Response, NextFunction } from 'express';
import mongoose from 'mongoose';
import multer from 'multer';

// JSON middleware may attach these extra details to an error.
type RequestError = Error & { type?: string; status?: number; code?: number | string };

export function notFound(req: Request, res: Response, next: NextFunction) {
  // next(error) passes the error to the error handler below.
  next(new AppError('Route not found.', 404));
}

// Express provides the error, request, response, and next function in this order.
export function errorHandler(error: RequestError, req: Request, res: Response, next: NextFunction) {
  if (res.headersSent) return next(error);

  // HTTP status codes tell the frontend what happened. 500 means a server error.
  let statusCode = 500;
  let message = 'Internal server error.';
  if (error instanceof AppError) {
    statusCode = error.statusCode;
    if (statusCode < 500) message = error.message;
  } else if (error.code === 11000) {
    statusCode = 409;
    message = req.path.includes('/auth/') ? 'An account with this email already exists.' : 'A record with these identifiers already exists.';
  } else if (error instanceof multer.MulterError) {
    statusCode = error.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
    message = error.code === 'LIMIT_FILE_SIZE' ? 'Each image must be at most 10 MB.' : 'Upload at most six images and one JSON data field.';
  } else if (error instanceof mongoose.Error.VersionError) {
    statusCode = 409;
    message = 'This report changed while you were editing it. Reload and try again.';
  } else if (error instanceof mongoose.Error.CastError || error instanceof mongoose.Error.StrictModeError) {
    statusCode = 400;
    message = 'Invalid record details.';
  } else if (error instanceof mongoose.Error.ValidationError) {
    statusCode = 400;
    message = 'Please check the supplied details and required fields.';
  } else if (error.type === 'entity.parse.failed') {
    statusCode = 400;
    message = 'Invalid JSON body.';
  } else if (error.type === 'entity.too.large') {
    statusCode = 413;
    message = 'Request body exceeds the 1 MB limit.';
  } else if (error.status === 415) {
    statusCode = 415;
    message = 'Unsupported request encoding.';
  }

  if (statusCode >= 500) console.error('Unhandled request error:', error.name);
  res.status(statusCode).json({ success: false, error: { message } });
}
