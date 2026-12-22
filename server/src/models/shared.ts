import { Schema } from 'mongoose';

// New collections are created explicitly by npm run db:init, not on import.
export const schemaOptions = {
  timestamps: true as const,
  strict: 'throw' as const,
  optimisticConcurrency: true,
  autoCreate: false,
  autoIndex: false,
};

export function isFileUrl(value: string) {
  if (value.startsWith('/uploads/') && !value.includes('..')) return true;
  try {
    const url = new URL(value);
    return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password;
  } catch {
    return false;
  }
}

export const fileSchema = new Schema({
  url: { type: String, required: true, maxlength: 2048, validate: isFileUrl },
  storageKey: { type: String, trim: true, maxlength: 512 },
  name: { type: String, required: true, trim: true, maxlength: 255 },
  mimeType: { type: String, required: true, enum: ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'] },
  sizeBytes: { type: Number, required: true, min: 1, max: 10 * 1024 * 1024, validate: Number.isInteger },
}, { _id: false, strict: 'throw' });

const pointSchema = new Schema({
  type: { type: String, enum: ['Point'], default: 'Point', required: true },
  coordinates: {
    type: [Number], required: true,
    validate: {
      validator: (value: number[]) => value.length === 2 && value.every(Number.isFinite) &&
        value[0] >= -180 && value[0] <= 180 && value[1] >= -90 && value[1] <= 90,
      message: 'Use [longitude, latitude] within valid geographic bounds.',
    },
  },
}, { _id: false, strict: 'throw' });

export const locationSchema = new Schema({
  campus: { type: String, trim: true, default: 'Campus', required: true, maxlength: 120 },
  name: { type: String, trim: true, required: true, maxlength: 160 },
  area: { type: String, trim: true, maxlength: 160 },
  details: { type: String, trim: true, maxlength: 1000 },
  point: { type: pointSchema, default: undefined },
}, { _id: false, strict: 'throw' });

export const entityModels = ['User', 'Item', 'Category', 'Match', 'Claim', 'Conversation', 'Message', 'Notification', 'Recovery', 'Dispute'] as const;

// A typed link to one record. Sessions are excluded because their IDs are UUID strings.
export const entityLinkSchema = new Schema({
  model: { type: String, required: true, enum: entityModels },
  id: { type: Schema.Types.ObjectId, required: true },
}, { _id: false, strict: 'throw' });

export function uniqueIds(values: { toString(): string }[]) {
  return new Set(values.map((value) => value.toString())).size === values.length;
}
