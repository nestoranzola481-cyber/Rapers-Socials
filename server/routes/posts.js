import { Router } from 'express';
import { dbAll, dbGet, dbRun } from '../db.js';
import { requireAuth } from '../auth.js';
import { inferMediaType, mediaUpload, storeUploadedFile } from '../upload.js';

const router = Router();
const VALID_VISIBILITIES = ['public', 'friends', 'private', 'hidden'];

function visibilityWhere(alias) {
  return `(
    COALESCE(${alias}.visibility, 'public') = 'public'
    OR ${alias}.user_id = ?
    OR (
      ${alias}.visibility = 'friends'
      AND EXISTS(
        SELECT 1 FROM follows f
        WHERE f.follower_id = ${alias}.user_id AND f.following_id = ?
      )
    )
  )`;
}

async function enrichPosts(rows, viewerId) {
  if (!rows.length) return [];

  const postIds = rows.map((r) => r.id);
  const placeholders = postIds.map(() => '?').join(',');

  const likes = await dbAll(
    `SELECT post_id, reaction FROM post_likes WHERE user_id = ? AND post_id IN (${placeholders})`,
    viewerId,
    ...postIds
  );
  const likeMap = new Map(likes.map((l) => [l.post_id, l.reaction]));

  const comments = await dbAll(
    `
    SELECT c.*, u.username, u.display_name, u.avatar_url, u.is_verified
    FROM post_comments c
    JOIN users u ON u.id = c.user_id
    WHERE c.post_id IN (${placeholders})
    ORDER BY c.created_at ASC
  `,
    ...postIds
  );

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

export async function enrichStoriesReels(rows) {
  if (!rows.length) return [];
  const ids = rows.map((r) => r.id);
  const placeholders = ids.map(() => '?').join(',');

  const comments = await dbAll(
    `
    SELECT c.*, u.username, u.display_name, u.avatar_url, u.is_verified
    FROM story_reel_comments c
    JOIN users u ON u.id = c.user_id
    WHERE c.story_reel_id IN (${placeholders})
    ORDER BY c.created_at ASC
  `,
    ...ids
  );

  const map = new Map();
  for (const c of comments) {
    if (!map.has(c.story_reel_id)) map.set(c.story_reel_id, []);
    map.get(c.story_reel_id).push(c);
  }

  return rows.map((item) => ({
    ...item,
    comments: map.get(item.id) || [],
  }));
}

router.get('/', requireAuth, async (req, res) => {
  try {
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

    const rows = await dbAll(
      `
      SELECT p.*,
        u.username, u.display_name, u.mc_alias, u.avatar_url, u.is_verified, u.is_bot,
        g.name as group_name,
        pg.name as page_name
      FROM posts p
      JOIN users u ON u.id = p.user_id
      LEFT JOIN groups g ON g.id = p.group_id
      LEFT JOIN pages pg ON pg.id = p.page_id
      WHERE (${where}) AND COALESCE(u.is_active, 1) = 1 AND ${visibilityWhere('p')}
      ORDER BY p.created_at DESC
      LIMIT ?
    `,
      ...params,
      req.user.id,
      req.user.id,
      maxRows
    );

    res.json({ posts: await enrichPosts(rows, req.user.id) });
  } catch (err) {
    console.error('GET /posts error:', err);
    res.status(500).json({ error: 'Error al cargar publicaciones' });
  }
});

router.post('/', requireAuth, mediaUpload.single('file'), async (req, res) => {
  try {
    const {
      content = '',
      link_url = '',
      link_title = '',
      media_url = '',
      media_type = 'none',
      wall_user_id = null,
      group_id = null,
      page_id = null,
      visibility = 'public',
    } = req.body || {};

    // Posts inside groups or pages are always public to the group/page
    const isGroupOrPage = !!(group_id || page_id);
    const cleanVisibility = !isGroupOrPage && VALID_VISIBILITIES.includes(visibility) ? visibility : 'public';

    const finalMediaUrl = req.file ? await storeUploadedFile(req.file, 'media') : media_url.trim();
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
    const info = await dbRun(
      `
      INSERT INTO posts (
        user_id, wall_user_id, group_id, page_id, content,
        media_url, media_type, link_url, link_title, link_domain, visibility, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `,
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
      cleanVisibility,
      now
    );

    if (wall_user_id && Number(wall_user_id) !== req.user.id) {
      await dbRun(
        `
        INSERT INTO notifications (user_id, actor_id, type, title, body, link_tab, target_id, created_at)
        VALUES (?, ?, 'comment', ?, ?, 'profile', ?, ?)
      `,
        Number(wall_user_id),
        req.user.id,
        `${req.user.display_name} publicó en tu muro`,
        content.trim().slice(0, 100) || 'Compartió un archivo contigo',
        Number(wall_user_id),
        now
      );
    }

    const created = await dbGet(
      `
      SELECT p.*, u.username, u.display_name, u.mc_alias, u.avatar_url, u.is_verified, u.is_bot,
        g.name as group_name, pg.name as page_name
      FROM posts p
      JOIN users u ON u.id = p.user_id
      LEFT JOIN groups g ON g.id = p.group_id
      LEFT JOIN pages pg ON pg.id = p.page_id
      WHERE p.id = ?
    `,
      info.lastInsertRowid
    );

    const enriched = await enrichPosts([created], req.user.id);
    res.status(201).json({ post: enriched[0] });
  } catch (err) {
    console.error('POST /posts error:', err);
    res.status(500).json({ error: 'Error al publicar' });
  }
});

router.post('/:id/like', requireAuth, async (req, res) => {
  try {
    const postId = Number(req.params.id);
    const reaction = ['fire', 'mic', 'crown'].includes(req.body?.reaction) ? req.body.reaction : 'fire';

    const post = await dbGet('SELECT * FROM posts WHERE id = ?', postId);
    if (!post) return res.status(404).json({ error: 'Post no encontrado' });

    const existing = await dbGet('SELECT reaction FROM post_likes WHERE post_id = ? AND user_id = ?', postId, req.user.id);
    if (existing && existing.reaction === reaction) {
      await dbRun('DELETE FROM post_likes WHERE post_id = ? AND user_id = ?', postId, req.user.id);
      await dbRun('UPDATE posts SET likes_count = MAX(0, likes_count - 1) WHERE id = ?', postId);
      const updated = await dbGet('SELECT likes_count FROM posts WHERE id = ?', postId);
      return res.json({ viewer_reaction: null, likes_count: updated.likes_count });
    }

    if (existing) {
      await dbRun('UPDATE post_likes SET reaction = ? WHERE post_id = ? AND user_id = ?', reaction, postId, req.user.id);
    } else {
      await dbRun('INSERT INTO post_likes (post_id, user_id, reaction, created_at) VALUES (?, ?, ?, ?)', postId, req.user.id, reaction, Date.now());
      await dbRun('UPDATE posts SET likes_count = likes_count + 1 WHERE id = ?', postId);

      if (Number(post.user_id) !== Number(req.user.id)) {
        await dbRun(
          `
          INSERT INTO notifications (user_id, actor_id, type, title, body, link_tab, target_id, created_at)
          VALUES (?, ?, 'like', ?, ?, 'feed', ?, ?)
        `,
          post.user_id,
          req.user.id,
          `${req.user.display_name} reaccionó a tu post`,
          post.content.slice(0, 80) || 'Publicación multimedia',
          postId,
          Date.now()
        );
      }
    }

    const updated = await dbGet('SELECT likes_count FROM posts WHERE id = ?', postId);
    res.json({ viewer_reaction: reaction, likes_count: updated.likes_count });
  } catch (err) {
    console.error('POST /posts/:id/like error:', err);
    res.status(500).json({ error: 'Error al reaccionar' });
  }
});

router.post('/:id/repost', requireAuth, async (req, res) => {
  try {
    const postId = Number(req.params.id);
    const orig = await dbGet('SELECT * FROM posts WHERE id = ?', postId);
    if (!orig) return res.status(404).json({ error: 'Post no encontrado' });

    await dbRun('UPDATE posts SET reposts_count = reposts_count + 1 WHERE id = ?', postId);
    const updated = await dbGet('SELECT reposts_count FROM posts WHERE id = ?', postId);
    res.json({ reposts_count: updated.reposts_count });
  } catch (err) {
    console.error('POST /posts/:id/repost error:', err);
    res.status(500).json({ error: 'Error al compartir' });
  }
});

router.post('/:id/comments', requireAuth, async (req, res) => {
  try {
    const postId = Number(req.params.id);
    const content = (req.body?.content || '').trim();
    if (!content) return res.status(400).json({ error: 'Comentario vacío' });

    const post = await dbGet('SELECT * FROM posts WHERE id = ?', postId);
    if (!post) return res.status(404).json({ error: 'Post no encontrado' });

    const now = Date.now();
    const info = await dbRun(
      'INSERT INTO post_comments (post_id, user_id, content, created_at) VALUES (?, ?, ?, ?)',
      postId,
      req.user.id,
      content,
      now
    );

    if (Number(post.user_id) !== Number(req.user.id)) {
      await dbRun(
        `
        INSERT INTO notifications (user_id, actor_id, type, title, body, link_tab, target_id, created_at)
        VALUES (?, ?, 'comment', ?, ?, 'feed', ?, ?)
      `,
        post.user_id,
        req.user.id,
        `${req.user.display_name} comentó tu post`,
        content.slice(0, 100),
        postId,
        now
      );
    }

    const comment = await dbGet(
      `
      SELECT c.*, u.username, u.display_name, u.avatar_url, u.is_verified
      FROM post_comments c JOIN users u ON u.id = c.user_id WHERE c.id = ?
    `,
      info.lastInsertRowid
    );

    res.status(201).json({ comment });
  } catch (err) {
    console.error('POST /posts/:id/comments error:', err);
    res.status(500).json({ error: 'Error al comentar' });
  }
});

router.put('/comments/:commentId', requireAuth, async (req, res) => {
  try {
    const commentId = Number(req.params.commentId);
    const content = (req.body?.content || '').trim();
    if (!content) return res.status(400).json({ error: 'Comentario vacío' });

    const existing = await dbGet('SELECT * FROM post_comments WHERE id = ? AND user_id = ?', commentId, req.user.id);
    if (!existing) return res.status(404).json({ error: 'Comentario no encontrado o no te pertenece' });

    await dbRun('UPDATE post_comments SET content = ?, edited_at = ? WHERE id = ? AND user_id = ?', content, Date.now(), commentId, req.user.id);
    const comment = await dbGet(
      'SELECT c.*, u.username, u.display_name, u.avatar_url, u.is_verified FROM post_comments c JOIN users u ON u.id = c.user_id WHERE c.id = ?',
      commentId
    );
    res.json({ comment });
  } catch (err) {
    console.error('PUT /posts/comments/:commentId error:', err);
    res.status(500).json({ error: 'Error al editar comentario' });
  }
});

router.delete('/comments/:commentId', requireAuth, async (req, res) => {
  try {
    await dbRun('DELETE FROM post_comments WHERE id = ? AND user_id = ?', Number(req.params.commentId), req.user.id);
    res.json({ ok: true });
  } catch (err) {
    console.error('DELETE /posts/comments/:commentId error:', err);
    res.status(500).json({ error: 'Error al eliminar comentario' });
  }
});

// Stories & Reels (declared BEFORE /:id routes)
router.get('/stories-reels', requireAuth, async (req, res) => {
  try {
    const rows = await dbAll(
      `
      SELECT sr.*, u.username, u.display_name, u.avatar_url, u.is_verified
      FROM stories_reels sr
      JOIN users u ON u.id = sr.user_id
      WHERE COALESCE(u.is_active, 1) = 1 AND ${visibilityWhere('sr')}
      ORDER BY sr.created_at DESC
      LIMIT 60
    `,
      req.user.id,
      req.user.id
    );
    res.json({ items: await enrichStoriesReels(rows) });
  } catch (err) {
    console.error('GET /posts/stories-reels error:', err);
    res.status(500).json({ error: 'Error al cargar stories/reels' });
  }
});

router.post('/stories-reels', requireAuth, mediaUpload.single('file'), async (req, res) => {
  try {
    const {
      kind = 'reel',
      caption = '',
      audio_title = '',
      media_url = '',
      media_type = 'image',
      visibility = 'public',
    } = req.body || {};
    const finalUrl = req.file ? await storeUploadedFile(req.file, 'media') : media_url.trim();
    if (!finalUrl) return res.status(400).json({ error: 'Sube una imagen o video para tu Story/Reel' });

    const inferred = req.file ? inferMediaType(req.file.mimetype, req.file.originalname) : media_type;
    const finalType = inferred === 'video' ? 'video' : 'image';
    const cleanVisibility = VALID_VISIBILITIES.includes(visibility) ? visibility : 'public';

    const info = await dbRun(
      `
      INSERT INTO stories_reels (user_id, kind, media_url, media_type, caption, audio_title, visibility, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `,
      req.user.id,
      kind === 'story' ? 'story' : 'reel',
      finalUrl,
      finalType,
      caption.trim(),
      audio_title.trim(),
      cleanVisibility,
      Date.now()
    );

    const row = await dbGet(
      `
      SELECT sr.*, u.username, u.display_name, u.avatar_url, u.is_verified
      FROM stories_reels sr JOIN users u ON u.id = sr.user_id WHERE sr.id = ?
    `,
      info.lastInsertRowid
    );

    const [item] = await enrichStoriesReels([row]);
    res.status(201).json({ item });
  } catch (err) {
    console.error('POST /posts/stories-reels error:', err);
    res.status(500).json({ error: 'Error al subir story/reel' });
  }
});

router.put('/stories-reels/:id', requireAuth, async (req, res) => {
  try {
    const id = Number(req.params.id);
    const existing = await dbGet('SELECT * FROM stories_reels WHERE id = ? AND user_id = ?', id, req.user.id);
    if (!existing) return res.status(404).json({ error: 'Story/Reel no encontrado o no te pertenece' });

    const nextCaption = req.body?.caption !== undefined ? String(req.body.caption).trim() : existing.caption;
    const nextAudio = req.body?.audio_title !== undefined ? String(req.body.audio_title).trim() : existing.audio_title;
    const rawVis = req.body?.visibility;
    const nextVisibility = VALID_VISIBILITIES.includes(rawVis)
      ? rawVis
      : existing.visibility || 'public';

    await dbRun(
      'UPDATE stories_reels SET caption = ?, audio_title = ?, visibility = ? WHERE id = ? AND user_id = ?',
      nextCaption,
      nextAudio,
      nextVisibility,
      id,
      req.user.id
    );

    const row = await dbGet(
      `
      SELECT sr.*, u.username, u.display_name, u.avatar_url, u.is_verified
      FROM stories_reels sr JOIN users u ON u.id = sr.user_id WHERE sr.id = ?
    `,
      id
    );
    const [item] = await enrichStoriesReels([row]);
    res.json({ item });
  } catch (err) {
    console.error('PUT /posts/stories-reels/:id error:', err);
    res.status(500).json({ error: 'Error al editar story/reel' });
  }
});

router.delete('/stories-reels/:id', requireAuth, async (req, res) => {
  try {
    const id = Number(req.params.id);
    await dbRun('DELETE FROM stories_reels WHERE id = ? AND user_id = ?', id, req.user.id);
    res.json({ ok: true });
  } catch (err) {
    console.error('DELETE /posts/stories-reels/:id error:', err);
    res.status(500).json({ error: 'Error al eliminar story/reel' });
  }
});

router.post('/stories-reels/:id/like', requireAuth, async (req, res) => {
  try {
    const id = Number(req.params.id);
    await dbRun('UPDATE stories_reels SET likes_count = likes_count + 1 WHERE id = ?', id);
    const item = await dbGet('SELECT likes_count FROM stories_reels WHERE id = ?', id);
    res.json({ likes_count: item?.likes_count || 0 });
  } catch (err) {
    console.error('POST /posts/stories-reels/:id/like error:', err);
    res.status(500).json({ error: 'Error al dar like' });
  }
});

router.post('/stories-reels/:id/comments', requireAuth, async (req, res) => {
  try {
    const id = Number(req.params.id);
    const content = (req.body?.content || '').trim();
    if (!content) return res.status(400).json({ error: 'Comentario vacío' });

    const sr = await dbGet('SELECT * FROM stories_reels WHERE id = ?', id);
    if (!sr) return res.status(404).json({ error: 'Reel/Historia no encontrada' });

    const now = Date.now();
    const info = await dbRun(
      'INSERT INTO story_reel_comments (story_reel_id, user_id, content, created_at) VALUES (?, ?, ?, ?)',
      id,
      req.user.id,
      content,
      now
    );

    if (Number(sr.user_id) !== Number(req.user.id)) {
      await dbRun(
        `
        INSERT INTO notifications (user_id, actor_id, type, title, body, link_tab, target_id, created_at)
        VALUES (?, ?, 'comment', ?, ?, 'reels', ?, ?)
      `,
        sr.user_id,
        req.user.id,
        `${req.user.display_name} comentó tu ${sr.kind === 'story' ? 'historia' : 'reel'}`,
        content.slice(0, 100),
        id,
        now
      );
    }

    const comment = await dbGet(
      `
      SELECT c.*, u.username, u.display_name, u.avatar_url, u.is_verified
      FROM story_reel_comments c JOIN users u ON u.id = c.user_id WHERE c.id = ?
    `,
      info.lastInsertRowid
    );
    res.status(201).json({ comment });
  } catch (err) {
    console.error('POST /posts/stories-reels/:id/comments error:', err);
    res.status(500).json({ error: 'Error al comentar' });
  }
});

router.put('/stories-reels/comments/:commentId', requireAuth, async (req, res) => {
  try {
    const commentId = Number(req.params.commentId);
    const content = (req.body?.content || '').trim();
    if (!content) return res.status(400).json({ error: 'Comentario vacío' });

    const existing = await dbGet('SELECT * FROM story_reel_comments WHERE id = ? AND user_id = ?', commentId, req.user.id);
    if (!existing) return res.status(404).json({ error: 'Comentario no encontrado' });

    await dbRun(
      'UPDATE story_reel_comments SET content = ?, edited_at = ? WHERE id = ? AND user_id = ?',
      content,
      Date.now(),
      commentId,
      req.user.id
    );
    const comment = await dbGet(
      'SELECT c.*, u.username, u.display_name, u.avatar_url, u.is_verified FROM story_reel_comments c JOIN users u ON u.id = c.user_id WHERE c.id = ?',
      commentId
    );
    res.json({ comment });
  } catch (err) {
    console.error('PUT /posts/stories-reels/comments/:commentId error:', err);
    res.status(500).json({ error: 'Error al editar comentario' });
  }
});

router.delete('/stories-reels/comments/:commentId', requireAuth, async (req, res) => {
  try {
    await dbRun('DELETE FROM story_reel_comments WHERE id = ? AND user_id = ?', Number(req.params.commentId), req.user.id);
    res.json({ ok: true });
  } catch (err) {
    console.error('DELETE /posts/stories-reels/comments/:commentId error:', err);
    res.status(500).json({ error: 'Error al eliminar comentario' });
  }
});

router.put('/:id', requireAuth, async (req, res) => {
  try {
    const postId = Number(req.params.id);
    const existing = await dbGet('SELECT * FROM posts WHERE id = ? AND user_id = ?', postId, req.user.id);
    if (!existing) return res.status(404).json({ error: 'Publicación no encontrada o no te pertenece' });

    const nextContent = req.body?.content !== undefined ? String(req.body.content).trim() : existing.content;
    const isGroupOrPage = !!(existing.group_id || existing.page_id);
    const rawVis = req.body?.visibility;
    const nextVisibility = isGroupOrPage
      ? 'public'
      : VALID_VISIBILITIES.includes(rawVis)
        ? rawVis
        : existing.visibility || 'public';

    await dbRun(
      'UPDATE posts SET content = ?, visibility = ? WHERE id = ? AND user_id = ?',
      nextContent,
      nextVisibility,
      postId,
      req.user.id
    );

    const updated = await dbGet(
      `
      SELECT p.*, u.username, u.display_name, u.mc_alias, u.avatar_url, u.is_verified, u.is_bot,
        g.name as group_name, pg.name as page_name
      FROM posts p
      JOIN users u ON u.id = p.user_id
      LEFT JOIN groups g ON g.id = p.group_id
      LEFT JOIN pages pg ON pg.id = p.page_id
      WHERE p.id = ?
    `,
      postId
    );
    const enriched = await enrichPosts([updated], req.user.id);
    res.json({ post: enriched[0] });
  } catch (err) {
    console.error('PUT /posts/:id error:', err);
    res.status(500).json({ error: 'Error al editar publicación' });
  }
});

router.delete('/:id', requireAuth, async (req, res) => {
  try {
    await dbRun('DELETE FROM posts WHERE id = ? AND user_id = ?', Number(req.params.id), req.user.id);
    res.json({ ok: true });
  } catch (err) {
    console.error('DELETE /posts/:id error:', err);
    res.status(500).json({ error: 'Error al eliminar publicación' });
  }
});

export default router;
