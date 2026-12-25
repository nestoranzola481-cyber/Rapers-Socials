import crypto from 'node:crypto';
import { dbGet, dbRun } from './db.js';
import { EMPTY_ABOUT_DETAILS, sanitizeAboutDetails } from '../shared/authRules.js';

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(password, storedHash) {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, key] = storedHash.split(':');
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(key, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

export async function createSession(userId) {
  const token = crypto.randomBytes(32).toString('hex');
  const now = Date.now();
  const expiresAt = now + 1000 * 60 * 60 * 24 * 30; // 30 days
  await dbRun(
    'INSERT INTO sessions (token, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)',
    token,
    userId,
    now,
    expiresAt
  );
  return token;
}

export async function getUserByToken(token) {
  if (!token) return null;
  const row = await dbGet(
    `
    SELECT u.* FROM sessions s
    JOIN users u ON u.id = s.user_id
    WHERE s.token = ? AND s.expires_at > ? AND COALESCE(u.is_active, 1) = 1
  `,
    token,
    Date.now()
  );
  return row ? sanitizeUser(row) : null;
}

export function sanitizeUser(row, { includePrivateDetails = true } = {}) {
  if (!row) return null;
  const { password_hash, about_details_json, ...safe } = row;
  let wallTheme = null;
  try {
    wallTheme = row.wall_theme_json ? JSON.parse(row.wall_theme_json) : null;
  } catch {
    wallTheme = null;
  }
  const parsedAbout = sanitizeAboutDetails(about_details_json);
  const about_details =
    includePrivateDetails || parsedAbout.is_public ? parsedAbout : { ...EMPTY_ABOUT_DETAILS, is_public: false };

  return {
    ...safe,
    has_password: Boolean(password_hash),
    is_active: Number(row.is_active ?? 1) === 1,
    about_details,
    wall_theme: wallTheme || {
      id: 'gold-chain',
      name: 'Gold Chain',
      accent: '#F59E0B',
      secondary: '#EF4444',
      bgGradient: 'linear-gradient(135deg, #111115 0%, #1c160c 50%, #09090b 100%)',
      cardBg: 'rgba(24, 24, 27, 0.88)',
      pattern: 'vinyl',
      textAccent: '#FBBF24',
    },
  };
}

export async function requireAuth(req, res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : req.query.token;
    const user = await getUserByToken(token);
    if (!user) {
      return res.status(401).json({ error: 'Unauthorized / Inicia sesión primero' });
    }
    req.user = user;
    req.token = token;
    next();
  } catch (err) {
    console.error('Auth error:', err);
    res.status(500).json({ error: 'Error de autenticación en base de datos' });
  }
}
