import { mkdir, writeFile, unlink } from 'node:fs/promises';
import { join, resolve, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import { AppError } from '../utils/AppError.js';

export const uploadDirectory = process.env.UPLOAD_DIR ? resolve(process.env.UPLOAD_DIR) : fileURLToPath(new URL('../../uploads/items/', import.meta.url));
export const imageKeyPattern = /^[a-f\d-]{36}\.webp$/;
export type StoredImage = { url: string; storageKey: string; name: string; mimeType: string; sizeBytes: number };

export async function removeImages(images: { storageKey?: string | null }[]) {
  for (const image of images) {
    if (image.storageKey && imageKeyPattern.test(image.storageKey)) {
      await unlink(join(uploadDirectory, image.storageKey)).catch((error: NodeJS.ErrnoException) => {
        if (error.code !== 'ENOENT') console.error('Could not remove a report image from storage.');
      });
    }
  }
}

export async function storeImages(files: Express.Multer.File[]) {
  const saved: StoredImage[] = [];
  try {
    if (files.length) await mkdir(uploadDirectory, { recursive: true });
    for (const file of files) {
      let buffer: Buffer;
      try {
        const decoder = sharp(file.buffer, { limitInputPixels: 25000000, failOn: 'warning' });
        const metadata = await decoder.metadata();
        if (!['jpeg', 'png', 'webp'].includes(metadata.format!) || file.mimetype !== `image/${metadata.format}` || (metadata.pages ?? 1) !== 1) throw new Error('Unsupported image');
        // Decode and re-encode instead of trusting extensions; strip EXIF and resize large images.
        buffer = await decoder.rotate().resize(2000, 2000, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 85 }).toBuffer();
      } catch { throw new AppError('An image is corrupt, unsupported, animated, or exceeds 25 megapixels.', 400); }
      if (buffer.length > 10 * 1024 * 1024) throw new AppError('The processed image exceeds 10 MB.', 400);
      const storageKey = `${randomUUID()}.webp`;
      await writeFile(join(uploadDirectory, storageKey), buffer, { flag: 'wx' });
      saved.push({ storageKey, url: `/uploads/items/${storageKey}`, name: basename(file.originalname).slice(0, 255), mimeType: 'image/webp', sizeBytes: buffer.length });
    }
    return saved;
  } catch (error) {
    await removeImages(saved);
    throw error;
  }
}
