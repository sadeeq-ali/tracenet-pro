import type { Request, Response } from 'express';
import { publicUser } from '../models/User.js';
import { Session } from '../models/Session.js';
import { validateRegistration, validateLogin } from '../utils/authValidation.js';
import { createUser, checkCredentials } from '../services/authService.js';
import { createSession, readSession, cookieName, clearSessionCookie } from '../services/sessionService.js';

export async function register(req: Request, res: Response) {
  const input = validateRegistration(req.body);
  const user = await createUser(input); // Public registration always creates a User.
  await createSession(user.id, false, res);
  res.status(201).json({ user: publicUser(user) });
}

export async function login(req: Request, res: Response) {
  const input = validateLogin(req.body);
  const user = await checkCredentials(input.email, input.password);
  await createSession(user.id, input.rememberMe, res);
  res.json({ user: publicUser(user) });
}

export async function logout(req: Request, res: Response) {
  const auth = readSession(req.cookies[cookieName]);
  if (auth) await Session.deleteOne({ _id: auth.sessionId, userId: auth.userId });
  clearSessionCookie(res);
  res.status(204).end();
}

export function currentUser(req: Request, res: Response) {
  res.json({ user: req.user });
}
