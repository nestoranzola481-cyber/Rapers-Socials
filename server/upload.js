import multer from 'multer';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { UPLOADS_DIR } from './db.js';

function stripBrackets(val = '') {
  let out = String(val).trim();
  // Strip accidental surrounding quotes
  if ((out.startsWith('"') && out.endsWith('"')) || (out.startsWith("'") && out.endsWith("'"))) {
    out = out.slice(1, -1).trim();
  }
  // Decode URL-encoded angle brackets if present (%3C / %3E)
  try {
    out = decodeURIComponent(out);
  } catch {
    // keep raw
  }
  // Strip accidental surrounding < > placeholders
  while (out.startsWith('<') && out.endsWith('>')) {
    out = out.slice(1, -1).trim();
  }
  return out.replace(/^[<>]+|[<>]+$/g, '').trim();
}

function getCloudinaryConfig() {
  let cloudName = stripBrackets(process.env.CLOUDINARY_CLOUD_NAME || '');
  let apiKey = stripBrackets(process.env.CLOUDINARY_API_KEY || '');
  let apiSecret = stripBrackets(process.env.CLOUDINARY_API_SECRET || '');

  if ((!cloudName || !apiKey || !apiSecret) && process.env.CLOUDINARY_URL) {
    let rawUrl = String(process.env.CLOUDINARY_URL).trim();
    // Strip accidental quotes or leading "CLOUDINARY_URL="
    rawUrl = rawUrl.replace(/^['"]+|['"]+$/g, '').replace(/^CLOUDINARY_URL=/i, '').trim();
    // Strip literal < > around placeholders before URL parsing
    rawUrl = rawUrl.replace(/[<>]/g, '');

    try {
      const parsed = new URL(rawUrl);
      if (parsed.protocol === 'cloudinary:') {
        cloudName = stripBrackets(parsed.hostname || '') || cloudName;
        apiKey = stripBrackets(parsed.username || '') || apiKey;
        apiSecret = stripBrackets(parsed.password || '') || apiSecret;
      }
    } catch {
      // ignore malformed CLOUDINARY_URL
    }
  }

  const folder = (process.env.CLOUDINARY_FOLDER || 'rappers-socials').trim().replace(/^\/+|\/+$/g, '');
  if (!cloudName || !apiKey || !apiSecret) return null;
  return { cloudName, apiKey, apiSecret, folder };
}

export function isCloudinaryEnabled() {
  return !!getCloudinaryConfig();
}

export function getStorageMode() {
  return isCloudinaryEnabled() ? 'cloudinary' : 'local-disk';
}

export function getCloudinaryResourceType(file, subfolder = 'media') {
  if (subfolder === 'fonts') return 'raw';
  const mt = inferMediaType(file?.mimetype || '', file?.originalname || '');
  if (mt === 'video' || mt === 'audio') return 'video';
  if (mt === 'image' || mt === 'gif') return 'image';
  return 'auto';
}

export function signCloudinaryParams(params, apiSecret) {
  const payload = Object.keys(params)
    .sort()
    .filter((k) => params[k] !== undefined && params[k] !== null && params[k] !== '')
    .map((k) => `${k}=${params[k]}`)
    .join('&');
  return crypto.createHash('sha1').update(`${payload}${apiSecret}`).digest('hex');
}

export async function storeUploadedFile(file, subfolder = 'media') {
  if (!file) return '';

  const cfg = getCloudinaryConfig();
  if (!cfg) {
    return `/uploads/${subfolder}/${file.filename}`;
  }

  const resourceType = getCloudinaryResourceType(file, subfolder);
  const timestamp = Math.floor(Date.now() / 1000);
  const folder = `${cfg.folder}/${subfolder}`;
  const signature = signCloudinaryParams({ folder, timestamp }, cfg.apiSecret);

  try {
    const buffer = await fs.promises.readFile(file.path);
    const blob = new Blob([buffer], { type: file.mimetype || 'application/octet-stream' });

    const form = new FormData();
    form.append('file', blob, file.originalname || file.filename);
    form.append('api_key', cfg.apiKey);
    form.append('timestamp', String(timestamp));
    form.append('folder', folder);
    form.append('signature', signature);

    const endpoint = `https://api.cloudinary.com/v1_1/${encodeURIComponent(cfg.cloudName)}/${resourceType}/upload`;
    const resp = await fetch(endpoint, {
      method: 'POST',
      body: form,
      signal: AbortSignal.timeout(120000),
    });

    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || !data?.secure_url) {
      throw new Error(data?.error?.message || `Cloudinary respondió HTTP ${resp.status}`);
    }

    return data.secure_url;
  } finally {
    fs.promises.unlink(file.path).catch(() => {});
  }
}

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
