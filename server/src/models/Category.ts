import { Schema, model } from 'mongoose';
import { schemaOptions } from './shared.js';

const categorySchema = new Schema({
  name: { type: String, required: true, trim: true, minlength: 2, maxlength: 80 },
  slug: { type: String, required: true, trim: true, lowercase: true, maxlength: 80, match: /^[a-z0-9]+(?:-[a-z0-9]+)*$/ },
  description: { type: String, trim: true, maxlength: 500 },
  aliases: { type: [{ type: String, trim: true, minlength: 1, maxlength: 80 }], default: [], validate: (value: string[]) => value.length <= 10 && new Set(value.map(name => name.toLowerCase())).size === value.length },
  isActive: { type: Boolean, default: true, required: true },
  sortOrder: { type: Number, default: 0, min: 0, validate: Number.isInteger },
}, schemaOptions);

categorySchema.index({ slug: 1 }, { unique: true });
categorySchema.index({ name: 1 }, { unique: true, collation: { locale: 'en', strength: 2 } });
categorySchema.index({ isActive: 1, sortOrder: 1 });

export const Category = model('Category', categorySchema, 'categories');
