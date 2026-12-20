import type { Request, Response, NextFunction } from 'express';
import { User, publicUser, type PublicUser, type Role } from '../models/User.js';
import { Session } from '../models/Session.js';
import { cookieName, readSession, clearSessionCookie } from '../services/sessionService.js';
import { AppError } from '../utils/AppError.js';

declare global {
  namespace Express {
    interface Request {
      user?: PublicUser;
    }
  }
}

export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  const auth = readSession(req.cookies[cookieName]);
  if (auth) {
    const session = await Session.exists({ _id: auth.sessionId, userId: auth.userId, expiresAt: { $gt: new Date() } });
    const user = session ? await User.findById(auth.userId) : null;
    if (user) {
      // Read the role from MongoDB, so role changes apply to existing sessions.
      req.user = publicUser(user);
      next();
      return;
    }
  }
  clearSessionCookie(res);
  throw new AppError('Please sign in to continue.', 401);
}

export function requireRole(...roles: Role[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) throw new AppError('Please sign in to continue.', 401);
    if (!roles.includes(req.user.role)) throw new AppError('You do not have permission to access this resource.', 403);
    next();
  };
}
