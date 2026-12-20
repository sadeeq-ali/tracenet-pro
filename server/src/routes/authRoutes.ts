import { Router } from 'express';
import { register, login, logout, currentUser } from '../controllers/authController.js';
import { requireAuth } from '../middleware/auth.js';
import { authRateLimit } from '../middleware/requestSecurity.js';

const router = Router();
router.post('/register', authRateLimit, register);
router.post('/login', authRateLimit, login);
router.post('/logout', logout);
router.get('/me', requireAuth, currentUser);
export default router;
