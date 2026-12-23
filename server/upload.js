import multer from 'multer';
import path from 'node:path';
import crypto from 'node:crypto';
import { UPLOADS_DIR } from './db.js';

function createStorage(subfolder) {
  return multer.diskStorage({
    destination: (_req, _file, cb) => {
      cb(null, path.join(UPLOADS_DIR, subfolder));
    },
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname || '').toLowerCase() || '.bin';
      const safeExt = ext.replace(/[^a-z0-9.]/g, '');
      cb(null, `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${safeExt}`);
    },
  });
}

export const mediaUpload = multer({
  storage: createStorage('media'),
  limits: { fileSize: 50 * 1024 * 1024 }, // 50 MB for videos/audio/GIFs
});

export const fontUpload = multer({
  storage: createStorage('fonts'),
  limits: { fileSize: 10 * 1024 * 1024 },
});

export function inferMediaType(mimetype = '', filename = '') {
  const lower = `${mimetype} ${filename}`.toLowerCase();
  if (lower.includes('gif')) return 'gif';
  if (lower.startsWith('image/') || /\.(png|jpe?g|webp|svg|avif)$/.test(lower)) return 'image';
  if (lower.startsWith('video/') || /\.(mp4|webm|mov|mkv)$/.test(lower)) return 'video';
  if (lower.startsWith('audio/') || /\.(mp3|wav|ogg|m4a|flac|aac|opus)$/.test(lower)) return 'audio';
  return 'none';
}
