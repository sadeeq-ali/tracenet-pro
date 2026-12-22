import { AppError } from './AppError.js';

export const itemStatuses = ['Active', 'Matched', 'Claimed', 'Recovered', 'Closed', 'Archived'];
export function objectInput(value: unknown, keys: string[]) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new AppError('Send an object with the report details.', 400);
  const input = value as Record<string, unknown>;
  if (Object.keys(input).some(key => !keys.includes(key))) throw new AppError('The request contains an unsupported field.', 400);
  return input;
}
export function text(value: unknown, label: string, min: number, max: number) {
  if (typeof value !== 'string' || value.trim().length < min || value.trim().length > max) throw new AppError(`${label} must contain ${min}–${max} characters.`, 400);
  return value.trim();
}
export function objectId(value: unknown) {
  if (typeof value !== 'string' || !/^[a-f\d]{24}$/i.test(value)) throw new AppError('Invalid record ID.', 400);
  return value;
}
export function itemInput(body: unknown, updating = false) {
  const input = objectInput(body, ['title', 'description', 'categoryId', 'brand', 'color', 'location', 'occurredAt', 'privateDetails', 'retainImageKeys', ...(updating ? [] : ['reportType'])]);
  const output: Record<string, unknown> = {};
  for (const [field, min, max] of [['title', 3, 160], ['description', 10, 5000], ['brand', 0, 100], ['color', 0, 80]] as const) {
    if (field in input || (!updating && ['title', 'description'].includes(field))) output[field] = text(input[field], field, min, max);
  }
  if (!updating) {
    if (!['Lost', 'Found'].includes(String(input.reportType))) throw new AppError('Report type must be Lost or Found.', 400);
    output.reportType = input.reportType;
  }
  if ('categoryId' in input || !updating) output.categoryId = objectId(input.categoryId);
  if ('occurredAt' in input || !updating) {
    if (typeof input.occurredAt !== 'string') throw new AppError('Enter the date and time the item was lost or found.', 400);
    const date = new Date(input.occurredAt);
    if (!Number.isFinite(date.getTime()) || date.getTime() > Date.now()) throw new AppError('The lost/found time must be a valid date in the past.', 400);
    output.occurredAt = date;
  }
  if ('location' in input || !updating) {
    const location = objectInput(input.location, ['name', 'campus', 'area', 'details']);
    output.location = {
      name: text(location.name, 'Location', 1, 160),
      campus: text(location.campus ?? 'Campus', 'Campus', 1, 120),
      area: text(location.area ?? '', 'Area', 0, 160),
      details: text(location.details ?? '', 'Location details', 0, 1000),
    };
  }
  if ('privateDetails' in input) {
    const details = objectInput(input.privateDetails, ['characteristics', 'serialNumber', 'verificationQuestion', 'verificationAnswer']);
    output.privateDetails = Object.fromEntries(Object.entries(details).map(([key, value]) => [key, text(value, key, 0, { characteristics: 2000, serialNumber: 200, verificationQuestion: 500, verificationAnswer: 1000 }[key]!)]));
  }
  let retainImageKeys: string[] | undefined;
  if ('retainImageKeys' in input) {
    if (!Array.isArray(input.retainImageKeys) || input.retainImageKeys.length > 6 || input.retainImageKeys.some(key => typeof key !== 'string') || new Set(input.retainImageKeys).size !== input.retainImageKeys.length) throw new AppError('Choose up to six distinct existing images.', 400);
    retainImageKeys = input.retainImageKeys;
    if (!updating && retainImageKeys.length) throw new AppError('A new report cannot reuse another report’s images.', 400);
  }
  return { fields: output, retainImageKeys };
}
