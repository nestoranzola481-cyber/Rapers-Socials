import { Router } from 'express';
import { dbAll, dbGet, dbRun } from '../db.js';
import { requireAuth } from '../auth.js';
import { fontUpload, inferMediaType, mediaUpload, storeUploadedFile } from '../upload.js';

export function createChatRouter(broadcastToUsers) {
  const router = Router();

  router.get('/conversations', requireAuth, async (req, res) => {
    try {
      const convs = await dbAll(
        `
        SELECT c.*,
          (SELECT content FROM messages m WHERE m.conversation_id = c.id ORDER BY m.created_at DESC LIMIT 1) as last_message,
          (SELECT media_type FROM messages m WHERE m.conversation_id = c.id ORDER BY m.created_at DESC LIMIT 1) as last_media_type,
          (SELECT created_at FROM messages m WHERE m.conversation_id = c.id ORDER BY m.created_at DESC LIMIT 1) as last_message_at,
          (SELECT COUNT(*) FROM messages m WHERE m.conversation_id = c.id) as message_count
        FROM conversations c
        JOIN conversation_members cm ON cm.conversation_id = c.id
        WHERE cm.user_id = ?
        ORDER BY COALESCE(last_message_at, c.created_at) DESC
      `,
        req.user.id
      );

      const enriched = await Promise.all(
        convs.map(async (c) => {
          const members = await dbAll(
            `
            SELECT u.id, u.username, u.display_name, u.avatar_url, u.is_verified
            FROM conversation_members cm
            JOIN users u ON u.id = cm.user_id
            WHERE cm.conversation_id = ?
          `,
            c.id
          );

          const peer = c.type === 'direct' ? members.find((m) => m.id !== req.user.id) || members[0] : null;
          return {
            ...c,
            display_title: c.title || peer?.display_name || 'Cypher Chat',
            display_avatar: c.avatar_url || peer?.avatar_url || '',
            members,
          };
        })
      );

      res.json({ conversations: enriched });
    } catch (err) {
      console.error('GET /chat/conversations error:', err);
      res.status(500).json({ error: 'Error al cargar conversaciones' });
    }
  });

  router.post('/conversations/direct', requireAuth, async (req, res) => {
    try {
      const targetUserId = Number(req.body?.userId);
      if (!targetUserId || targetUserId === req.user.id) {
        return res.status(400).json({ error: 'Usuario destino inválido' });
      }

      const existing = await dbGet(
        `
        SELECT c.id FROM conversations c
        JOIN conversation_members cm1 ON cm1.conversation_id = c.id AND cm1.user_id = ?
        JOIN conversation_members cm2 ON cm2.conversation_id = c.id AND cm2.user_id = ?
        WHERE c.type = 'direct'
        LIMIT 1
      `,
        req.user.id,
        targetUserId
      );

      if (existing) {
        return res.json({ conversationId: existing.id });
      }

      const now = Date.now();
      const info = await dbRun("INSERT INTO conversations (type, title, created_at) VALUES ('direct', '', ?)", now);
      await dbRun('INSERT INTO conversation_members (conversation_id, user_id, joined_at) VALUES (?, ?, ?)', info.lastInsertRowid, req.user.id, now);
      await dbRun('INSERT INTO conversation_members (conversation_id, user_id, joined_at) VALUES (?, ?, ?)', info.lastInsertRowid, targetUserId, now);

      res.status(201).json({ conversationId: info.lastInsertRowid });
    } catch (err) {
      console.error('POST /chat/conversations/direct error:', err);
      res.status(500).json({ error: 'Error al iniciar chat directo' });
    }
  });

  router.post('/conversations/group', requireAuth, async (req, res) => {
    try {
      const { title, memberIds = [] } = req.body || {};
      if (!title?.trim()) return res.status(400).json({ error: 'Título requerido' });

      const now = Date.now();
      const info = await dbRun("INSERT INTO conversations (type, title, created_at) VALUES ('group', ?, ?)", title.trim(), now);
      const uniqueIds = new Set([req.user.id, ...memberIds.map(Number).filter(Boolean)]);
      for (const uid of uniqueIds) {
        await dbRun('INSERT OR IGNORE INTO conversation_members (conversation_id, user_id, joined_at) VALUES (?, ?, ?)', info.lastInsertRowid, uid, now);
      }

      res.status(201).json({ conversationId: info.lastInsertRowid });
    } catch (err) {
      console.error('POST /chat/conversations/group error:', err);
      res.status(500).json({ error: 'Error al crear sala grupal' });
    }
  });

  router.get('/conversations/:id/messages', requireAuth, async (req, res) => {
    try {
      const convId = Number(req.params.id);
      const isMember = await dbGet('SELECT 1 FROM conversation_members WHERE conversation_id = ? AND user_id = ?', convId, req.user.id);
      if (!isMember) return res.status(403).json({ error: 'No perteneces a esta conversación' });

      const q = (req.query.q || '').trim().toLowerCase();
      const limit = Math.min(Number(req.query.limit) || 500, 2000);

      let rows = await dbAll(
        `
        SELECT m.*, u.username, u.display_name, u.avatar_url, u.is_verified
        FROM messages m
        JOIN users u ON u.id = m.sender_id
        WHERE m.conversation_id = ?
        ORDER BY m.created_at ASC
        LIMIT ?
      `,
        convId,
        limit
      );

      if (q) {
        rows = rows.filter(
          (m) =>
            (m.content || '').toLowerCase().includes(q) ||
            (m.display_name || '').toLowerCase().includes(q)
        );
      }

      res.json({ messages: rows });
    } catch (err) {
      console.error('GET /chat/conversations/:id/messages error:', err);
      res.status(500).json({ error: 'Error al cargar mensajes' });
    }
  });

  router.post('/conversations/:id/messages', requireAuth, mediaUpload.single('file'), async (req, res) => {
    try {
      const convId = Number(req.params.id);
      const isMember = await dbGet('SELECT 1 FROM conversation_members WHERE conversation_id = ? AND user_id = ?', convId, req.user.id);
      if (!isMember) return res.status(403).json({ error: 'No perteneces a esta conversación' });

      const {
        content = '',
        media_url = '',
        media_type = 'none',
        font_family = 'Space Grotesk',
        font_color = '#f4f4f5',
      } = req.body || {};

      const finalMediaUrl = req.file ? await storeUploadedFile(req.file, 'media') : media_url.trim();
      const finalMediaType = req.file
        ? inferMediaType(req.file.mimetype, req.file.originalname)
        : finalMediaUrl
          ? media_type || 'audio'
          : 'none';

      if (!content.trim() && !finalMediaUrl) {
        return res.status(400).json({ error: 'Mensaje vacío' });
      }

      const now = Date.now();
      const info = await dbRun(
        `
        INSERT INTO messages (conversation_id, sender_id, content, media_url, media_type, font_family, font_color, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `,
        convId,
        req.user.id,
        content.trim(),
        finalMediaUrl,
        finalMediaType === 'gif' ? 'image' : finalMediaType,
        font_family,
        font_color,
        now
      );

      const msg = await dbGet(
        `
        SELECT m.*, u.username, u.display_name, u.avatar_url, u.is_verified
        FROM messages m JOIN users u ON u.id = m.sender_id WHERE m.id = ?
      `,
        info.lastInsertRowid
      );

      const members = await dbAll('SELECT user_id FROM conversation_members WHERE conversation_id = ?', convId);
      const memberIds = members.map((m) => m.user_id);

      broadcastToUsers(memberIds, {
        type: 'chat_message',
        conversationId: convId,
        message: msg,
      });

      // Store notification for direct messages
      const conv = await dbGet('SELECT type FROM conversations WHERE id = ?', convId);
      if (conv?.type === 'direct') {
        for (const uid of memberIds) {
          if (uid !== req.user.id) {
            await dbRun(
              `
              INSERT INTO notifications (user_id, actor_id, type, title, body, link_tab, target_id, created_at)
              VALUES (?, ?, 'message', ?, ?, 'chat', ?, ?)
            `,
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
    } catch (err) {
      console.error('POST /chat/conversations/:id/messages error:', err);
      res.status(500).json({ error: 'Error al enviar mensaje' });
    }
  });

  router.put('/conversations/:id/messages/:messageId', requireAuth, async (req, res) => {
    try {
      const convId = Number(req.params.id);
      const messageId = Number(req.params.messageId);
      const content = String(req.body?.content || '').trim();

      const existing = await dbGet(
        'SELECT * FROM messages WHERE id = ? AND conversation_id = ? AND sender_id = ?',
        messageId,
        convId,
        req.user.id
      );
      if (!existing) {
        return res.status(404).json({ error: 'Mensaje no encontrado o no te pertenece' });
      }
      if (!content && (!existing.media_url || existing.media_type === 'none')) {
        return res.status(400).json({ error: 'El mensaje no puede quedar vacío' });
      }

      await dbRun(
        'UPDATE messages SET content = ?, edited_at = ? WHERE id = ? AND sender_id = ?',
        content,
        Date.now(),
        messageId,
        req.user.id
      );

      const updated = await dbGet(
        `
        SELECT m.*, u.username, u.display_name, u.avatar_url, u.is_verified
        FROM messages m JOIN users u ON u.id = m.sender_id WHERE m.id = ?
      `,
        messageId
      );

      const members = await dbAll('SELECT user_id FROM conversation_members WHERE conversation_id = ?', convId);
      broadcastToUsers(
        members.map((m) => m.user_id),
        {
          type: 'chat_message_updated',
          conversationId: convId,
          message: updated,
        }
      );

      res.json({ message: updated });
    } catch (err) {
      console.error('PUT /chat/conversations/:id/messages/:messageId error:', err);
      res.status(500).json({ error: 'Error al editar mensaje' });
    }
  });

  router.delete('/conversations/:id/messages/:messageId', requireAuth, async (req, res) => {
    try {
      const convId = Number(req.params.id);
      const messageId = Number(req.params.messageId);

      const existing = await dbGet(
        'SELECT id FROM messages WHERE id = ? AND conversation_id = ? AND sender_id = ?',
        messageId,
        convId,
        req.user.id
      );
      if (!existing) {
        return res.status(404).json({ error: 'Mensaje no encontrado o no te pertenece' });
      }

      await dbRun('DELETE FROM messages WHERE id = ? AND sender_id = ?', messageId, req.user.id);

      const members = await dbAll('SELECT user_id FROM conversation_members WHERE conversation_id = ?', convId);
      broadcastToUsers(
        members.map((m) => m.user_id),
        {
          type: 'chat_message_deleted',
          conversationId: convId,
          messageId,
        }
      );

      res.json({ ok: true, messageId });
    } catch (err) {
      console.error('DELETE /chat/conversations/:id/messages/:messageId error:', err);
      res.status(500).json({ error: 'Error al eliminar mensaje' });
    }
  });

  router.get('/conversations/:id/export', requireAuth, async (req, res) => {
    try {
      const convId = Number(req.params.id);
      const isMember = await dbGet('SELECT 1 FROM conversation_members WHERE conversation_id = ? AND user_id = ?', convId, req.user.id);
      if (!isMember) return res.status(403).json({ error: 'No autorizado' });

      const conv = await dbGet('SELECT * FROM conversations WHERE id = ?', convId);
      const messages = await dbAll(
        `
        SELECT m.id, m.content, m.media_url, m.media_type, m.font_family, m.created_at, u.username, u.display_name
        FROM messages m JOIN users u ON u.id = m.sender_id
        WHERE m.conversation_id = ?
        ORDER BY m.created_at ASC
      `,
        convId
      );

      res.setHeader('Content-Disposition', `attachment; filename="rappers-chat-${convId}-history.json"`);
      res.json({
        exportedAt: new Date().toISOString(),
        conversation: conv,
        totalMessages: messages.length,
        messages,
      });
    } catch (err) {
      console.error('GET /chat/conversations/:id/export error:', err);
      res.status(500).json({ error: 'Error al exportar historial' });
    }
  });

  // Custom External Fonts (URL or downloaded .ttf/.otf/.woff2 file)
  router.get('/fonts', requireAuth, async (req, res) => {
    try {
      const fonts = await dbAll('SELECT * FROM custom_fonts WHERE user_id = ? ORDER BY created_at DESC', req.user.id);
      res.json({ fonts });
    } catch (err) {
      console.error('GET /chat/fonts error:', err);
      res.status(500).json({ error: 'Error al cargar fuentes' });
    }
  });

  router.post('/fonts/url', requireAuth, async (req, res) => {
    try {
      const { name, source_url, font_family } = req.body || {};
      if (!name?.trim() || !source_url?.trim()) {
        return res.status(400).json({ error: 'Nombre y URL de fuente requeridos' });
      }
      const family = (font_family || name).trim();
      const info = await dbRun(
        `
        INSERT INTO custom_fonts (user_id, name, source_type, source_url, font_family, created_at)
        VALUES (?, ?, 'url', ?, ?, ?)
      `,
        req.user.id,
        name.trim(),
        source_url.trim(),
        family,
        Date.now()
      );

      const font = await dbGet('SELECT * FROM custom_fonts WHERE id = ?', info.lastInsertRowid);
      res.status(201).json({ font });
    } catch (err) {
      console.error('POST /chat/fonts/url error:', err);
      res.status(500).json({ error: 'Error al agregar fuente' });
    }
  });

  router.post('/fonts/upload', requireAuth, fontUpload.single('file'), async (req, res) => {
    try {
      if (!req.file) return res.status(400).json({ error: 'Sube un archivo .ttf, .otf, .woff o .woff2' });
      const rawName = (req.body?.name || req.file.originalname.replace(/\.[^.]+$/, '')).trim();
      const fontFamily = `Custom_${rawName.replace(/[^a-zA-Z0-9]/g, '_')}_${Date.now()}`;
      const sourceUrl = await storeUploadedFile(req.file, 'fonts');

      const info = await dbRun(
        `
        INSERT INTO custom_fonts (user_id, name, source_type, source_url, font_family, created_at)
        VALUES (?, ?, 'file', ?, ?, ?)
      `,
        req.user.id,
        rawName,
        sourceUrl,
        fontFamily,
        Date.now()
      );

      const font = await dbGet('SELECT * FROM custom_fonts WHERE id = ?', info.lastInsertRowid);
      res.status(201).json({ font });
    } catch (err) {
      console.error('POST /chat/fonts/upload error:', err);
      res.status(500).json({ error: 'Error al subir fuente' });
    }
  });

  router.delete('/fonts/:id', requireAuth, async (req, res) => {
    try {
      await dbRun('DELETE FROM custom_fonts WHERE id = ? AND user_id = ?', Number(req.params.id), req.user.id);
      res.json({ ok: true });
    } catch (err) {
      console.error('DELETE /chat/fonts/:id error:', err);
      res.status(500).json({ error: 'Error al eliminar fuente' });
    }
  });

  return router;
}
