import { Router } from 'express';
import { db } from '../db.js';
import { requireAuth } from '../auth.js';
import { fontUpload, inferMediaType, mediaUpload } from '../upload.js';

export function createChatRouter(broadcastToUsers) {
  const router = Router();

  router.get('/conversations', requireAuth, (req, res) => {
    const convs = db.prepare(`
      SELECT c.*,
        (SELECT content FROM messages m WHERE m.conversation_id = c.id ORDER BY m.created_at DESC LIMIT 1) as last_message,
        (SELECT media_type FROM messages m WHERE m.conversation_id = c.id ORDER BY m.created_at DESC LIMIT 1) as last_media_type,
        (SELECT created_at FROM messages m WHERE m.conversation_id = c.id ORDER BY m.created_at DESC LIMIT 1) as last_message_at,
        (SELECT COUNT(*) FROM messages m WHERE m.conversation_id = c.id) as message_count
      FROM conversations c
      JOIN conversation_members cm ON cm.conversation_id = c.id
      WHERE cm.user_id = ?
      ORDER BY COALESCE(last_message_at, c.created_at) DESC
    `).all(req.user.id);

    const enriched = convs.map((c) => {
      const members = db.prepare(`
        SELECT u.id, u.username, u.display_name, u.avatar_url, u.is_verified
        FROM conversation_members cm
        JOIN users u ON u.id = cm.user_id
        WHERE cm.conversation_id = ?
      `).all(c.id);

      const peer = c.type === 'direct' ? members.find((m) => m.id !== req.user.id) || members[0] : null;
      return {
        ...c,
        display_title: c.title || peer?.display_name || 'Cypher Chat',
        display_avatar: c.avatar_url || peer?.avatar_url || '',
        members,
      };
    });

    res.json({ conversations: enriched });
  });

  router.post('/conversations/direct', requireAuth, (req, res) => {
    const targetUserId = Number(req.body?.userId);
    if (!targetUserId || targetUserId === req.user.id) {
      return res.status(400).json({ error: 'Usuario destino inválido' });
    }

    const existing = db.prepare(`
      SELECT c.id FROM conversations c
      JOIN conversation_members cm1 ON cm1.conversation_id = c.id AND cm1.user_id = ?
      JOIN conversation_members cm2 ON cm2.conversation_id = c.id AND cm2.user_id = ?
      WHERE c.type = 'direct'
      LIMIT 1
    `).get(req.user.id, targetUserId);

    if (existing) {
      return res.json({ conversationId: existing.id });
    }

    const now = Date.now();
    const info = db.prepare("INSERT INTO conversations (type, title, created_at) VALUES ('direct', '', ?)").run(now);
    db.prepare('INSERT INTO conversation_members (conversation_id, user_id, joined_at) VALUES (?, ?, ?)').run(info.lastInsertRowid, req.user.id, now);
    db.prepare('INSERT INTO conversation_members (conversation_id, user_id, joined_at) VALUES (?, ?, ?)').run(info.lastInsertRowid, targetUserId, now);

    res.status(201).json({ conversationId: info.lastInsertRowid });
  });

  router.post('/conversations/group', requireAuth, (req, res) => {
    const { title, memberIds = [] } = req.body || {};
    if (!title?.trim()) return res.status(400).json({ error: 'Título requerido' });

    const now = Date.now();
    const info = db.prepare("INSERT INTO conversations (type, title, created_at) VALUES ('group', ?, ?)").run(title.trim(), now);
    const uniqueIds = new Set([req.user.id, ...memberIds.map(Number).filter(Boolean)]);
    const stmt = db.prepare('INSERT OR IGNORE INTO conversation_members (conversation_id, user_id, joined_at) VALUES (?, ?, ?)');
    for (const uid of uniqueIds) {
      stmt.run(info.lastInsertRowid, uid, now);
    }

    res.status(201).json({ conversationId: info.lastInsertRowid });
  });

  router.get('/conversations/:id/messages', requireAuth, (req, res) => {
    const convId = Number(req.params.id);
    const isMember = db.prepare('SELECT 1 FROM conversation_members WHERE conversation_id = ? AND user_id = ?').get(convId, req.user.id);
    if (!isMember) return res.status(403).json({ error: 'No perteneces a esta conversación' });

    const q = (req.query.q || '').trim().toLowerCase();
    const limit = Math.min(Number(req.query.limit) || 500, 2000);

    let rows = db.prepare(`
      SELECT m.*, u.username, u.display_name, u.avatar_url, u.is_verified
      FROM messages m
      JOIN users u ON u.id = m.sender_id
      WHERE m.conversation_id = ?
      ORDER BY m.created_at ASC
      LIMIT ?
    `).all(convId, limit);

    if (q) {
      rows = rows.filter(
        (m) =>
          (m.content || '').toLowerCase().includes(q) ||
          (m.display_name || '').toLowerCase().includes(q)
      );
    }

    res.json({ messages: rows });
  });

  router.post('/conversations/:id/messages', requireAuth, mediaUpload.single('file'), (req, res) => {
    const convId = Number(req.params.id);
    const isMember = db.prepare('SELECT 1 FROM conversation_members WHERE conversation_id = ? AND user_id = ?').get(convId, req.user.id);
    if (!isMember) return res.status(403).json({ error: 'No perteneces a esta conversación' });

    const {
      content = '',
      media_url = '',
      media_type = 'none',
      font_family = 'Space Grotesk',
      font_color = '#f4f4f5',
    } = req.body || {};

    const finalMediaUrl = req.file ? `/uploads/media/${req.file.filename}` : media_url.trim();
    const finalMediaType = req.file
      ? inferMediaType(req.file.mimetype, req.file.originalname)
      : finalMediaUrl
        ? media_type || 'audio'
        : 'none';

    if (!content.trim() && !finalMediaUrl) {
      return res.status(400).json({ error: 'Mensaje vacío' });
    }

    const now = Date.now();
    const info = db.prepare(`
      INSERT INTO messages (conversation_id, sender_id, content, media_url, media_type, font_family, font_color, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      convId,
      req.user.id,
      content.trim(),
      finalMediaUrl,
      finalMediaType === 'gif' ? 'image' : finalMediaType,
      font_family,
      font_color,
      now
    );

    const msg = db.prepare(`
      SELECT m.*, u.username, u.display_name, u.avatar_url, u.is_verified
      FROM messages m JOIN users u ON u.id = m.sender_id WHERE m.id = ?
    `).get(info.lastInsertRowid);

    const members = db.prepare('SELECT user_id FROM conversation_members WHERE conversation_id = ?').all(convId);
    const memberIds = members.map((m) => m.user_id);

    broadcastToUsers(memberIds, {
      type: 'chat_message',
      conversationId: convId,
      message: msg,
    });

    // Store notification for direct messages
    const conv = db.prepare('SELECT type FROM conversations WHERE id = ?').get(convId);
    if (conv?.type === 'direct') {
      for (const uid of memberIds) {
        if (uid !== req.user.id) {
          db.prepare(`
            INSERT INTO notifications (user_id, actor_id, type, title, body, link_tab, target_id, created_at)
            VALUES (?, ?, 'message', ?, ?, 'chat', ?, ?)
          `).run(
            uid,
            req.user.id,
            `Mensaje nuevo de ${req.user.display_name}`,
            content.trim().slice(0, 90) || `Envió un archivo (${finalMediaType})`,
            convId,
            now
          );
        }
      }
    }

    res.status(201).json({ message: msg });
  });

  router.get('/conversations/:id/export', requireAuth, (req, res) => {
    const convId = Number(req.params.id);
    const isMember = db.prepare('SELECT 1 FROM conversation_members WHERE conversation_id = ? AND user_id = ?').get(convId, req.user.id);
    if (!isMember) return res.status(403).json({ error: 'No autorizado' });

    const conv = db.prepare('SELECT * FROM conversations WHERE id = ?').get(convId);
    const messages = db.prepare(`
      SELECT m.id, m.content, m.media_url, m.media_type, m.font_family, m.created_at, u.username, u.display_name
      FROM messages m JOIN users u ON u.id = m.sender_id
      WHERE m.conversation_id = ?
      ORDER BY m.created_at ASC
    `).all(convId);

    res.setHeader('Content-Disposition', `attachment; filename="rappers-chat-${convId}-history.json"`);
    res.json({
      exportedAt: new Date().toISOString(),
      conversation: conv,
      totalMessages: messages.length,
      messages,
    });
  });

  // Custom External Fonts (URL or downloaded .ttf/.otf/.woff2 file)
  router.get('/fonts', requireAuth, (req, res) => {
    const fonts = db.prepare('SELECT * FROM custom_fonts WHERE user_id = ? ORDER BY created_at DESC').all(req.user.id);
    res.json({ fonts });
  });

  router.post('/fonts/url', requireAuth, (req, res) => {
    const { name, source_url, font_family } = req.body || {};
    if (!name?.trim() || !source_url?.trim()) {
      return res.status(400).json({ error: 'Nombre y URL de fuente requeridos' });
    }
    const family = (font_family || name).trim();
    const info = db.prepare(`
      INSERT INTO custom_fonts (user_id, name, source_type, source_url, font_family, created_at)
      VALUES (?, ?, 'url', ?, ?, ?)
    `).run(req.user.id, name.trim(), source_url.trim(), family, Date.now());

    const font = db.prepare('SELECT * FROM custom_fonts WHERE id = ?').get(info.lastInsertRowid);
    res.status(201).json({ font });
  });

  router.post('/fonts/upload', requireAuth, fontUpload.single('file'), (req, res) => {
    if (!req.file) return res.status(400).json({ error: 'Sube un archivo .ttf, .otf, .woff o .woff2' });
    const rawName = (req.body?.name || req.file.originalname.replace(/\.[^.]+$/, '')).trim();
    const fontFamily = `Custom_${rawName.replace(/[^a-zA-Z0-9]/g, '_')}_${Date.now()}`;
    const sourceUrl = `/uploads/fonts/${req.file.filename}`;

    const info = db.prepare(`
      INSERT INTO custom_fonts (user_id, name, source_type, source_url, font_family, created_at)
      VALUES (?, ?, 'file', ?, ?, ?)
    `).run(req.user.id, rawName, sourceUrl, fontFamily, Date.now());

    const font = db.prepare('SELECT * FROM custom_fonts WHERE id = ?').get(info.lastInsertRowid);
    res.status(201).json({ font });
  });

  router.delete('/fonts/:id', requireAuth, (req, res) => {
    db.prepare('DELETE FROM custom_fonts WHERE id = ? AND user_id = ?').run(Number(req.params.id), req.user.id);
    res.json({ ok: true });
  });

  return router;
}
