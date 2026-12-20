import { Item, type ItemDocument } from '../models/Item.js';
import { Category } from '../models/Category.js';
import { User, type PublicUser } from '../models/User.js';
import { AppError } from '../utils/AppError.js';
import { objectId } from '../utils/itemValidation.js';

export function canManage(item: ItemDocument, user: PublicUser) {
  return user.role === 'Admin' || item.reporterId.toString() === user.id;
}
export async function getItem(id: unknown, user: PublicUser, editing = false) {
  const item = await Item.findOne({ _id: objectId(id), deletedAt: null }).select('+privateDetails +moderationReason');
  if (!item) throw new AppError('Report not found.', 404);
  if (editing && !canManage(item, user)) throw new AppError('Only the reporter or an Admin can change this report.', 403);
  if (!canManage(item, user) && (item.moderationStatus !== 'Visible' || item.status === 'Archived')) throw new AppError('Report not found.', 404);
  return item;
}
export async function validateCategory(id: unknown) {
  if (!await Category.exists({ _id: objectId(id), isActive: true })) throw new AppError('Choose an active item category.', 400);
}

export async function presentItems(items: ItemDocument[], viewer: PublicUser, includePrivate = false) {
  const [categories, reporters] = await Promise.all([
    Category.find({ _id: { $in: items.map(item => item.categoryId) } }).select('name slug'),
    User.find({ _id: { $in: items.map(item => item.reporterId) } }).select('name'),
  ]);
  const categoryNames = new Map(categories.map(category => [category.id, category]));
  const reporterNames = new Map(reporters.map(user => [user.id, user.name]));
  return items.map(item => {
    const category = categoryNames.get(item.categoryId.toString());
    const manage = canManage(item, viewer);
    return {
      id: item.id, referenceCode: item.referenceCode, title: item.title, description: item.description,
      reportType: item.reportType, status: item.status, brand: item.brand, color: item.color,
      category: { id: item.categoryId.toString(), name: category?.name || 'Unavailable category', slug: category?.slug },
      reporter: { id: item.reporterId.toString(), name: reporterNames.get(item.reporterId.toString()) || 'Former member' },
      location: item.location, occurredAt: item.occurredAt, createdAt: item.createdAt, updatedAt: item.updatedAt,
      images: item.images.map(image => ({ key: image.storageKey, name: image.name, url: `/api/items/${item.id}/images/${image.storageKey}` })),
      canManage: manage,
      ...(manage ? { moderationStatus: item.moderationStatus, moderationReason: item.moderationReason } : {}),
      ...(manage && includePrivate ? { privateDetails: item.privateDetails || {} } : {}),
    };
  });
}
