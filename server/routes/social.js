import { Router } from 'express';
import { dbAll, dbGet, dbRun } from '../db.js';
import { requireAuth } from '../auth.js';

const router = Router();

// PAGES
router.get('/pages', requireAuth, async (req, res) => {
  try {
    const rows = await dbAll(
      `
      SELECT p.*, u.username as owner_username, u.display_name as owner_name,
        EXISTS(SELECT 1 FROM page_follows pf WHERE pf.page_id = p.id AND pf.user_id = ?) as is_following
      FROM pages p
      JOIN users u ON u.id = p.owner_id
      ORDER BY p.created_at DESC
    `,
      req.user.id
    );
    res.json({ pages: rows });
  } catch (err) {
    console.error('GET /social/pages error:', err);
    res.status(500).json({ error: 'Error al obtener páginas' });
  }
});

router.post('/pages', requireAuth, async (req, res) => {
  try {
    const { name, category = 'Artista / Sello', description = '' } = req.body || {};
    if (!name?.trim()) return res.status(400).json({ error: 'Nombre de página requerido' });

    const slugBase = name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'page';
    let slug = slugBase;
    let i = 1;
    while (await dbGet('SELECT id FROM pages WHERE slug = ?', slug)) {
      slug = `${slugBase}-${i++}`;
    }

    const initials = name.trim().slice(0, 2).toUpperCase();
    const avatarSvg = `data:image/svg+xml;utf8,${encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240"><rect width="240" height="240" rx="32" fill="#f59e0b"/><text x="50%" y="54%" dominant-baseline="middle" text-anchor="middle" fill="#09090b" font-family="Arial Black" font-size="84">${initials}</text></svg>`
    )}`;
    const coverSvg = `data:image/svg+xml;utf8,${encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="360"><rect width="1200" height="360" fill="#18181b"/><text x="64" y="200" fill="#fbbf24" font-family="Impact" font-size="64">${name.trim().toUpperCase()}</text></svg>`
    )}`;

    const now = Date.now();
    const info = await dbRun(
      `
      INSERT INTO pages (owner_id, name, slug, category, description, avatar_url, cover_url, followers_count, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)
    `,
      req.user.id,
      name.trim(),
      slug,
      category.trim(),
      description.trim(),
      avatarSvg,
      coverSvg,
      now
    );

    await dbRun('INSERT INTO page_follows (page_id, user_id, created_at) VALUES (?, ?, ?)', info.lastInsertRowid, req.user.id, now);
    const page = await dbGet(
      `
      SELECT p.*, u.username as owner_username, u.display_name as owner_name, 1 as is_following
      FROM pages p JOIN users u ON u.id = p.owner_id WHERE p.id = ?
    `,
      info.lastInsertRowid
    );

    res.status(201).json({ page });
  } catch (err) {
    console.error('POST /social/pages error:', err);
    res.status(500).json({ error: 'Error al crear página' });
  }
});

router.post('/pages/:id/follow', requireAuth, async (req, res) => {
  try {
    const pageId = Number(req.params.id);
    const existing = await dbGet('SELECT 1 FROM page_follows WHERE page_id = ? AND user_id = ?', pageId, req.user.id);
    if (existing) {
      await dbRun('DELETE FROM page_follows WHERE page_id = ? AND user_id = ?', pageId, req.user.id);
      await dbRun('UPDATE pages SET followers_count = MAX(0, followers_count - 1) WHERE id = ?', pageId);
      return res.json({ is_following: false });
    }
    await dbRun('INSERT INTO page_follows (page_id, user_id, created_at) VALUES (?, ?, ?)', pageId, req.user.id, Date.now());
    await dbRun('UPDATE pages SET followers_count = followers_count + 1 WHERE id = ?', pageId);
    res.json({ is_following: true });
  } catch (err) {
    console.error('POST /social/pages/:id/follow error:', err);
    res.status(500).json({ error: 'Error al seguir página' });
  }
});

// GROUPS
router.get('/groups', requireAuth, async (req, res) => {
  try {
    const rows = await dbAll(
      `
      SELECT g.*, u.username as owner_username, u.display_name as owner_name,
        EXISTS(SELECT 1 FROM group_members gm WHERE gm.group_id = g.id AND gm.user_id = ?) as is_member
      FROM groups g
      JOIN users u ON u.id = g.owner_id
      ORDER BY g.created_at DESC
    `,
      req.user.id
    );
    res.json({ groups: rows });
  } catch (err) {
    console.error('GET /social/groups error:', err);
    res.status(500).json({ error: 'Error al obtener grupos' });
  }
});

