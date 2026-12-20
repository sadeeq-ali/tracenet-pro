import { Router } from 'express';
import { getHealth } from '../controllers/healthController.js';
import authRoutes from './authRoutes.js';
import { listUsers } from '../controllers/userController.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import itemRoutes from './itemRoutes.js';
import { listCategories } from '../controllers/itemController.js';

const router = Router();
router.get('/health', getHealth);
router.use('/auth', authRoutes);
router.use('/items', itemRoutes);
router.get('/categories', requireAuth, listCategories);
router.get('/users', requireAuth, requireRole('Admin'), listUsers);

export default router;
