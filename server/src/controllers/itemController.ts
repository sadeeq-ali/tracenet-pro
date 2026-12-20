import type { Request, Response, NextFunction } from 'express';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { access } from 'node:fs/promises';
import { Item, type ItemDocument } from '../models/Item.js';
import { Category } from '../models/Category.js';
import { User } from '../models/User.js';
import { AppError } from '../utils/AppError.js';
import { itemInput, itemStatuses, objectId, objectInput, text } from '../utils/itemValidation.js';
import { getItem, presentItems, validateCategory } from '../services/itemService.js';
import { storeImages, removeImages, uploadDirectory, imageKeyPattern } from '../services/itemImages.js';

export async function listCategories(req: Request, res: Response) {
  const categories = await Category.find({ isActive: true }).sort({ sortOrder: 1, name: 1 });
  res.json({ categories: categories.map(category => ({ id: category.id, name: category.name, slug: category.slug })) });
}

export function listItems(scope: 'browse' | 'mine' | 'admin') {
  return async (req: Request, res: Response) => {
    const query = objectInput(req.query, ['q', 'reportType', 'status', 'categoryId', 'location', 'moderationStatus', 'page', 'limit', 'sort']);
    const filter: Record<string, unknown> = { deletedAt: null };
    if (scope === 'browse') Object.assign(filter, { moderationStatus: 'Visible', status: { $ne: 'Archived' } });
    if (scope === 'mine') filter.reporterId = req.user!.id;
    for (const [field, choices] of [['reportType', ['Lost', 'Found']], ['status', itemStatuses], ['moderationStatus', ['Visible', 'Flagged', 'Hidden']]] as const) {
      if (query[field] !== undefined) {
        if (typeof query[field] !== 'string' || !choices.includes(query[field] as never)) throw new AppError(`Invalid ${field} filter.`, 400);
        if (field === 'moderationStatus' && scope !== 'admin') throw new AppError('Moderation filtering is Admin-only.', 403);
        if (field === 'status' && scope === 'browse' && query[field] === 'Archived') throw new AppError('Archived reports are not available in Browse.', 400);
        filter[field] = query[field];
      }
    }
    if (query.categoryId !== undefined) filter.categoryId = objectId(query.categoryId);
    if (query.location !== undefined) filter['location.name'] = text(query.location, 'Location', 1, 160);
    if (query.q !== undefined) {
      const search = text(query.q, 'Search', 1, 100).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.$or = ['title', 'description', 'brand', 'color', 'location.name'].map(field => ({ [field]: { $regex: search, $options: 'i' } }));
    }
    function integer(value: unknown, fallback: number, max: number) {
      if (value === undefined) return fallback;
      if (typeof value !== 'string' || !/^\d+$/.test(value) || Number(value) < 1 || Number(value) > max) throw new AppError('Invalid pagination.', 400);
      return Number(value);
    }
    const page = integer(query.page, 1, 10000);
    const limit = integer(query.limit, 12, 50);
    const sort = query.sort ?? 'newest';
    if (!['newest', 'oldest'].includes(String(sort))) throw new AppError('Invalid sort order.', 400);
    const [items, total] = await Promise.all([
      Item.find(filter).sort({ createdAt: sort === 'oldest' ? 1 : -1, _id: sort === 'oldest' ? 1 : -1 }).skip((page - 1) * limit).limit(limit),
      Item.countDocuments(filter),
    ]);
    res.json({ items: await presentItems(items, req.user!), total, page, limit, pages: Math.ceil(total / limit) });
  };
}

