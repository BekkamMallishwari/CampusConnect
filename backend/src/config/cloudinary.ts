import { v2 as cloudinary } from 'cloudinary';
import dotenv from 'dotenv';
import fs from 'node:fs';
import path from 'node:path';

const loadEnvIfNeeded = () => {
  if (!process.env.CLOUDINARY_CLOUD_NAME) {
    const candidates = [
      path.resolve(process.cwd(), '.env'),
      path.resolve(process.cwd(), '../.env'),
      path.resolve(__dirname, '../../../.env'),
      path.resolve(__dirname, '../../.env'),
      path.resolve(__dirname, '../.env'),
    ];
    const found = candidates.find((p) => fs.existsSync(p));
    if (found) {
      dotenv.config({ path: found });
    } else {
      dotenv.config();
    }
  }
};

export const extractCloudinaryPublicId = (identifierOrUrl: string): string => {
  if (!identifierOrUrl) return '';
  if (identifierOrUrl.includes('cloudinary.com')) {
    // Extracts folder/filename from https://res.cloudinary.com/.../upload/(v12345/)?(folder/filename).ext
    const match = identifierOrUrl.match(/\/upload\/(?:v\d+\/)?(.+?)(?:\.[^.]+)?$/);
    if (match && match[1]) {
      return match[1];
    }
  }
  return identifierOrUrl;
};

export const configureCloudinary = (): boolean => {
  loadEnvIfNeeded();
  const cloud_name = process.env.CLOUDINARY_CLOUD_NAME;
  const api_key = process.env.CLOUDINARY_API_KEY;
  const api_secret = process.env.CLOUDINARY_API_SECRET;

  if (cloud_name && api_key && api_secret) {
    cloudinary.config({
      cloud_name,
      api_key,
      api_secret,
    });
    return true;
  }
  return false;
};

// Initial run
configureCloudinary();

export const deleteFromCloudinary = async (publicIdOrUrl: string): Promise<any> => {
  if (!publicIdOrUrl) return null;
  if (!configureCloudinary()) return null;
  try {
    const publicId = extractCloudinaryPublicId(publicIdOrUrl);
    const result = await cloudinary.uploader.destroy(publicId);
    console.log(`[Cloudinary] Deleted image public_id: ${publicId}`, result);
    return result;
  } catch (error) {
    console.error(`[Cloudinary] Error deleting image: ${publicIdOrUrl}`, error);
    return null;
  }
};

export { cloudinary };
