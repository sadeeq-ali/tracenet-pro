import { Router } from 'express';
import { getHealth } from '../controllers/healthController.js';
import { register, login, logout, currentUser } from '../controllers/authController.js';
import { listUsers } from '../controllers/userController.js';
import {
  listCategories, listItems, itemDetails, createItem, updateItem,
  deleteItem, changeItemStatus, requireItemOwner, itemImage, reportStats,
} from '../controllers/itemController.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { authRateLimit } from '../middleware/requestSecurity.js';
import { uploadItemImages, parseItemBody, reportWriteLimit } from '../middleware/itemUpload.js';

const router = Router();

// All paths below start with /api, which is added in server.ts.

// Health check — available without logging in.
router.get('/health', getHealth);

// Authentication — register, log in, log out, and check the current account.
router.post('/auth/register', authRateLimit, register);
router.post('/auth/login', authRateLimit, login);
router.post('/auth/logout', logout);
router.get('/auth/me', requireAuth, currentUser);

// Users — only an Admin can view the user list.
router.get('/users', requireAuth, requireRole('Admin'), listUsers);

// Categories — signed-in users can load categories for report forms.
router.get('/categories', requireAuth, listCategories);

// Reports — every item route requires login, including image requests.
router.use('/items', requireAuth);

// Lists and Admin statistics must come before /items/:id.
router.get('/items', listItems('browse'));
router.get('/items/mine', listItems('mine'));
router.get('/items/admin', requireRole('Admin'), listItems('admin'));
router.get('/items/stats', requireRole('Admin'), reportStats);

// View one report or one of its images; controllers check visibility.
router.get('/items/:id', itemDetails);
router.get('/items/:id/images/:key', itemImage);

// Create a Lost or Found report, with optional image uploads.
router.post('/items', reportWriteLimit, uploadItemImages, parseItemBody, createItem);

// Edit, change status, or delete — only the report owner or an Admin.
// Check permission before accepting uploaded files.
router.patch('/items/:id', reportWriteLimit, requireItemOwner, uploadItemImages, parseItemBody, updateItem);
router.patch('/items/:id/status', reportWriteLimit, requireItemOwner, changeItemStatus);
router.delete('/items/:id', reportWriteLimit, requireItemOwner, deleteItem);

export default router;
