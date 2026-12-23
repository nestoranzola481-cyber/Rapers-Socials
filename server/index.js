import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import { WebSocketServer } from 'ws';
import { initDatabase, isTursoEnabled, UPLOADS_DIR } from './db.js';
import { getStorageMode } from './upload.js';
import { getUserByToken } from './auth.js';
import { startNewsScheduler } from './newsFetcher.js';
import authRoutes from './routes/auth.js';
import usersRoutes from './routes/users.js';
import postsRoutes from './routes/posts.js';
import socialRoutes from './routes/social.js';
import { createChatRouter } from './routes/chat.js';
import { createNewsRouter } from './routes/news.js';
import musicRoutes from './routes/music.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3001);

await initDatabase();

const app = express();
const allowedOrigins = (process.env.CORS_ORIGIN || '').split(',').map((s) => s.trim()).filter(Boolean);
app.use(cors(allowedOrigins.length ? { origin: allowedOrigins, credentials: true } : undefined));
app.use(express.json({ limit: '15mb' }));
app.use('/uploads', express.static(UPLOADS_DIR));

const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });

// Map userId -> Set<WebSocket>
const clientsByUser = new Map();

wss.on('connection', async (ws, req) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const token = url.searchParams.get('token');
    const user = await getUserByToken(token);

    if (!user) {
      ws.close(4001, 'Unauthorized');
      return;
    }

    ws.userId = user.id;
    if (!clientsByUser.has(user.id)) clientsByUser.set(user.id, new Set());
    clientsByUser.get(user.id).add(ws);

    ws.send(JSON.stringify({ type: 'connected', userId: user.id }));

    ws.on('close', () => {
      const set = clientsByUser.get(user.id);
      if (set) {
        set.delete(ws);
        if (set.size === 0) clientsByUser.delete(user.id);
      }
    });
  } catch {
    ws.close(1011, 'Server error');
  }
});

function broadcastAll(payload) {
  const serialized = JSON.stringify(payload);
  for (const set of clientsByUser.values()) {
    for (const client of set) {
      if (client.readyState === 1) {
        client.send(serialized);
      }
    }
  }
}

function broadcastToUsers(userIds, payload) {
  const serialized = JSON.stringify(payload);
  for (const uid of userIds) {
    const set = clientsByUser.get(uid);
    if (!set) continue;
    for (const client of set) {
      if (client.readyState === 1) {
        client.send(serialized);
      }
    }
  }
}

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    app: 'Rappers Socials',
    database: isTursoEnabled ? 'turso-cloud' : 'sqlite-local',
    storage: getStorageMode(),
    timestamp: Date.now(),
  });
});

app.use('/api/auth', authRoutes);
app.use('/api/users', usersRoutes);
app.use('/api/posts', postsRoutes);
app.use('/api/social', socialRoutes);
app.use('/api/chat', createChatRouter(broadcastToUsers));
app.use('/api/news', createNewsRouter(broadcastAll));
app.use('/api/music', musicRoutes);

// Serve built Vite frontend in production if dist exists
const distDir = path.resolve(__dirname, '..', 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/uploads')) return next();
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

startNewsScheduler(broadcastAll);

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`❌ El puerto ${PORT} ya está en uso. Detén la instancia anterior o usa PORT=<otro>.`);
    process.exit(1);
  }
  console.error('❌ Error del servidor:', err);
  process.exit(1);
});

server.listen(PORT, '0.0.0.0', () => {
  const mode = isTursoEnabled ? 'Turso Cloud (libSQL)' : 'SQLite Local';
  console.log(`🎤 Rappers Socials API + WebSocket running on http://localhost:${PORT} [DB: ${mode} | Storage: ${getStorageMode()}]`);
});
