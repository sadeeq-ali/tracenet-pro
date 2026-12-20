import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { uploadItemImages, parseItemBody, reportWriteLimit } from '../middleware/itemUpload.js';
import { listItems, itemDetails, createItem, updateItem, deleteItem, changeItemStatus, requireItemOwner, itemImage, reportStats } from '../controllers/itemController.js';

const router = Router();
router.use(requireAuth);
router.get('/', listItems('browse'));
router.get('/mine', listItems('mine'));
router.get('/admin', requireRole('Admin'), listItems('admin'));
router.get('/stats', requireRole('Admin'), reportStats);
router.get('/:id', itemDetails);
router.get('/:id/images/:key', itemImage);
router.post('/', reportWriteLimit, uploadItemImages, parseItemBody, createItem);
router.patch('/:id', reportWriteLimit, requireItemOwner, uploadItemImages, parseItemBody, updateItem);
router.patch('/:id/status', reportWriteLimit, requireItemOwner, changeItemStatus);
router.delete('/:id', reportWriteLimit, requireItemOwner, deleteItem);
export default router;
