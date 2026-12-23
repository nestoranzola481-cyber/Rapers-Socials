import { Router } from 'express';
import { db } from '../db.js';
import { requireAuth } from '../auth.js';
import { inferMediaType, mediaUpload } from '../upload.js';

const router = Router();

function enrichPosts(rows, viewerId) {
  if (!rows.length) return [];

  const postIds = rows.map((r) => r.id);
  const placeholders = postIds.map(() => '?').join(',');

  const likes = db.prepare(
    `SELECT post_id, reaction FROM post_likes WHERE user_id = ? AND post_id IN (${placeholders})`
  ).all(viewerId, ...postIds);
  const likeMap = new Map(likes.map((l) => [l.post_id, l.reaction]));

  const comments = db.prepare(`
    SELECT c.*, u.username, u.display_name, u.avatar_url, u.is_verified
    FROM post_comments c
    JOIN users u ON u.id = c.user_id
    WHERE c.post_id IN (${placeholders})
    ORDER BY c.created_at ASC
  `).all(...postIds);

  const commentMap = new Map();
  for (const c of comments) {
    if (!commentMap.has(c.post_id)) commentMap.set(c.post_id, []);
    commentMap.get(c.post_id).push(c);
  }

  return rows.map((p) => ({
    ...p,
    viewer_reaction: likeMap.get(p.id) || null,
    comments: commentMap.get(p.id) || [],
  }));
}

router.get('/', requireAuth, (req, res) => {
  const { scope = 'global', userId, groupId, pageId, limit = 50 } = req.query;
  const maxRows = Math.min(Number(limit) || 50, 100);

  let where = '1=1';
  const params = [];

  if (scope === 'wall' && userId) {
    where = '(p.wall_user_id = ? OR (p.user_id = ? AND p.wall_user_id IS NULL AND p.group_id IS NULL AND p.page_id IS NULL))';
    params.push(Number(userId), Number(userId));
  } else if (scope === 'following') {
    where = '(p.user_id = ? OR p.user_id IN (SELECT following_id FROM follows WHERE follower_id = ?))';
    params.push(req.user.id, req.user.id);
  } else if (scope === 'group' && groupId) {
    where = 'p.group_id = ?';
    params.push(Number(groupId));
  } else if (scope === 'page' && pageId) {
    where = 'p.page_id = ?';
    params.push(Number(pageId));
  } else if (scope === 'news') {
    where = 'p.is_news = 1';
  }

  const rows = db.prepare(`
    SELECT p.*,
      u.username, u.display_name, u.mc_alias, u.avatar_url, u.is_verified, u.is_bot,
      g.name as group_name,
      pg.name as page_name
    FROM posts p
    JOIN users u ON u.id = p.user_id
    LEFT JOIN groups g ON g.id = p.group_id
    LEFT JOIN pages pg ON pg.id = p.page_id
    WHERE ${where}
    ORDER BY p.created_at DESC
    LIMIT ?
  `).all(...params, maxRows);

  res.json({ posts: enrichPosts(rows, req.user.id) });
});

