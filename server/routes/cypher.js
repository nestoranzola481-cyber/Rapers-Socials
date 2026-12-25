import crypto from 'node:crypto';
import { Router } from 'express';
import { requireAuth } from '../auth.js';

export function createCypherRouter({ cypherRooms, serializeCypherRoom, broadcastAll, endCypherRoom }) {
  const router = Router();

  router.get('/rooms', requireAuth, (_req, res) => {
    const rooms = [...cypherRooms.values()]
      .sort((a, b) => b.startedAt - a.startedAt)
      .map(serializeCypherRoom);
    res.json({ rooms });
  });

  router.post('/rooms', requireAuth, (req, res) => {
    const title = String(req.body?.title || '').trim() || `Cypher Social de ${req.user.display_name}`;
    const topic = String(req.body?.topic || '').trim() || 'Freestyle & Entrevista en Vivo';
    const mode = req.body?.mode === 'interview' ? 'interview' : 'cypher';

    // Close any previous open live room by the same host so there are no ghost rooms
    for (const [existingId, existingRoom] of cypherRooms.entries()) {
      if (Number(existingRoom.hostId) === Number(req.user.id)) {
        endCypherRoom(existingId);
      }
    }

    const id = `cypher_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
    const room = {
      id,
      hostId: Number(req.user.id),
      hostName: req.user.display_name,
      hostUsername: req.user.username,
      hostAvatar: req.user.avatar_url,
      title,
      topic,
      mode,
      maxPeers: 8,
      startedAt: Date.now(),
      viewers: new Map(),
      micRequests: new Map(),
      guests: new Set(),
      hostCloseTimer: null,
    };

    cypherRooms.set(id, room);
    const serialized = serializeCypherRoom(room);
    broadcastAll({ type: 'cypher_room_started', room: serialized });

    res.status(201).json({ room: serialized });
  });

  router.post('/rooms/:id/end', requireAuth, (req, res) => {
    const room = cypherRooms.get(req.params.id);
    if (!room) return res.json({ ok: true });
    if (Number(room.hostId) !== Number(req.user.id)) {
      return res.status(403).json({ error: 'Solo el anfitrión puede terminar este Cypher Social' });
    }
    endCypherRoom(room.id);
    res.json({ ok: true });
  });

  return router;
}