router.post('/groups', requireAuth, async (req, res) => {
  try {
    const { name, topic = 'Freestyle & Cultura', description = '' } = req.body || {};
    if (!name?.trim()) return res.status(400).json({ error: 'Nombre de grupo requerido' });

    const initials = name.trim().slice(0, 2).toUpperCase();
    const avatarSvg = `data:image/svg+xml;utf8,${encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240"><rect width="240" height="240" rx="32" fill="#dc2626"/><text x="50%" y="54%" dominant-baseline="middle" text-anchor="middle" fill="#ffffff" font-family="Arial Black" font-size="84">${initials}</text></svg>`
    )}`;
    const coverSvg = `data:image/svg+xml;utf8,${encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="360"><rect width="1200" height="360" fill="#270e0e"/><text x="64" y="200" fill="#ffffff" font-family="Impact" font-size="64">${name.trim().toUpperCase()}</text></svg>`
    )}`;

    const now = Date.now();
    const info = await dbRun(
      `
      INSERT INTO groups (owner_id, name, topic, description, avatar_url, cover_url, members_count, created_at)
      VALUES (?, ?, ?, ?, ?, ?, 1, ?)
    `,
      req.user.id,
      name.trim(),
      topic.trim(),
      description.trim(),
      avatarSvg,
      coverSvg,
      now
    );

    await dbRun(
      "INSERT INTO group_members (group_id, user_id, role, created_at) VALUES (?, ?, 'admin', ?)",
      info.lastInsertRowid,
      req.user.id,
      now
    );

    const group = await dbGet(
      `
      SELECT g.*, u.username as owner_username, u.display_name as owner_name, 1 as is_member
      FROM groups g JOIN users u ON u.id = g.owner_id WHERE g.id = ?
    `,
      info.lastInsertRowid
    );

    res.status(201).json({ group });
  } catch (err) {
    console.error('POST /social/groups error:', err);
    res.status(500).json({ error: 'Error al crear grupo' });
  }
});

router.post('/groups/:id/join', requireAuth, async (req, res) => {
  try {
    const groupId = Number(req.params.id);
    const existing = await dbGet('SELECT 1 FROM group_members WHERE group_id = ? AND user_id = ?', groupId, req.user.id);
    if (existing) {
      await dbRun('DELETE FROM group_members WHERE group_id = ? AND user_id = ?', groupId, req.user.id);
      await dbRun('UPDATE groups SET members_count = MAX(0, members_count - 1) WHERE id = ?', groupId);
      return res.json({ is_member: false });
    }
    await dbRun("INSERT INTO group_members (group_id, user_id, role, created_at) VALUES (?, ?, 'member', ?)", groupId, req.user.id, Date.now());
    await dbRun('UPDATE groups SET members_count = members_count + 1 WHERE id = ?', groupId);
    res.json({ is_member: true });
  } catch (err) {
    console.error('POST /social/groups/:id/join error:', err);
    res.status(500).json({ error: 'Error al unirse al grupo' });
  }
});

// NOTIFICATIONS
router.get('/notifications', requireAuth, async (req, res) => {
  try {
    const rows = await dbAll(
      `
      SELECT n.*, u.username as actor_username, u.display_name as actor_name, u.avatar_url as actor_avatar
      FROM notifications n
      LEFT JOIN users u ON u.id = n.actor_id
      WHERE n.user_id = ?
      ORDER BY n.created_at DESC
      LIMIT 60
    `,
      req.user.id
    );

    const unreadCount = Number((await dbGet('SELECT COUNT(*) as c FROM notifications WHERE user_id = ? AND is_read = 0', req.user.id))?.c || 0);
    res.json({ notifications: rows, unreadCount });
  } catch (err) {
    console.error('GET /social/notifications error:', err);
    res.status(500).json({ error: 'Error al cargar notificaciones' });
  }
});

router.post('/notifications/read', requireAuth, async (req, res) => {
  try {
    await dbRun('UPDATE notifications SET is_read = 1 WHERE user_id = ?', req.user.id);
    res.json({ ok: true });
  } catch (err) {
    console.error('POST /social/notifications/read error:', err);
    res.status(500).json({ error: 'Error al marcar notificaciones' });
  }
});

export default router;
