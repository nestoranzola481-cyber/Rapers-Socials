import { Router } from 'express';
import { db } from '../db.js';
import {
  createSession,
  hashPassword,
  requireAuth,
  sanitizeUser,
  verifyPassword,
} from '../auth.js';

const router = Router();

function joinGlobalCypher(userId) {
  const globalRoom = db.prepare("SELECT id FROM conversations WHERE type = 'global_cypher' LIMIT 1").get();
  if (globalRoom) {
    db.prepare(
      'INSERT OR IGNORE INTO conversation_members (conversation_id, user_id, joined_at) VALUES (?, ?, ?)'
    ).run(globalRoom.id, userId, Date.now());
  }
}

router.post('/register', (req, res) => {
  const { username, email, phone, password, display_name, mc_alias, location } = req.body || {};

  const cleanUsername = (username || '').trim().replace(/^@/, '').toLowerCase();
  if (!cleanUsername || !/^[a-z0-9_.-]{3,30}$/.test(cleanUsername)) {
    return res.status(400).json({ error: 'Username inválido (3-30 caracteres: letras, números, _, ., -)' });
  }
  if (!password || password.length < 4) {
    return res.status(400).json({ error: 'La contraseña debe tener al menos 4 caracteres' });
  }

  const cleanEmail = email?.trim() ? email.trim().toLowerCase() : null;
  const cleanPhone = phone?.trim() ? phone.trim() : null;

  if (!cleanEmail && !cleanPhone) {
    return res.status(400).json({ error: 'Ingresa un correo electrónico o número de teléfono' });
  }

  const existing = db.prepare(
    'SELECT id FROM users WHERE username = ? OR (email IS NOT NULL AND email = ?) OR (phone IS NOT NULL AND phone = ?)'
  ).get(cleanUsername, cleanEmail, cleanPhone);

  if (existing) {
    return res.status(409).json({ error: 'Usuario, correo o teléfono ya registrado' });
  }

  const now = Date.now();
  const initials = (display_name || cleanUsername).slice(0, 2).toUpperCase();
  const avatarSvg = `data:image/svg+xml;utf8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 240 240"><rect width="240" height="240" rx="32" fill="#f59e0b"/><text x="50%" y="54%" dominant-baseline="middle" text-anchor="middle" fill="#09090b" font-family="Arial Black" font-size="88" font-weight="900">${initials}</text></svg>`
  )}`;

  const result = db.prepare(`
    INSERT INTO users (username, email, phone, password_hash, display_name, mc_alias, bio, location, avatar_url, cover_type, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'image', ?)
  `).run(
    cleanUsername,
    cleanEmail,
    cleanPhone,
    hashPassword(password),
    (display_name || cleanUsername).trim(),
    (mc_alias || '').trim(),
    'Nuevo miembro en Rappers Socials 🎤🔥',
    (location || 'Underground Worldwide').trim(),
    avatarSvg,
    now
  );

  const userId = result.lastInsertRowid;
  joinGlobalCypher(userId);
  const token = createSession(userId);
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);

  res.status(201).json({ token, user: sanitizeUser(user) });
});

router.post('/login', (req, res) => {
  const { identifier, password } = req.body || {};
  const idClean = (identifier || '').trim().replace(/^@/, '');
  if (!idClean || !password) {
    return res.status(400).json({ error: 'Ingresa usuario/correo/teléfono y contraseña' });
  }

  const user = db.prepare(`
    SELECT * FROM users
    WHERE lower(username) = lower(?)
       OR lower(email) = lower(?)
       OR phone = ?
    LIMIT 1
  `).get(idClean, idClean, idClean);

  if (!user || !verifyPassword(password, user.password_hash)) {
    return res.status(401).json({ error: 'Credenciales incorrectas' });
  }

  joinGlobalCypher(user.id);
  const token = createSession(user.id);
  res.json({ token, user: sanitizeUser(user) });
});

router.post('/oauth', (req, res) => {
  const { provider, email, displayName, username } = req.body || {};
  const allowedProviders = ['google', 'spotify', 'apple'];
  if (!allowedProviders.includes(provider)) {
    return res.status(400).json({ error: 'Proveedor no soportado' });
  }

  const cleanEmail = (email || `${provider}_mc@rapperssocials.com`).trim().toLowerCase();
  let user = db.prepare('SELECT * FROM users WHERE lower(email) = ? OR (oauth_provider = ? AND oauth_id = ?)').get(
    cleanEmail,
    provider,
    cleanEmail
  );

  if (!user) {
    const baseName = (username || displayName || cleanEmail.split('@')[0])
      .toLowerCase()
      .replace(/[^a-z0-9_]/g, '_')
      .slice(0, 20);
    let candidate = baseName || `${provider}_mc`;
    let suffix = 1;
    while (db.prepare('SELECT id FROM users WHERE username = ?').get(candidate)) {
      candidate = `${baseName}_${suffix++}`;
    }

    const name = (displayName || candidate).trim();
    const initials = name.slice(0, 2).toUpperCase();
    const colorMap = { google: '#ef4444', spotify: '#22c55e', apple: '#a855f7' };
    const avatarSvg = `data:image/svg+xml;utf8,${encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 240 240"><rect width="240" height="240" rx="32" fill="${colorMap[provider]}"/><text x="50%" y="54%" dominant-baseline="middle" text-anchor="middle" fill="#ffffff" font-family="Arial Black" font-size="88" font-weight="900">${initials}</text></svg>`
    )}`;

    const resInsert = db.prepare(`
      INSERT INTO users (username, email, oauth_provider, oauth_id, display_name, mc_alias, bio, location, avatar_url, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      candidate,
      cleanEmail,
      provider,
      cleanEmail,
      name,
      `${provider.toUpperCase()} Verified MC`,
      `Conectado vía ${provider.toUpperCase()} en Rappers Socials 🎧🎤`,
      'Global Hip-Hop Network',
      avatarSvg,
      Date.now()
    );
    user = db.prepare('SELECT * FROM users WHERE id = ?').get(resInsert.lastInsertRowid);
  }

  joinGlobalCypher(user.id);
  const token = createSession(user.id);
  res.json({ token, user: sanitizeUser(user) });
});

router.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user });
});

router.post('/logout', requireAuth, (req, res) => {
  db.prepare('DELETE FROM sessions WHERE token = ?').run(req.token);
  res.json({ ok: true });
});

export default router;