export async function itemDetails(req: Request, res: Response) {
  const item = await getItem(req.params.id, req.user!);
  res.json({ item: (await presentItems([item], req.user!, true))[0] });
}
export async function requireItemOwner(req: Request, res: Response, next: NextFunction) {
  res.locals.item = await getItem(req.params.id, req.user!, true);
  next();
}
export async function createItem(req: Request, res: Response) {
  const { fields } = itemInput(req.body);
  await validateCategory(fields.categoryId);
  const item = new Item({ ...fields, reporterId: req.user!.id, referenceCode: `TR-${randomUUID().toUpperCase()}` });
  await item.validate();
  const images = await storeImages((req.files as Express.Multer.File[]) || []);
  try {
    item.set('images', images);
    await item.save();
  } catch (error) { await removeImages(images); throw error; }
  res.status(201).json({ item: (await presentItems([item], req.user!, true))[0] });
}
export async function updateItem(req: Request, res: Response) {
  const item = res.locals.item as ItemDocument;
  const { fields, retainImageKeys } = itemInput(req.body, true);
  if (fields.categoryId !== undefined) await validateCategory(fields.categoryId);
  const previous = item.images.map(image => ({ url: image.url, storageKey: image.storageKey ?? undefined, name: image.name, mimeType: image.mimeType, sizeBytes: image.sizeBytes }));
  if (retainImageKeys?.some(key => !previous.some(image => image.storageKey === key))) throw new AppError('An image does not belong to this report.', 400);
  const retained = retainImageKeys ? previous.filter(image => image.storageKey && retainImageKeys.includes(image.storageKey)) : previous;
  const files = (req.files as Express.Multer.File[]) || [];
  if (retained.length + files.length > 6) throw new AppError('A report can have at most six images.', 400);
  item.set(fields);
  await item.validate();
  const images = await storeImages(files);
  try {
    item.set('images', [...retained, ...images]);
    await item.save();
  } catch (error) { await removeImages(images); throw error; }
  await removeImages(previous.filter(image => !retained.some(keep => keep.storageKey === image.storageKey)));
  res.json({ item: (await presentItems([item], req.user!, true))[0] });
}
export async function changeItemStatus(req: Request, res: Response) {
  const item = res.locals.item as ItemDocument;
  const input = objectInput(req.body, ['status', 'moderationStatus', 'moderationReason']);
  if (!Object.keys(input).length) throw new AppError('Choose a status to change.', 400);
  if (input.status !== undefined) {
    const allowed = req.user!.role === 'Admin' ? itemStatuses : ['Active', 'Recovered', 'Closed'];
    if (typeof input.status !== 'string' || !allowed.includes(input.status)) throw new AppError('You cannot set that report status.', 403);
    // Claim/match workflows must not be overridden by a reporter.
    if (req.user!.role !== 'Admin' && ['Claimed', 'Matched'].includes(item.status)) throw new AppError('An Admin must update reports with an active match or claim.', 409);
    item.set('status', input.status);
    if (input.status === 'Recovered' && !item.recoveredAt) item.recoveredAt = new Date();
    if (input.status === 'Closed' && !item.closedAt) item.closedAt = new Date();
  }
  if (input.moderationStatus !== undefined || input.moderationReason !== undefined) {
    if (req.user!.role !== 'Admin') throw new AppError('Moderation requires an Admin.', 403);
    if (input.moderationStatus !== undefined) {
      if (typeof input.moderationStatus !== 'string' || !['Visible', 'Flagged', 'Hidden'].includes(input.moderationStatus)) throw new AppError('Invalid moderation status.', 400);
      item.set('moderationStatus', input.moderationStatus);
    }
    if (input.moderationReason !== undefined) item.moderationReason = text(input.moderationReason, 'Moderation reason', 0, 1000);
    item.set('moderatedBy', req.user!.id);
    item.moderatedAt = new Date();
  }
  await item.save();
  res.json({ item: (await presentItems([item], req.user!, true))[0] });
}
export async function deleteItem(req: Request, res: Response) {
  const item = res.locals.item as ItemDocument;
  item.status = 'Archived';
  item.deletedAt = new Date();
  await item.save();
  await removeImages(item.images);
  res.status(204).end();
}
export async function itemImage(req: Request, res: Response, next: NextFunction) {
  const item = await getItem(req.params.id, req.user!);
  const key = req.params.key;
  if (typeof key !== 'string' || !imageKeyPattern.test(key) || !item.images.some(image => image.storageKey === key)) throw new AppError('Image not found.', 404);
  const path = join(uploadDirectory, key);
  try { await access(path); } catch { throw new AppError('Image not found.', 404); }
  res.type('image/webp');
  res.set('Cache-Control', 'private, no-store');
  res.sendFile(path, error => { if (error) next(error); });
}
export async function reportStats(req: Request, res: Response) {
  const filter = { deletedAt: null };
  const [totalUsers, total, lost, found, recovered, flagged, categories] = await Promise.all([
    User.countDocuments(), Item.countDocuments(filter), Item.countDocuments({ ...filter, reportType: 'Lost' }),
    Item.countDocuments({ ...filter, reportType: 'Found' }), Item.countDocuments({ ...filter, status: 'Recovered' }),
    Item.countDocuments({ ...filter, moderationStatus: 'Flagged' }),
    Item.aggregate([{ $match: filter }, { $group: { _id: '$categoryId', count: { $sum: 1 } } }, { $lookup: { from: 'categories', localField: '_id', foreignField: '_id', as: 'category' } }, { $project: { _id: 0, name: { $ifNull: [{ $arrayElemAt: ['$category.name', 0] }, 'Unavailable category'] }, count: 1 } }, { $sort: { count: -1 } }]),
  ]);
  res.json({ totalUsers, total, lost, found, recovered, flagged, categories });
}
