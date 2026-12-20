import { randomUUID } from 'node:crypto';
import jwt from 'jsonwebtoken';
import type { CookieOptions, Response } from 'express';
import { env } from '../config/env.js';
import { Session } from '../models/Session.js';

export const cookieName = env.nodeEnv === 'production' ? '__Host-tracenet_session' : 'tracenet_session';
export const cookieOptions: CookieOptions = {
  httpOnly: true,
  secure: env.nodeEnv === 'production',
  sameSite: 'lax',
  path: '/',
};
export const jwtOptions = { issuer: 'tracenet-pro', audience: 'tracenet-pro-web' };

export async function createSession(userId: string, rememberMe: boolean, res: Response) {
  const seconds = rememberMe ? 30 * 24 * 60 * 60 : 8 * 60 * 60;
  const sessionId = randomUUID();
  const token = jwt.sign({}, env.jwtSecret, {
    ...jwtOptions, algorithm: 'HS256', subject: userId, jwtid: sessionId, expiresIn: seconds,
  });
  await Session.create({ _id: sessionId, userId, expiresAt: new Date(Date.now() + seconds * 1000) });
  res.cookie(cookieName, token, {
    ...cookieOptions,
    // Without Remember me, use a browser-session cookie with an 8-hour JWT limit.
    ...(rememberMe ? { maxAge: seconds * 1000 } : {}),
  });
}

export function clearSessionCookie(res: Response) {
  res.clearCookie(cookieName, cookieOptions);
}

export function readSession(token: unknown) {
  if (typeof token !== 'string') return null;
  try {
    const payload = jwt.verify(token, env.jwtSecret, { ...jwtOptions, algorithms: ['HS256'] });
    if (typeof payload === 'string' || typeof payload.sub !== 'string' ||
        !/^[a-f\d]{24}$/i.test(payload.sub) || typeof payload.jti !== 'string' || typeof payload.exp !== 'number') return null;
    return { userId: payload.sub, sessionId: payload.jti };
  } catch {
    return null;
  }
}
