import { Router } from 'express';
import { db } from '../db.js';
import { requireAuth } from '../auth.js';

const router = Router();

// PAGES
router.get('/pages', requireAuth, (req, res) => {
  const rows = db.prepare(`
    SELECT p.*, u.username as owner_username, u.display_name as owner_name,
      EXISTS(SELECT 1 FROM page_follows pf WHERE pf.page_id = p.id AND pf.user_id = ?) as is_following
    FROM pages p
    JOIN users u ON u.id = p.owner_id
    ORDER BY p.created_at DESC
  `).all(req.user.id);
  res.json({ pages: rows });
});

router.post('/pages', requireAuth, (req, res) => {
  const { name, category = 'Artista / Sello', description = '' } = req.body || {};
  if (!name?.trim()) return res.status(400).json({ error: 'Nombre de página requerido' });

  const slugBase = name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'page';
  let slug = slugBase;
  let i = 1;
  while (db.prepare('SELECT id FROM pages WHERE slug = ?').get(slug)) {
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
  const info = db.prepare(`
    INSERT INTO pages (owner_id, name, slug, category, description, avatar_url, cover_url, followers_count, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)
  `).run(req.user.id, name.trim(), slug, category.trim(), description.trim(), avatarSvg, coverSvg, now);

  db.prepare('INSERT INTO page_follows (page_id, user_id, created_at) VALUES (?, ?, ?)').run(info.lastInsertRowid, req.user.id, now);
  const page = db.prepare(`
    SELECT p.*, u.username as owner_username, u.display_name as owner_name, 1 as is_following
    FROM pages p JOIN users u ON u.id = p.owner_id WHERE p.id = ?
  `).get(info.lastInsertRowid);

  res.status(201).json({ page });
});

router.post('/pages/:id/follow', requireAuth, (req, res) => {
  const pageId = Number(req.params.id);
  const existing = db.prepare('SELECT 1 FROM page_follows WHERE page_id = ? AND user_id = ?').get(pageId, req.user.id);
  if (existing) {
    db.prepare('DELETE FROM page_follows WHERE page_id = ? AND user_id = ?').run(pageId, req.user.id);
    db.prepare('UPDATE pages SET followers_count = MAX(0, followers_count - 1) WHERE id = ?').run(pageId);
    return res.json({ is_following: false });
  }
  db.prepare('INSERT INTO page_follows (page_id, user_id, created_at) VALUES (?, ?, ?)').run(pageId, req.user.id, Date.now());
  db.prepare('UPDATE pages SET followers_count = followers_count + 1 WHERE id = ?').run(pageId);
  res.json({ is_following: true });
});

// GROUPS
router.get('/groups', requireAuth, (req, res) => {
  const rows = db.prepare(`
    SELECT g.*, u.username as owner_username, u.display_name as owner_name,
      EXISTS(SELECT 1 FROM group_members gm WHERE gm.group_id = g.id AND gm.user_id = ?) as is_member
    FROM groups g
    JOIN users u ON u.id = g.owner_id
    ORDER BY g.created_at DESC
  `).all(req.user.id);
  res.json({ groups: rows });
});

router.post('/groups', requireAuth, (req, res) => {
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
  const info = db.prepare(`
    INSERT INTO groups (owner_id, name, topic, description, avatar_url, cover_url, members_count, created_at)
    VALUES (?, ?, ?, ?, ?, ?, 1, ?)
  `).run(req.user.id, name.trim(), topic.trim(), description.trim(), avatarSvg, coverSvg, now);

  db.prepare("INSERT INTO group_members (group_id, user_id, role, created_at) VALUES (?, ?, 'admin', ?)").run(
    info.lastInsertRowid,
    req.user.id,
    now
  );

  const group = db.prepare(`
    SELECT g.*, u.username as owner_username, u.display_name as owner_name, 1 as is_member
    FROM groups g JOIN users u ON u.id = g.owner_id WHERE g.id = ?
  `).get(info.lastInsertRowid);

  res.status(201).json({ group });
});

router.post('/groups/:id/join', requireAuth, (req, res) => {
  const groupId = Number(req.params.id);
  const existing = db.prepare('SELECT 1 FROM group_members WHERE group_id = ? AND user_id = ?').get(groupId, req.user.id);
  if (existing) {
    db.prepare('DELETE FROM group_members WHERE group_id = ? AND user_id = ?').run(groupId, req.user.id);
    db.prepare('UPDATE groups SET members_count = MAX(0, members_count - 1) WHERE id = ?').run(groupId);
    return res.json({ is_member: false });
  }
  db.prepare("INSERT INTO group_members (group_id, user_id, role, created_at) VALUES (?, ?, 'member', ?)").run(groupId, req.user.id, Date.now());
  db.prepare('UPDATE groups SET members_count = members_count + 1 WHERE id = ?').run(groupId);
  res.json({ is_member: true });
});

// NOTIFICATIONS
router.get('/notifications', requireAuth, (req, res) => {
  const rows = db.prepare(`
    SELECT n.*, u.username as actor_username, u.display_name as actor_name, u.avatar_url as actor_avatar
    FROM notifications n
    LEFT JOIN users u ON u.id = n.actor_id
    WHERE n.user_id = ?
    ORDER BY n.created_at DESC
    LIMIT 60
  `).all(req.user.id);

  const unreadCount = db.prepare('SELECT COUNT(*) as c FROM notifications WHERE user_id = ? AND is_read = 0').get(req.user.id).c;
  res.json({ notifications: rows, unreadCount });
});

router.post('/notifications/read', requireAuth, (_req, res) => {
  db.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ?').run(_req.user.id);
  res.json({ ok: true });
});

export default router;
