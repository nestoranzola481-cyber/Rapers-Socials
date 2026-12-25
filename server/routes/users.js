import { Router } from 'express';
import { dbAll, dbGet, dbRun } from '../db.js';
import { requireAuth, sanitizeUser, verifyPassword } from '../auth.js';
import { inferMediaType, mediaUpload, storeUploadedFile } from '../upload.js';
import { enrichStoriesReels } from './posts.js';
import { sanitizeAboutDetails } from '../../shared/authRules.js';

const router = Router();
const VALID_VISIBILITIES = ['public', 'friends', 'private', 'hidden'];

function visibilityFilter(alias) {
  return `(
    COALESCE(${alias}.visibility, 'public') = 'public'
    OR ${alias}.user_id = ?
    OR (
      ${alias}.visibility = 'friends'
      AND EXISTS(SELECT 1 FROM follows f WHERE f.follower_id = ${alias}.user_id AND f.following_id = ?)
    )
  )`;
}

router.get('/', requireAuth, async (req, res) => {
  try {
    const q = (req.query.q || '').trim().toLowerCase();
    const rows = await dbAll('SELECT * FROM users WHERE COALESCE(is_active, 1) = 1 ORDER BY is_bot ASC, id ASC');
    const followingRows = await dbAll('SELECT following_id FROM follows WHERE follower_id = ?', req.user.id);
    const followingSet = new Set(followingRows.map((r) => r.following_id));

    const users = rows
      .map((r) => ({
        ...sanitizeUser(r, { includePrivateDetails: Number(r.id) === Number(req.user.id) }),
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
  } catch (err) {
    console.error('GET /users error:', err);
    res.status(500).json({ error: 'Error al obtener usuarios' });
  }
});

router.get('/tracks/library', requireAuth, async (req, res) => {
  try {
    const mine = await dbAll(
      `
      SELECT t.*, u.display_name as uploader_name
      FROM user_tracks t
      JOIN users u ON u.id = t.user_id
      WHERE t.user_id = ?
      ORDER BY t.id DESC
    `,
      req.user.id
    );

    const community = await dbAll(
      `
      SELECT t.*, u.display_name as uploader_name
      FROM user_tracks t
      JOIN users u ON u.id = t.user_id
      WHERE t.user_id != ?
      ORDER BY t.id DESC
      LIMIT 20
    `,
      req.user.id
    );

    res.json({ mine, community });
  } catch (err) {
    console.error('GET /users/tracks/library error:', err);
    res.status(500).json({ error: 'Error al obtener biblioteca musical' });
  }
});

router.get('/:id', requireAuth, async (req, res) => {
  try {
    const targetId = Number(req.params.id);
    const row = await dbGet('SELECT * FROM users WHERE id = ?', targetId);
    if (!row || (Number(row.is_active ?? 1) === 0 && Number(row.id) !== Number(req.user.id))) {
      return res.status(404).json({ error: 'Usuario no encontrado o cuenta desactivada' });
    }

    const followersCount = Number((await dbGet('SELECT COUNT(*) as c FROM follows WHERE following_id = ?', targetId))?.c || 0);
    const followingCount = Number((await dbGet('SELECT COUNT(*) as c FROM follows WHERE follower_id = ?', targetId))?.c || 0);
    const isFollowing = !!(await dbGet('SELECT 1 FROM follows WHERE follower_id = ? AND following_id = ?', req.user.id, targetId));

    const tracks = await dbAll('SELECT * FROM user_tracks WHERE user_id = ? ORDER BY id DESC', targetId);
    const gallery = await dbAll(
      `SELECT * FROM gallery_items g WHERE g.user_id = ? AND ${visibilityFilter('g')} ORDER BY g.created_at DESC`,
      targetId,
      req.user.id,
      req.user.id
    );
    const srRows = await dbAll(
      `SELECT sr.*, u.username, u.display_name, u.avatar_url, u.is_verified
       FROM stories_reels sr
       JOIN users u ON u.id = sr.user_id
       WHERE sr.user_id = ? AND ${visibilityFilter('sr')}
       ORDER BY sr.created_at DESC`,
      targetId,
      req.user.id,
      req.user.id
    );
    const storiesReels = await enrichStoriesReels(srRows);

    res.json({
      user: {
        ...sanitizeUser(row, { includePrivateDetails: Number(row.id) === Number(req.user.id) }),
        followers_count: followersCount,
        following_count: followingCount,
        is_following: isFollowing,
      },
      tracks,
      gallery,
      storiesReels,
    });
  } catch (err) {
    console.error('GET /users/:id error:', err);
    res.status(500).json({ error: 'Error al cargar perfil' });
  }
});

router.put('/me', requireAuth, async (req, res) => {
  try {
    const {
      display_name,
      mc_alias,
      bio,
      location,
      avatar_url,
      cover_url,
      cover_type,
      wall_theme,
      about_details,
    } = req.body || {};

    const current = await dbGet('SELECT * FROM users WHERE id = ?', req.user.id);
    const nextThemeJson = wall_theme ? JSON.stringify(wall_theme) : current.wall_theme_json;
    const nextAboutJson = about_details !== undefined
      ? JSON.stringify(sanitizeAboutDetails(about_details))
      : current.about_details_json;

    await dbRun(
      `
      UPDATE users SET
        display_name = ?,
        mc_alias = ?,
        bio = ?,
        location = ?,
        avatar_url = ?,
        cover_url = ?,
        cover_type = ?,
        wall_theme_json = ?,
        about_details_json = ?
      WHERE id = ?
    `,
      display_name ?? current.display_name,
      mc_alias ?? current.mc_alias,
      bio ?? current.bio,
      location ?? current.location,
      avatar_url ?? current.avatar_url,
      cover_url ?? current.cover_url,
      cover_type ?? current.cover_type,
      nextThemeJson,
      nextAboutJson,
      req.user.id
    );

    const updated = await dbGet('SELECT * FROM users WHERE id = ?', req.user.id);
    res.json({ user: sanitizeUser(updated) });
  } catch (err) {
    console.error('PUT /users/me error:', err);
    res.status(500).json({ error: 'Error al actualizar perfil' });
  }
});

async function verifyAccountAction(userId, body, requiredKeyword) {
  const userRow = await dbGet('SELECT * FROM users WHERE id = ?', userId);
  if (!userRow) return { error: 'Usuario no encontrado', status: 404 };
  if (userRow.password_hash) {
    const pwd = String(body?.password || '');
    if (!pwd || !verifyPassword(pwd, userRow.password_hash)) {
      return { error: 'Contraseña incorrecta para confirmar esta acción', status: 401 };
    }
  } else {
    const confirmText = String(body?.confirmText || '').trim().toUpperCase();
    if (confirmText !== requiredKeyword) {
      return { error: `Escribe "${requiredKeyword}" para confirmar esta acción`, status: 400 };
    }
  }
  return { userRow };
}

router.post('/me/deactivate', requireAuth, async (req, res) => {
  try {
    const check = await verifyAccountAction(req.user.id, req.body, 'DESACTIVAR');
    if (check.error) return res.status(check.status).json({ error: check.error });

    await dbRun('UPDATE users SET is_active = 0 WHERE id = ?', req.user.id);
    await dbRun('DELETE FROM sessions WHERE user_id = ?', req.user.id);
    res.json({ ok: true });
  } catch (err) {
    console.error('POST /users/me/deactivate error:', err);
    res.status(500).json({ error: 'Error al desactivar cuenta' });
  }
});

router.post('/me/delete-account', requireAuth, async (req, res) => {
  try {
    const check = await verifyAccountAction(req.user.id, req.body, 'ELIMINAR');
    if (check.error) return res.status(check.status).json({ error: check.error });

    await dbRun('UPDATE news_articles SET post_id = NULL WHERE post_id IN (SELECT id FROM posts WHERE user_id = ?)', req.user.id);
    await dbRun('DELETE FROM users WHERE id = ?', req.user.id);
    res.json({ ok: true });
  } catch (err) {
    console.error('POST /users/me/delete-account error:', err);
    res.status(500).json({ error: 'Error al eliminar cuenta' });
  }
});

router.post('/me/upload-avatar', requireAuth, mediaUpload.single('file'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'Archivo requerido' });
    const url = await storeUploadedFile(req.file, 'media');
    await dbRun('UPDATE users SET avatar_url = ? WHERE id = ?', url, req.user.id);
    const updated = await dbGet('SELECT * FROM users WHERE id = ?', req.user.id);
    res.json({ url, user: sanitizeUser(updated) });
  } catch (err) {
    console.error('POST /users/me/upload-avatar error:', err);
    res.status(500).json({ error: 'Error al subir avatar' });
  }
});