router.post('/', requireAuth, mediaUpload.single('file'), (req, res) => {
  const {
    content = '',
    link_url = '',
    link_title = '',
    media_url = '',
    media_type = 'none',
    wall_user_id = null,
    group_id = null,
    page_id = null,
  } = req.body || {};

  const finalMediaUrl = req.file ? `/uploads/media/${req.file.filename}` : media_url.trim();
  const finalMediaType = req.file
    ? inferMediaType(req.file.mimetype, req.file.originalname)
    : finalMediaUrl
      ? media_type || 'image'
      : 'none';

  const cleanLink = link_url.trim();
  let linkDomain = '';
  if (cleanLink) {
    try {
      linkDomain = new URL(cleanLink).hostname.replace(/^www\./, '');
    } catch {
      linkDomain = 'link';
    }
  }

  if (!content.trim() && !finalMediaUrl && !cleanLink) {
    return res.status(400).json({ error: 'Escribe algo o adjunta audio, imagen, video o link' });
  }

  const now = Date.now();
  const info = db.prepare(`
    INSERT INTO posts (
      user_id, wall_user_id, group_id, page_id, content,
      media_url, media_type, link_url, link_title, link_domain, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    req.user.id,
    wall_user_id ? Number(wall_user_id) : null,
    group_id ? Number(group_id) : null,
    page_id ? Number(page_id) : null,
    content.trim(),
    finalMediaUrl,
    finalMediaType,
    cleanLink,
    (link_title || cleanLink).trim(),
    linkDomain,
    now
  );

  // Notify wall owner if posting on someone else's wall
  if (wall_user_id && Number(wall_user_id) !== req.user.id) {
    db.prepare(`
      INSERT INTO notifications (user_id, actor_id, type, title, body, link_tab, target_id, created_at)
      VALUES (?, ?, 'comment', ?, ?, 'profile', ?, ?)
    `).run(
      Number(wall_user_id),
      req.user.id,
      `${req.user.display_name} publicó en tu muro`,
      content.trim().slice(0, 100) || 'Compartió un archivo contigo',
      Number(wall_user_id),
      now
    );
  }

  const created = db.prepare(`
    SELECT p.*, u.username, u.display_name, u.mc_alias, u.avatar_url, u.is_verified, u.is_bot,
      g.name as group_name, pg.name as page_name
    FROM posts p
    JOIN users u ON u.id = p.user_id
    LEFT JOIN groups g ON g.id = p.group_id
    LEFT JOIN pages pg ON pg.id = p.page_id
    WHERE p.id = ?
  `).get(info.lastInsertRowid);

  res.status(201).json({ post: enrichPosts([created], req.user.id)[0] });
});

router.post('/:id/like', requireAuth, (req, res) => {
  const postId = Number(req.params.id);
  const reaction = ['fire', 'mic', 'crown'].includes(req.body?.reaction) ? req.body.reaction : 'fire';

  const post = db.prepare('SELECT * FROM posts WHERE id = ?').get(postId);
  if (!post) return res.status(404).json({ error: 'Post no encontrado' });

  const existing = db.prepare('SELECT reaction FROM post_likes WHERE post_id = ? AND user_id = ?').get(postId, req.user.id);
  if (existing && existing.reaction === reaction) {
    db.prepare('DELETE FROM post_likes WHERE post_id = ? AND user_id = ?').run(postId, req.user.id);
    db.prepare('UPDATE posts SET likes_count = MAX(0, likes_count - 1) WHERE id = ?').run(postId);
    const updated = db.prepare('SELECT likes_count FROM posts WHERE id = ?').get(postId);
    return res.json({ viewer_reaction: null, likes_count: updated.likes_count });
  }

  if (existing) {
    db.prepare('UPDATE post_likes SET reaction = ? WHERE post_id = ? AND user_id = ?').run(reaction, postId, req.user.id);
  } else {
    db.prepare('INSERT INTO post_likes (post_id, user_id, reaction, created_at) VALUES (?, ?, ?, ?)').run(postId, req.user.id, reaction, Date.now());
    db.prepare('UPDATE posts SET likes_count = likes_count + 1 WHERE id = ?').run(postId);

    if (post.user_id !== req.user.id) {
      db.prepare(`
        INSERT INTO notifications (user_id, actor_id, type, title, body, link_tab, target_id, created_at)
        VALUES (?, ?, 'like', ?, ?, 'feed', ?, ?)
      `).run(
        post.user_id,
        req.user.id,
        `${req.user.display_name} reaccionó a tu post`,
        post.content.slice(0, 80) || 'Publicación multimedia',
        postId,
        Date.now()
      );
    }
  }

  const updated = db.prepare('SELECT likes_count FROM posts WHERE id = ?').get(postId);
  res.json({ viewer_reaction: reaction, likes_count: updated.likes_count });
});

router.post('/:id/repost', requireAuth, (req, res) => {
  const postId = Number(req.params.id);
  const orig = db.prepare('SELECT * FROM posts WHERE id = ?').get(postId);
  if (!orig) return res.status(404).json({ error: 'Post no encontrado' });

  db.prepare('UPDATE posts SET reposts_count = reposts_count + 1 WHERE id = ?').run(postId);
  const updated = db.prepare('SELECT reposts_count FROM posts WHERE id = ?').get(postId);
  res.json({ reposts_count: updated.reposts_count });
});

router.post('/:id/comments', requireAuth, (req, res) => {
  const postId = Number(req.params.id);
  const content = (req.body?.content || '').trim();
  if (!content) return res.status(400).json({ error: 'Comentario vacío' });

  const post = db.prepare('SELECT * FROM posts WHERE id = ?').get(postId);
  if (!post) return res.status(404).json({ error: 'Post no encontrado' });

  const now = Date.now();
  const info = db.prepare(
    'INSERT INTO post_comments (post_id, user_id, content, created_at) VALUES (?, ?, ?, ?)'
  ).run(postId, req.user.id, content, now);

  if (post.user_id !== req.user.id) {
    db.prepare(`
      INSERT INTO notifications (user_id, actor_id, type, title, body, link_tab, target_id, created_at)
      VALUES (?, ?, 'comment', ?, ?, 'feed', ?, ?)
    `).run(
      post.user_id,
      req.user.id,
      `${req.user.display_name} comentó tu post`,
      content.slice(0, 100),
      postId,
      now
    );
  }

  const comment = db.prepare(`
    SELECT c.*, u.username, u.display_name, u.avatar_url, u.is_verified
    FROM post_comments c JOIN users u ON u.id = c.user_id WHERE c.id = ?
  `).get(info.lastInsertRowid);

  res.status(201).json({ comment });
});

router.delete('/:id', requireAuth, (req, res) => {
  db.prepare('DELETE FROM posts WHERE id = ? AND user_id = ?').run(Number(req.params.id), req.user.id);
  res.json({ ok: true });
});

// Stories & Reels
router.get('/stories-reels', requireAuth, (_req, res) => {
  const items = db.prepare(`
    SELECT sr.*, u.username, u.display_name, u.avatar_url, u.is_verified
    FROM stories_reels sr
    JOIN users u ON u.id = sr.user_id
    ORDER BY sr.created_at DESC
    LIMIT 60
  `).all();
  res.json({ items });
});

router.post('/stories-reels', requireAuth, mediaUpload.single('file'), (req, res) => {
  const { kind = 'reel', caption = '', audio_title = '', media_url = '', media_type = 'image' } = req.body || {};
  const finalUrl = req.file ? `/uploads/media/${req.file.filename}` : media_url.trim();
  if (!finalUrl) return res.status(400).json({ error: 'Sube una imagen o video para tu Story/Reel' });

  const inferred = req.file ? inferMediaType(req.file.mimetype, req.file.originalname) : media_type;
  const finalType = inferred === 'video' ? 'video' : 'image';

  const info = db.prepare(`
    INSERT INTO stories_reels (user_id, kind, media_url, media_type, caption, audio_title, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    req.user.id,
    kind === 'story' ? 'story' : 'reel',
    finalUrl,
    finalType,
    caption.trim(),
    audio_title.trim(),
    Date.now()
  );

  const item = db.prepare(`
    SELECT sr.*, u.username, u.display_name, u.avatar_url, u.is_verified
    FROM stories_reels sr JOIN users u ON u.id = sr.user_id WHERE sr.id = ?
  `).get(info.lastInsertRowid);

  res.status(201).json({ item });
});

router.post('/stories-reels/:id/like', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  db.prepare('UPDATE stories_reels SET likes_count = likes_count + 1 WHERE id = ?').run(id);
  const item = db.prepare('SELECT likes_count FROM stories_reels WHERE id = ?').get(id);
  res.json({ likes_count: item?.likes_count || 0 });
});

export default router;
