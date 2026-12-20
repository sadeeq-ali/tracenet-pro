import mongoose from 'mongoose';
import type { Request, Response } from 'express';

export async function getHealth(req: Request, res: Response) {
  let connected = false;
  // Mongoose uses 1 to mean connected. A ping checks that MongoDB also responds.
  if (mongoose.connection.readyState === 1 && mongoose.connection.db) {
    try {
      await mongoose.connection.db.admin().ping({ timeoutMS: 2000 });
      connected = true;
    } catch {
      // Health checks report dependency failures without exposing connection details.
    }
  }
  res.set('Cache-Control', 'no-store');
  // 200 means healthy; 503 means the database is currently unavailable.
  res.status(connected ? 200 : 503).json({
    status: connected ? 'ok' : 'unavailable',
    service: 'tracenet-pro-server',
    database: connected ? 'connected' : 'unavailable',
    uptime: Math.floor(process.uptime()),
    timestamp: new Date().toISOString(),
  });
}