router.post('/me/upload-cover', requireAuth, mediaUpload.single('file'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'Archivo requerido' });
    const url = await storeUploadedFile(req.file, 'media');
    const coverType = inferMediaType(req.file.mimetype, req.file.originalname);
    const normalizedType = coverType === 'video' ? 'video' : coverType === 'gif' ? 'gif' : 'image';
    await dbRun('UPDATE users SET cover_url = ?, cover_type = ? WHERE id = ?', url, normalizedType, req.user.id);
    const updated = await dbGet('SELECT * FROM users WHERE id = ?', req.user.id);
    res.json({ url, cover_type: normalizedType, user: sanitizeUser(updated) });
  } catch (err) {
    console.error('POST /users/me/upload-cover error:', err);
    res.status(500).json({ error: 'Error al subir portada' });
  }
});

router.post('/me/tracks', requireAuth, mediaUpload.single('file'), async (req, res) => {
  try {
    const { title, artist, bpm, audio_url } = req.body || {};
    const finalUrl = req.file ? await storeUploadedFile(req.file, 'media') : (audio_url || '').trim();
    if (!finalUrl) return res.status(400).json({ error: 'Sube un audio o ingresa una URL' });

    const info = await dbRun(
      `
      INSERT INTO user_tracks (user_id, title, artist, audio_url, bpm, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `,
      req.user.id,
      (title || req.file?.originalname || 'Untitled Beat').trim(),
      (artist || req.user.display_name).trim(),
      finalUrl,
      Number(bpm) || 90,
      Date.now()
    );

    const track = await dbGet('SELECT * FROM user_tracks WHERE id = ?', info.lastInsertRowid);
    res.status(201).json({ track });
  } catch (err) {
    console.error('POST /users/me/tracks error:', err);
    res.status(500).json({ error: 'Error al guardar track' });
  }
});

