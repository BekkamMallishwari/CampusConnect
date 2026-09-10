import fs from 'node:fs/promises';
import path from 'node:path';
import { Readable } from 'node:stream';
import { randomUUID } from 'node:crypto';
import type { Request } from 'express';
import { cloudinary, configureCloudinary, extractCloudinaryPublicId } from '../config/cloudinary';

const isCloudinaryConfigured = () => configureCloudinary();

const sanitizeFileName = (value: string) =>
  value
    .replace(/\.[^.]+$/, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '') || 'image';

const uploadBufferToCloudinary = (buffer: Buffer, originalname: string): Promise<{ imageUrl: string; imagePublicId: string }> => {
  return new Promise((resolve, reject) => {
    const publicId = `item_${Date.now()}_${randomUUID().slice(0, 8)}_${sanitizeFileName(originalname)}`;
    console.log(`[LostFoundImage] Uploading to Cloudinary: file="${originalname}", public_id="${publicId}", bufferSize=${buffer.length}`);
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: 'campusconnect/lost-found',
        public_id: publicId,
        resource_type: 'image',
        transformation: [{ width: 1200, height: 1200, crop: 'limit', quality: 'auto' }],
      },
      (error, result) => {
        if (error || !result) {
          console.error(`[LostFoundImage] Cloudinary upload failed for "${originalname}":`, error);
          reject(error || new Error('Upload failed'));
          return;
        }
        console.log(`[LostFoundImage] Cloudinary upload success: file="${originalname}", public_id="${result.public_id}", secure_url="${result.secure_url}"`);
        resolve({
          imageUrl: result.secure_url,
          imagePublicId: result.public_id,
        });
      },
    );

    const readable = new Readable();
    readable.push(buffer);
    readable.push(null);
    readable.pipe(stream);
  });
};

export const storeLostFoundImage = async (
  req: Request,
  file: Express.Multer.File,
): Promise<{ imageUrl: string; imagePublicId: string }> => {
  if (!isCloudinaryConfigured()) {
    throw new Error('Cloudinary is not configured. Image upload failed.');
  }
  
  try {
    return await uploadBufferToCloudinary(file.buffer, file.originalname);
  } catch (err: any) {
    console.error('[LostFoundImage] Cloudinary error:', err);
    throw new Error('Failed to upload image to Cloudinary: ' + (err.message || 'Unknown error'));
  }
};

export const storeLostFoundImages = async (
  req: Request,
  files: Express.Multer.File[],
): Promise<Array<{ imageUrl: string; imagePublicId: string }>> => {
  return Promise.all(files.map((file) => storeLostFoundImage(req, file)));
};

export const deleteStoredLostFoundImage = async (identifierOrUrl: string): Promise<void> => {
  if (!identifierOrUrl) return;

  if (identifierOrUrl.startsWith('local:')) {
    // Ignore local deletes if they still exist from before
    return;
  }

  if (!isCloudinaryConfigured()) return;

  const publicId = extractCloudinaryPublicId(identifierOrUrl);
  try {
    await cloudinary.uploader.destroy(publicId);
    console.log(`[LostFoundImage] Deleted Cloudinary image: ${publicId}`);
  } catch (err) {
    console.warn(`[LostFoundImage] Failed to delete Cloudinary image: ${publicId}`, err);
  }
};
