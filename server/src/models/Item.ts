import { Schema, model, type HydratedDocument, type InferSchemaType } from 'mongoose';
import { fileSchema, locationSchema, schemaOptions } from './shared.js';

const privateDetailsSchema = new Schema({
  characteristics: { type: String, trim: true, maxlength: 2000 },
  serialNumber: { type: String, trim: true, maxlength: 200 },
  verificationQuestion: { type: String, trim: true, maxlength: 500 },
  verificationAnswer: { type: String, trim: true, maxlength: 1000 },
}, { _id: false, strict: 'throw' });

const itemSchema = new Schema({
  reporterId: { type: Schema.Types.ObjectId, ref: 'User', required: true, immutable: true },
  reportType: { type: String, enum: ['Lost', 'Found'], required: true, immutable: true },
  referenceCode: { type: String, trim: true, uppercase: true, match: /^TR-[A-Z0-9-]{4,40}$/ },
  title: { type: String, required: true, trim: true, minlength: 3, maxlength: 160 },
  description: { type: String, required: true, trim: true, minlength: 10, maxlength: 5000 },
  categoryId: { type: Schema.Types.ObjectId, ref: 'Category', required: true },
  brand: { type: String, trim: true, maxlength: 100 },
  color: { type: String, trim: true, maxlength: 80 },
  location: { type: locationSchema, required: true },
  occurredAt: { type: Date, required: true, validate: { validator: (value: Date) => value.getTime() <= Date.now(), message: 'Lost/found time cannot be in the future.' } },
  images: { type: [fileSchema], default: [], validate: { validator: (files: { mimeType: string }[]) => files.length <= 6 && files.every(file => file.mimeType.startsWith('image/')), message: 'Include up to six JPG, PNG, or WEBP images.' } },
  privateDetails: { type: privateDetailsSchema, select: false, default: undefined },
  status: { type: String, enum: ['Active', 'Matched', 'Claimed', 'Recovered', 'Closed', 'Archived'], default: 'Active', required: true },
  moderationStatus: { type: String, enum: ['Visible', 'Flagged', 'Hidden'], default: 'Visible', required: true },
  moderationReason: { type: String, trim: true, maxlength: 1000, select: false },
  moderatedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  moderatedAt: Date,
  recoveredAt: Date,
  closedAt: Date,
  deletedAt: { type: Date, default: null },
}, schemaOptions);

itemSchema.pre('validate', function () {
  if (this.status === 'Recovered' && !this.recoveredAt) this.invalidate('recoveredAt', 'A recovered report needs a recovery time.');
  if (this.status === 'Closed' && !this.closedAt) this.invalidate('closedAt', 'A closed report needs a closure time.');
  if (this.recoveredAt && this.occurredAt && this.recoveredAt < this.occurredAt) this.invalidate('recoveredAt', 'Recovery cannot precede the lost/found time.');
  if (this.closedAt && this.occurredAt && this.closedAt < this.occurredAt) this.invalidate('closedAt', 'Closure cannot precede the lost/found time.');
});
itemSchema.index({ referenceCode: 1 }, { unique: true, partialFilterExpression: { referenceCode: { $type: 'string' } } });
itemSchema.index({ reporterId: 1, status: 1, createdAt: -1 });
itemSchema.index({ reportType: 1, moderationStatus: 1, status: 1, categoryId: 1, occurredAt: -1 });
itemSchema.index({ 'location.campus': 1, 'location.name': 1, occurredAt: -1 });
itemSchema.index({ 'location.point': '2dsphere' });
itemSchema.index({ title: 'text', description: 'text', brand: 'text', color: 'text' });

export const Item = model('Item', itemSchema, 'items');
export type ItemDocument = HydratedDocument<InferSchemaType<typeof itemSchema>>;