router.delete('/me/tracks/:trackId', requireAuth, async (req, res) => {
  try {
    await dbRun('DELETE FROM user_tracks WHERE id = ? AND user_id = ?', Number(req.params.trackId), req.user.id);
    res.json({ ok: true });
  } catch (err) {
    console.error('DELETE /users/me/tracks error:', err);
    res.status(500).json({ error: 'Error al eliminar track' });
  }
});

router.post('/me/gallery', requireAuth, mediaUpload.single('file'), async (req, res) => {
  try {
    const { caption, media_url, media_type, visibility = 'public' } = req.body || {};
    const finalUrl = req.file ? await storeUploadedFile(req.file, 'media') : (media_url || '').trim();
    if (!finalUrl) return res.status(400).json({ error: 'Archivo o URL requerida' });

    const inferred = req.file ? inferMediaType(req.file.mimetype, req.file.originalname) : (media_type || 'image');
    const finalType = inferred === 'video' ? 'video' : 'image';
    const cleanVis = VALID_VISIBILITIES.includes(visibility) ? visibility : 'public';

    const info = await dbRun(
      `
      INSERT INTO gallery_items (user_id, media_url, media_type, caption, visibility, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `,
      req.user.id,
      finalUrl,
      finalType,
      (caption || '').trim(),
      cleanVis,
      Date.now()
    );

    const item = await dbGet('SELECT * FROM gallery_items WHERE id = ?', info.lastInsertRowid);
    res.status(201).json({ item });
  } catch (err) {
    console.error('POST /users/me/gallery error:', err);
    res.status(500).json({ error: 'Error al subir a galería' });
  }
});

router.put('/me/gallery/:itemId', requireAuth, async (req, res) => {
  try {
    const itemId = Number(req.params.itemId);
    const existing = await dbGet('SELECT * FROM gallery_items WHERE id = ? AND user_id = ?', itemId, req.user.id);
    if (!existing) return res.status(404).json({ error: 'Elemento no encontrado' });

    const nextCaption = req.body?.caption !== undefined ? String(req.body.caption).trim() : existing.caption;
    const rawVis = req.body?.visibility;
    const nextVis = VALID_VISIBILITIES.includes(rawVis) ? rawVis : existing.visibility || 'public';

    await dbRun('UPDATE gallery_items SET caption = ?, visibility = ? WHERE id = ? AND user_id = ?', nextCaption, nextVis, itemId, req.user.id);
    const item = await dbGet('SELECT * FROM gallery_items WHERE id = ?', itemId);
    res.json({ item });
  } catch (err) {
    console.error('PUT /users/me/gallery error:', err);
    res.status(500).json({ error: 'Error al editar galería' });
  }
});

router.delete('/me/gallery/:itemId', requireAuth, async (req, res) => {
  try {
    await dbRun('DELETE FROM gallery_items WHERE id = ? AND user_id = ?', Number(req.params.itemId), req.user.id);
    res.json({ ok: true });
  } catch (err) {
    console.error('DELETE /users/me/gallery error:', err);
    res.status(500).json({ error: 'Error al eliminar de galería' });
  }
});

router.post('/:id/follow', requireAuth, async (req, res) => {
  try {
    const targetId = Number(req.params.id);
    if (targetId === req.user.id) return res.status(400).json({ error: 'No puedes seguirte a ti mismo' });

    const existing = await dbGet('SELECT 1 FROM follows WHERE follower_id = ? AND following_id = ?', req.user.id, targetId);
    if (existing) {
      await dbRun('DELETE FROM follows WHERE follower_id = ? AND following_id = ?', req.user.id, targetId);
      return res.json({ following: false });
    }

    await dbRun('INSERT INTO follows (follower_id, following_id, created_at) VALUES (?, ?, ?)', req.user.id, targetId, Date.now());
    await dbRun(
      `
      INSERT INTO notifications (user_id, actor_id, type, title, body, link_tab, target_id, created_at)
      VALUES (?, ?, 'follow', ?, ?, 'profile', ?, ?)
    `,
      targetId,
      req.user.id,
      `${req.user.display_name} comenzó a seguirte`,
      `@${req.user.username} ahora sigue tu muro y tus lanzamientos`,
      req.user.id,
      Date.now()
    );

    res.json({ following: true });
  } catch (err) {
    console.error('POST /users/:id/follow error:', err);
    res.status(500).json({ error: 'Error al seguir usuario' });
  }
});

export default router;
