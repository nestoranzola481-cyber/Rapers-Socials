import { Router } from 'express';
import { db } from '../db.js';
import { requireAuth, sanitizeUser } from '../auth.js';
import { inferMediaType, mediaUpload } from '../upload.js';

const router = Router();

router.get('/', requireAuth, (req, res) => {
  const q = (req.query.q || '').trim().toLowerCase();
  const rows = db.prepare('SELECT * FROM users ORDER BY is_bot ASC, id ASC').all();
  const followingRows = db.prepare('SELECT following_id FROM follows WHERE follower_id = ?').all(req.user.id);
  const followingSet = new Set(followingRows.map((r) => r.following_id));

  const users = rows
    .map((r) => ({
      ...sanitizeUser(r),
      is_following: followingSet.has(r.id),
    }))
    .filter((u) => {
      if (!q) return true;
      return (
        u.username.toLowerCase().includes(q) ||
        u.display_name.toLowerCase().includes(q) ||
        (u.mc_alias || '').toLowerCase().includes(q) ||
        (u.location || '').toLowerCase().includes(q)
      );
    });

  res.json({ users });
});

router.get('/tracks/library', requireAuth, (req, res) => {
  const mine = db.prepare(`
    SELECT t.*, u.display_name as uploader_name
    FROM user_tracks t
    JOIN users u ON u.id = t.user_id
    WHERE t.user_id = ?
    ORDER BY t.id DESC
  `).all(req.user.id);

  const community = db.prepare(`
    SELECT t.*, u.display_name as uploader_name
    FROM user_tracks t
    JOIN users u ON u.id = t.user_id
    WHERE t.user_id != ?
    ORDER BY t.id DESC
    LIMIT 20
  `).all(req.user.id);

  res.json({ mine, community });
});

router.get('/:id', requireAuth, (req, res) => {
  const targetId = Number(req.params.id);
  const row = db.prepare('SELECT * FROM users WHERE id = ?').get(targetId);
  if (!row) return res.status(404).json({ error: 'Usuario no encontrado' });

  const followersCount = db.prepare('SELECT COUNT(*) as c FROM follows WHERE following_id = ?').get(targetId).c;
  const followingCount = db.prepare('SELECT COUNT(*) as c FROM follows WHERE follower_id = ?').get(targetId).c;
  const isFollowing = !!db.prepare('SELECT 1 FROM follows WHERE follower_id = ? AND following_id = ?').get(req.user.id, targetId);

  const tracks = db.prepare('SELECT * FROM user_tracks WHERE user_id = ? ORDER BY id DESC').all(targetId);
  const gallery = db.prepare('SELECT * FROM gallery_items WHERE user_id = ? ORDER BY created_at DESC').all(targetId);
  const storiesReels = db.prepare('SELECT * FROM stories_reels WHERE user_id = ? ORDER BY created_at DESC').all(targetId);

  res.json({
    user: {
      ...sanitizeUser(row),
      followers_count: followersCount,
      following_count: followingCount,
      is_following: isFollowing,
    },
    tracks,
    gallery,
    storiesReels,
  });
});

router.put('/me', requireAuth, (req, res) => {
  const {
    display_name,
    mc_alias,
    bio,
    location,
    avatar_url,
    cover_url,
    cover_type,
    wall_theme,
  } = req.body || {};

  const current = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  const nextThemeJson = wall_theme ? JSON.stringify(wall_theme) : current.wall_theme_json;

  db.prepare(`
    UPDATE users SET
      display_name = ?,
      mc_alias = ?,
      bio = ?,
      location = ?,
      avatar_url = ?,
      cover_url = ?,
      cover_type = ?,
      wall_theme_json = ?
    WHERE id = ?
  `).run(
    display_name ?? current.display_name,
    mc_alias ?? current.mc_alias,
    bio ?? current.bio,
    location ?? current.location,
    avatar_url ?? current.avatar_url,
    cover_url ?? current.cover_url,
    cover_type ?? current.cover_type,
    nextThemeJson,
    req.user.id
  );

  const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  res.json({ user: sanitizeUser(updated) });
});

router.post('/me/upload-avatar', requireAuth, mediaUpload.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'Archivo requerido' });
  const url = `/uploads/media/${req.file.filename}`;
  db.prepare('UPDATE users SET avatar_url = ? WHERE id = ?').run(url, req.user.id);
  const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  res.json({ url, user: sanitizeUser(updated) });
});

router.post('/me/upload-cover', requireAuth, mediaUpload.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'Archivo requerido' });
  const url = `/uploads/media/${req.file.filename}`;
  const coverType = inferMediaType(req.file.mimetype, req.file.originalname);
  const normalizedType = coverType === 'video' ? 'video' : coverType === 'gif' ? 'gif' : 'image';
  db.prepare('UPDATE users SET cover_url = ?, cover_type = ? WHERE id = ?').run(url, normalizedType, req.user.id);
  const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  res.json({ url, cover_type: normalizedType, user: sanitizeUser(updated) });
});

router.post('/me/tracks', requireAuth, mediaUpload.single('file'), (req, res) => {
  const { title, artist, bpm, audio_url } = req.body || {};
  const finalUrl = req.file ? `/uploads/media/${req.file.filename}` : (audio_url || '').trim();
  if (!finalUrl) return res.status(400).json({ error: 'Sube un audio o ingresa una URL' });

  const info = db.prepare(`
    INSERT INTO user_tracks (user_id, title, artist, audio_url, bpm, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(
    req.user.id,
    (title || req.file?.originalname || 'Untitled Beat').trim(),
    (artist || req.user.display_name).trim(),
    finalUrl,
    Number(bpm) || 90,
    Date.now()
  );

  const track = db.prepare('SELECT * FROM user_tracks WHERE id = ?').get(info.lastInsertRowid);
  res.status(201).json({ track });
});

router.delete('/me/tracks/:trackId', requireAuth, (req, res) => {
  db.prepare('DELETE FROM user_tracks WHERE id = ? AND user_id = ?').run(Number(req.params.trackId), req.user.id);
  res.json({ ok: true });
});

router.post('/me/gallery', requireAuth, mediaUpload.single('file'), (req, res) => {
  const { caption, media_url, media_type } = req.body || {};
  const finalUrl = req.file ? `/uploads/media/${req.file.filename}` : (media_url || '').trim();
  if (!finalUrl) return res.status(400).json({ error: 'Archivo o URL requerida' });

  const inferred = req.file ? inferMediaType(req.file.mimetype, req.file.originalname) : (media_type || 'image');
  const finalType = inferred === 'video' ? 'video' : 'image';

  const info = db.prepare(`
    INSERT INTO gallery_items (user_id, media_url, media_type, caption, created_at)
    VALUES (?, ?, ?, ?, ?)
  `).run(req.user.id, finalUrl, finalType, (caption || '').trim(), Date.now());

  const item = db.prepare('SELECT * FROM gallery_items WHERE id = ?').get(info.lastInsertRowid);
  res.status(201).json({ item });
});

router.delete('/me/gallery/:itemId', requireAuth, (req, res) => {
  db.prepare('DELETE FROM gallery_items WHERE id = ? AND user_id = ?').run(Number(req.params.itemId), req.user.id);
  res.json({ ok: true });
});

router.post('/:id/follow', requireAuth, (req, res) => {
  const targetId = Number(req.params.id);
  if (targetId === req.user.id) return res.status(400).json({ error: 'No puedes seguirte a ti mismo' });

  const existing = db.prepare('SELECT 1 FROM follows WHERE follower_id = ? AND following_id = ?').get(req.user.id, targetId);
  if (existing) {
    db.prepare('DELETE FROM follows WHERE follower_id = ? AND following_id = ?').run(req.user.id, targetId);
    return res.json({ following: false });
  }

  db.prepare('INSERT INTO follows (follower_id, following_id, created_at) VALUES (?, ?, ?)').run(req.user.id, targetId, Date.now());
  db.prepare(`
    INSERT INTO notifications (user_id, actor_id, type, title, body, link_tab, target_id, created_at)
    VALUES (?, ?, 'follow', ?, ?, 'profile', ?, ?)
  `).run(
    targetId,
    req.user.id,
    `${req.user.display_name} comenzó a seguirte`,
    `@${req.user.username} ahora sigue tu muro y tus lanzamientos`,
    req.user.id,
    Date.now()
  );

  res.json({ following: true });
});

export default router;
