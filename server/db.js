import { DatabaseSync } from 'node:sqlite';
import { createClient } from '@libsql/client/web';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ensureDemoBeats } from './beatGenerator.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
export const UPLOADS_DIR = process.env.UPLOADS_DIR || path.join(__dirname, 'uploads');

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOADS_DIR, { recursive: true });
fs.mkdirSync(path.join(UPLOADS_DIR, 'media'), { recursive: true });
fs.mkdirSync(path.join(UPLOADS_DIR, 'fonts'), { recursive: true });
ensureDemoBeats(UPLOADS_DIR);

const tursoUrl = (process.env.TURSO_DATABASE_URL || '').trim();
const tursoToken = (process.env.TURSO_AUTH_TOKEN || '').trim();

export const isTursoEnabled = !!(tursoUrl && tursoToken);

let tursoClient = null;
let localDb = null;

if (isTursoEnabled) {
  tursoClient = createClient({
    url: tursoUrl,
    authToken: tursoToken,
  });
} else {
  localDb = new DatabaseSync(path.join(DATA_DIR, 'rappers_socials.db'));
  localDb.exec('PRAGMA journal_mode = WAL;');
  localDb.exec('PRAGMA foreign_keys = ON;');
}

function normalizeParams(params) {
  return params.map((p) => {
    if (p === undefined) return null;
    if (typeof p === 'boolean') return p ? 1 : 0;
    return p;
  });
}

function normalizeRow(row) {
  if (!row) return undefined;
  return { ...row };
}

export async function dbGet(sql, ...params) {
  const args = normalizeParams(params);
  if (isTursoEnabled) {
    const res = await tursoClient.execute({ sql, args });
    return normalizeRow(res.rows[0]);
  }
  return normalizeRow(localDb.prepare(sql).get(...args));
}

export async function dbAll(sql, ...params) {
  const args = normalizeParams(params);
  if (isTursoEnabled) {
    const res = await tursoClient.execute({ sql, args });
    return res.rows.map((r) => ({ ...r }));
  }
  return localDb.prepare(sql).all(...args).map((r) => ({ ...r }));
}

export async function dbRun(sql, ...params) {
  const args = normalizeParams(params);
  if (isTursoEnabled) {
    const res = await tursoClient.execute({ sql, args });
    return {
      lastInsertRowid: res.lastInsertRowid !== undefined ? Number(res.lastInsertRowid) : 0,
      changes: Number(res.rowsAffected || 0),
    };
  }
  const info = localDb.prepare(sql).run(...args);
  return {
    lastInsertRowid: Number(info.lastInsertRowid || 0),
    changes: Number(info.changes || 0),
  };
}

export async function dbExec(sql) {
  if (isTursoEnabled) {
    await tursoClient.executeMultiple(sql);
    return;
  }
  localDb.exec(sql);
}

function hashPwd(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export async function initDatabase() {
  if (isTursoEnabled) {
    await dbExec('PRAGMA foreign_keys = ON;');
  }

  await dbExec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      email TEXT UNIQUE,
      phone TEXT UNIQUE,
      password_hash TEXT,
      oauth_provider TEXT,
      oauth_id TEXT,
      display_name TEXT NOT NULL,
      mc_alias TEXT DEFAULT '',
      bio TEXT DEFAULT '',
      location TEXT DEFAULT '',
      avatar_url TEXT DEFAULT '',
      cover_url TEXT DEFAULT '',
      cover_type TEXT DEFAULT 'image',
      wall_theme_json TEXT DEFAULT '',
      about_details_json TEXT DEFAULT '',
      is_active INTEGER DEFAULT 1,
      is_verified INTEGER DEFAULT 0,
      is_bot INTEGER DEFAULT 0,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at INTEGER NOT NULL,
      expires_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS user_tracks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      artist TEXT NOT NULL,
      audio_url TEXT NOT NULL,
      cover_url TEXT DEFAULT '',
      bpm INTEGER DEFAULT 90,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS gallery_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      media_url TEXT NOT NULL,
      media_type TEXT NOT NULL DEFAULT 'image',
      caption TEXT DEFAULT '',
      visibility TEXT DEFAULT 'public',
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS stories_reels (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      kind TEXT NOT NULL DEFAULT 'reel',
      media_url TEXT NOT NULL,
      media_type TEXT NOT NULL DEFAULT 'image',
      caption TEXT DEFAULT '',
      audio_title TEXT DEFAULT '',
      visibility TEXT DEFAULT 'public',
      likes_count INTEGER DEFAULT 0,
      views_count INTEGER DEFAULT 0,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS groups (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      topic TEXT DEFAULT 'Freestyle & Cypher',
      description TEXT DEFAULT '',
      avatar_url TEXT DEFAULT '',
      cover_url TEXT DEFAULT '',
      is_private INTEGER DEFAULT 0,
      members_count INTEGER DEFAULT 1,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS pages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      slug TEXT UNIQUE NOT NULL,
      category TEXT DEFAULT 'Sello / Colectivo',
      description TEXT DEFAULT '',
      avatar_url TEXT DEFAULT '',
      cover_url TEXT DEFAULT '',
      followers_count INTEGER DEFAULT 1,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS posts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      wall_user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
      group_id INTEGER REFERENCES groups(id) ON DELETE CASCADE,
      page_id INTEGER REFERENCES pages(id) ON DELETE CASCADE,
      content TEXT DEFAULT '',
      media_url TEXT DEFAULT '',
      media_type TEXT DEFAULT 'none',
      link_url TEXT DEFAULT '',
      link_title TEXT DEFAULT '',
      link_domain TEXT DEFAULT '',
      is_news INTEGER DEFAULT 0,
      news_region TEXT DEFAULT '',
      news_source TEXT DEFAULT '',
      visibility TEXT DEFAULT 'public',
      likes_count INTEGER DEFAULT 0,
      reposts_count INTEGER DEFAULT 0,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS post_likes (
      post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      reaction TEXT DEFAULT 'fire',
      created_at INTEGER NOT NULL,
      PRIMARY KEY (post_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS post_comments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      content TEXT NOT NULL,
      edited_at INTEGER DEFAULT NULL,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS story_reel_comments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      story_reel_id INTEGER NOT NULL REFERENCES stories_reels(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      content TEXT NOT NULL,
      edited_at INTEGER DEFAULT NULL,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS follows (
      follower_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      following_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at INTEGER NOT NULL,
      PRIMARY KEY (follower_id, following_id)
    );

    CREATE TABLE IF NOT EXISTS page_follows (
      page_id INTEGER NOT NULL REFERENCES pages(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at INTEGER NOT NULL,
      PRIMARY KEY (page_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS group_members (
      group_id INTEGER NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      role TEXT DEFAULT 'member',
      created_at INTEGER NOT NULL,
      PRIMARY KEY (group_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS conversations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      type TEXT NOT NULL DEFAULT 'direct',
      title TEXT DEFAULT '',
      avatar_url TEXT DEFAULT '',
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS conversation_members (
      conversation_id INTEGER NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      joined_at INTEGER NOT NULL,
      PRIMARY KEY (conversation_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      conversation_id INTEGER NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
      sender_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      content TEXT DEFAULT '',
      media_url TEXT DEFAULT '',
      media_type TEXT DEFAULT 'none',
      font_family TEXT DEFAULT 'Space Grotesk',
      font_color TEXT DEFAULT '#f4f4f5',
      edited_at INTEGER DEFAULT NULL,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS custom_fonts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      source_type TEXT NOT NULL DEFAULT 'url',
      source_url TEXT NOT NULL,
      font_family TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      actor_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      type TEXT NOT NULL,
      title TEXT NOT NULL,
      body TEXT DEFAULT '',
      link_tab TEXT DEFAULT 'feed',
      target_id INTEGER,
      is_read INTEGER DEFAULT 0,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS news_articles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      summary TEXT DEFAULT '',
      url TEXT UNIQUE NOT NULL,
      image_url TEXT DEFAULT '',
      source_name TEXT NOT NULL,
      region TEXT NOT NULL,
      published_at INTEGER NOT NULL,
      fetched_at INTEGER NOT NULL,
      post_id INTEGER REFERENCES posts(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS text_translations (
      cache_key TEXT PRIMARY KEY,
      target_lang TEXT NOT NULL,
      translated_text TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS password_resets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      email TEXT NOT NULL,
      code TEXT NOT NULL,
      expires_at INTEGER NOT NULL,
      used INTEGER DEFAULT 0,
      created_at INTEGER NOT NULL
    );
  `);

  // Safe schema migrations for existing Turso / SQLite databases
  for (const stmt of [
    "ALTER TABLE posts ADD COLUMN visibility TEXT DEFAULT 'public'",
    "ALTER TABLE stories_reels ADD COLUMN visibility TEXT DEFAULT 'public'",
    "ALTER TABLE gallery_items ADD COLUMN visibility TEXT DEFAULT 'public'",
    "ALTER TABLE messages ADD COLUMN edited_at INTEGER DEFAULT NULL",
    "ALTER TABLE post_comments ADD COLUMN edited_at INTEGER DEFAULT NULL",
    "ALTER TABLE users ADD COLUMN is_active INTEGER DEFAULT 1",
    "ALTER TABLE users ADD COLUMN about_details_json TEXT DEFAULT ''",
  ]) {
    try {
      await dbExec(stmt);
    } catch {
      // column already exists
    }
  }

  await seedInitialData();
}

function makeAvatarSvg(initials, bg1, bg2) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 240 240"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${bg1}"/><stop offset="100%" stop-color="${bg2}"/></linearGradient></defs><rect width="240" height="240" rx="32" fill="url(#g)"/><text x="50%" y="54%" dominant-baseline="middle" text-anchor="middle" fill="#ffffff" font-family="Arial Black, sans-serif" font-size="88" font-weight="900">${initials}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

function makeCoverSvg(title, sub, c1, c2) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="420" viewBox="0 0 1200 420"><defs><linearGradient id="cg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${c1}"/><stop offset="60%" stop-color="#111116"/><stop offset="100%" stop-color="${c2}"/></linearGradient></defs><rect width="1200" height="420" fill="url(#cg)"/><circle cx="960" cy="210" r="170" fill="none" stroke="rgba(255,255,255,0.08)" stroke-width="26"/><circle cx="960" cy="210" r="95" fill="none" stroke="rgba(245,158,11,0.18)" stroke-width="10"/><text x="72" y="210" fill="#ffffff" font-family="Impact, Arial Black, sans-serif" font-size="72" letter-spacing="4">${title}</text><text x="74" y="264" fill="#fbbf24" font-family="monospace" font-size="24" letter-spacing="3">${sub}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

async function seedInitialData() {
  const countRow = await dbGet('SELECT COUNT(*) as c FROM users');
  if (Number(countRow?.c || 0) > 0) return;

  const now = Date.now();
  const demoPass = hashPwd('rap1234');

  const insertUserSql = `
    INSERT INTO users (username, email, phone, password_hash, display_name, mc_alias, bio, location, avatar_url, cover_url, cover_type, wall_theme_json, is_verified, is_bot, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `;

  const botTheme = JSON.stringify({
    id: 'graffiti-neon',
    name: 'Graffiti Neon',
    accent: '#22D3EE',
    secondary: '#F59E0B',
    bgGradient: 'linear-gradient(135deg, #09090b 0%, #0d1f26 55%, #09090b 100%)',
    cardBg: 'rgba(18, 22, 28, 0.9)',
    pattern: 'grid',
    textAccent: '#22D3EE',
  });

  const goldTheme = JSON.stringify({
    id: 'gold-chain',
    name: 'Gold Chain',
    accent: '#F59E0B',
    secondary: '#EF4444',
    bgGradient: 'linear-gradient(135deg, #111115 0%, #241907 50%, #09090b 100%)',
    cardBg: 'rgba(24, 24, 27, 0.88)',
    pattern: 'vinyl',
    textAccent: '#FBBF24',
  });

  const purpleTheme = JSON.stringify({
    id: 'west-coast-purple',
    name: 'West Coast Purple',
    accent: '#A855F7',
    secondary: '#F59E0B',
    bgGradient: 'linear-gradient(135deg, #10091c 0%, #251042 50%, #09090b 100%)',
    cardBg: 'rgba(24, 16, 36, 0.88)',
    pattern: 'speaker',
    textAccent: '#C084FC',
  });

  // 1: Rappers Wire Bot (always present for auto-news)
  const botId = (
    await dbRun(
      insertUserSql,
      'RappersWire',
      'wire@rapperssocials.com',
      null,
      demoPass,
      'Rappers Wire',
      'Global Hip-Hop Press',
      'Bot oficial de Rappers Socials. Publicando automáticamente noticias reales de Hip-Hop gringo, latino y mundial desde fuentes confiables.',
      'Worldwide / Cypher HQ',
      makeAvatarSvg('RW', '#F59E0B', '#EF4444'),
      makeCoverSvg('RAPPERS WIRE', 'US • LATINO • WORLDWIDE HIP-HOP NEWS', '#92400e', '#7f1d1d'),
      'image',
      botTheme,
      1,
      1,
      now - 86400000 * 5
    )
  ).lastInsertRowid;

  // In production/clean mode (SEED_DEMO=false), only create the Global Cypher Room without fictional demo friends
  if (process.env.SEED_DEMO === 'false') {
    await dbRun(
      'INSERT INTO conversations (type, title, avatar_url, created_at) VALUES (?, ?, ?, ?)',
      'global_cypher',
      'Global Cypher Room 🎤',
      makeAvatarSvg('GC', '#F59E0B', '#EF4444'),
      now
    );
    return;
  }

  // 2: Demo User - Kriss Barras
  const mc1Id = (
    await dbRun(
      insertUserSql,
      'kriss_barras',
      'kriss@rapperssocials.com',
      '+573001112233',
      demoPass,
      'Kriss Barras',
      'El Arquitecto del Boom Bap',
      'MC & Beatmaker. Soltando barras crudas 90 BPM desde Medellín pa toda Latinoamérica. Freestyle 24/7 🎤🔥',
      'Medellín, CO / CDMX',
      makeAvatarSvg('KB', '#EF4444', '#F59E0B'),
      makeCoverSvg('KRISS BARRAS', 'BOOM BAP • 90 BPM • LATAM CYPHER', '#7f1d1d', '#92400e'),
      'image',
      goldTheme,
      1,
      0,
      now - 86400000 * 4
    )
  ).lastInsertRowid;

  // 3: DJ Boombox NY
  const mc2Id = (
    await dbRun(
      insertUserSql,
      'dj_boombox_ny',
      'boombox@rapperssocials.com',
      '+12125550199',
      demoPass,
      'DJ Boombox NY',
      'Crate Digger 93',
      'Spinning dusty vinyl, MPC beats & Golden Era classics from Brooklyn. Send stems for collabs.',
      'Brooklyn, NYC',
      makeAvatarSvg('DB', '#6366F1', '#A855F7'),
      makeCoverSvg('BROOKLYN CRATES', 'MPC 3000 • VINYL ONLY • EAST COAST', '#312e81', '#581c87'),
      'image',
      purpleTheme,
      1,
      0,
      now - 86400000 * 3
    )
  ).lastInsertRowid;

  // 4: La Reina Flow
  const mc3Id = (
    await dbRun(
      insertUserSql,
      'la_reina_flow',
      'reina@rapperssocials.com',
      '+5491155559900',
      demoPass,
      'La Reina Flow',
      'Queen of the Cypher',
      'Freestyler, escritora y host de batallas de plaza. Rap conciencia y trap pesado. 👑🎙️',
      'Buenos Aires / Madrid',
      makeAvatarSvg('RF', '#EC4899', '#8B5CF6'),
      makeCoverSvg('LA REINA FLOW', 'BATALLAS DE PLAZA • RAP FEMENINO', '#831843', '#4c1d95'),
      'image',
      purpleTheme,
      1,
      0,
      now - 86400000 * 2
    )
  ).lastInsertRowid;

  // Tracks for profile Boombox player
  const insertTrackSql = `
    INSERT INTO user_tracks (user_id, title, artist, audio_url, cover_url, bpm, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `;
  await dbRun(insertTrackSql, mc1Id, 'Asfalto & Concreto (Instrumental)', 'Kriss Barras', '/uploads/demo/boom-bap-90.wav', makeAvatarSvg('90', '#F59E0B', '#18181b'), 90, now);
  await dbRun(insertTrackSql, mc1Id, 'Sunset Blvd G-Funk', 'DJ Boombox NY', '/uploads/demo/west-coast-96.wav', makeAvatarSvg('96', '#A855F7', '#18181b'), 96, now);
  await dbRun(insertTrackSql, mc1Id, 'Fuego en el Bloque (808 Type Beat)', 'Kriss Barras', '/uploads/demo/latin-trap-130.wav', makeAvatarSvg('808', '#EF4444', '#18181b'), 130, now);
  await dbRun(insertTrackSql, mc2Id, 'Brooklyn Vinyl 93', 'DJ Boombox NY', '/uploads/demo/boom-bap-90.wav', makeAvatarSvg('NY', '#6366F1', '#18181b'), 90, now);
  await dbRun(insertTrackSql, mc3Id, 'Plaza Queen Freestyle Beat', 'La Reina Flow', '/uploads/demo/latin-trap-130.wav', makeAvatarSvg('RF', '#EC4899', '#18181b'), 130, now);

  // Gallery items
  const insertGallerySql = `
    INSERT INTO gallery_items (user_id, media_url, media_type, caption, created_at)
    VALUES (?, ?, ?, ?, ?)
  `;
  await dbRun(insertGallerySql, mc1Id, makeCoverSvg('STUDIO SESSION', 'RECORDING NEW EP', '#78350f', '#18181b'), 'image', 'Grabando nuevas barras en el estudio casero 🎙️', now - 5000000);
  await dbRun(insertGallerySql, mc1Id, makeCoverSvg('GRAFFITI WALL', 'MEDELLIN STREET ART', '#7f1d1d', '#0f172a'), 'image', 'Mural de la crew en el centro', now - 4000000);
  await dbRun(insertGallerySql, mc2Id, makeCoverSvg('CRATE DIGGING', '1200+ RECORDS', '#312e81', '#18181b'), 'image', 'Weekend vinyl haul in Williamsburg', now - 3000000);

  // Stories & Reels
  const insertStorySql = `
    INSERT INTO stories_reels (user_id, kind, media_url, media_type, caption, audio_title, likes_count, views_count, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `;
  await dbRun(insertStorySql, mc1Id, 'story', makeCoverSvg('FREESTYLE 16 BARS', 'LIVE FROM THE BOOTH', '#b45309', '#7f1d1d'), 'image', 'Calentando garganta antes del cypher 🔥', 'Asfalto & Concreto - 90 BPM', 34, 210, now - 3600000 * 3);
  await dbRun(insertStorySql, mc2Id, 'story', makeCoverSvg('CHOPPING SAMPLES', 'MPC LIVE SESSION', '#4338ca', '#1e1b4b'), 'image', 'Flipping a 70s soul sample 🎹', 'Brooklyn Vinyl 93', 51, 340, now - 3600000 * 2);
  await dbRun(insertStorySql, mc3Id, 'reel', makeCoverSvg('CYPHER DE PLAZA', 'BUENOS AIRES 2026', '#be185d', '#4c1d95'), 'image', 'Minuto libre en la plaza — ¿qué barra te gustó más? 👑', 'Plaza Queen Beat - 130 BPM', 128, 1450, now - 3600000);

  // Follows
  const insertFollowSql = 'INSERT OR IGNORE INTO follows (follower_id, following_id, created_at) VALUES (?, ?, ?)';
  await dbRun(insertFollowSql, mc1Id, mc2Id, now);
  await dbRun(insertFollowSql, mc1Id, mc3Id, now);
  await dbRun(insertFollowSql, mc1Id, botId, now);
  await dbRun(insertFollowSql, mc2Id, mc1Id, now);
  await dbRun(insertFollowSql, mc3Id, mc1Id, now);

  // Pages
  const insertPageSql = `
    INSERT INTO pages (owner_id, name, slug, category, description, avatar_url, cover_url, followers_count, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `;
  const page1Id = (
    await dbRun(
      insertPageSql,
      mc1Id,
      'Boom Bap Latino Records',
      'boom-bap-latino-records',
      'Sello Independiente',
      'Sello dedicado a preservar el boom bap clásico, instrumentales con samples y lírica callejera en español.',
      makeAvatarSvg('BB', '#F59E0B', '#B91C1C'),
      makeCoverSvg('BOOM BAP LATINO', 'INDEPENDENT LABEL & BEATS', '#78350f', '#450a0a'),
      420,
      now - 86400000
    )
  ).lastInsertRowid;

  const page2Id = (
    await dbRun(
      insertPageSql,
      mc2Id,
      'MPC Producers Guild',
      'mpc-producers-guild',
      'Productores & Beatmakers',
      'Comunidad global de beatmakers compartiendo drum kits, técnicas de sampling y retos semanales.',
      makeAvatarSvg('MP', '#4F46E5', '#7C3AED'),
      makeCoverSvg('MPC PRODUCERS', 'CHOP • FLIP • BOUNCE', '#312e81', '#581c87'),
      890,
      now - 86400000
    )
  ).lastInsertRowid;

  await dbRun('INSERT INTO page_follows (page_id, user_id, created_at) VALUES (?, ?, ?)', page1Id, mc1Id, now);
  await dbRun('INSERT INTO page_follows (page_id, user_id, created_at) VALUES (?, ?, ?)', page2Id, mc1Id, now);
  await dbRun('INSERT INTO page_follows (page_id, user_id, created_at) VALUES (?, ?, ?)', page2Id, mc2Id, now);

  // Groups
  const insertGroupSql = `
    INSERT INTO groups (owner_id, name, topic, description, avatar_url, cover_url, members_count, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `;
  const grp1Id = (
    await dbRun(
      insertGroupSql,
      mc1Id,
      'Cypher & Freestyle Hispano',
      'Batallas y Rimas',
      'Sube tus audios de freestyle, comparte métricas, doble tempo y participa en torneos de barras cada viernes.',
      makeAvatarSvg('CF', '#DC2626', '#F59E0B'),
      makeCoverSvg('CYPHER HISPANO', 'FREESTYLE • BATALLAS • MÉTRICAS', '#991b1b', '#78350f'),
      315,
      now - 86400000
    )
  ).lastInsertRowid;

  const grp2Id = (
    await dbRun(
      insertGroupSql,
      mc3Id,
      'Cultura Hip-Hop 4 Elementos',
      'MCing, DJing, Breaking & Graffiti',
      'Espacio para graffiteros, b-boys, DJs y MCs de todo el mundo. Historia, eventos y cultura real.',
      makeAvatarSvg('4E', '#0891B2', '#6366F1'),
      makeCoverSvg('4 ELEMENTOS', 'PEACE • LOVE • UNITY • HAVING FUN', '#155e75', '#312e81'),
      540,
      now - 86400000
    )
  ).lastInsertRowid;

  await dbRun("INSERT INTO group_members (group_id, user_id, role, created_at) VALUES (?, ?, 'admin', ?)", grp1Id, mc1Id, now);
  await dbRun("INSERT INTO group_members (group_id, user_id, role, created_at) VALUES (?, ?, 'member', ?)", grp1Id, mc3Id, now);
  await dbRun("INSERT INTO group_members (group_id, user_id, role, created_at) VALUES (?, ?, 'admin', ?)", grp2Id, mc3Id, now);
  await dbRun("INSERT INTO group_members (group_id, user_id, role, created_at) VALUES (?, ?, 'member', ?)", grp2Id, mc1Id, now);
  await dbRun("INSERT INTO group_members (group_id, user_id, role, created_at) VALUES (?, ?, 'member', ?)", grp2Id, mc2Id, now);

  // Initial Posts
  const insertPostSql = `
    INSERT INTO posts (user_id, wall_user_id, group_id, page_id, content, media_url, media_type, link_url, link_title, link_domain, likes_count, reposts_count, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `;

  await dbRun(
    insertPostSql,
    mc1Id,
    mc1Id,
    null,
    null,
    '¡Bienvenidos a mi muro en Rappers Socials! 🔥 Acabo de soltar este beat Boom Bap a 90 BPM para que tiren sus mejores 16 barras encima. Dale play arriba en mi reproductor o aquí directo en el post 🎤👇',
    '/uploads/demo/boom-bap-90.wav',
    'audio',
    '',
    '',
    '',
    24,
    6,
    now - 7200000
  );

  await dbRun(
    insertPostSql,
    mc2Id,
    mc2Id,
    null,
    null,
    'Just cooked a West Coast G-Funk loop at 96 BPM. Drop a 🔥 if you want the stems for a global collab!',
    '/uploads/demo/west-coast-96.wav',
    'audio',
    'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    'West Coast Production Breakdown',
    'youtube.com',
    19,
    4,
    now - 5400000
  );

  await dbRun(
    insertPostSql,
    mc3Id,
    null,
    grp1Id,
    null,
    'Nuevo reto de la semana en Cypher & Freestyle Hispano: Graben 30 segundos sobre este beat de trap latino 130 BPM y publíquenlo en el grupo. ¡Puro respeto y nivel! 👑🎙️',
    '/uploads/demo/latin-trap-130.wav',
    'audio',
    '',
    '',
    '',
    31,
    9,
    now - 3600000
  );

  // Global Cypher & Direct Chat Conversations
  const convGlobalId = (
    await dbRun(
      'INSERT INTO conversations (type, title, avatar_url, created_at) VALUES (?, ?, ?, ?)',
      'global_cypher',
      'Global Cypher Room 🎤',
      makeAvatarSvg('GC', '#F59E0B', '#EF4444'),
      now
    )
  ).lastInsertRowid;

  const convDmId = (
    await dbRun('INSERT INTO conversations (type, title, avatar_url, created_at) VALUES (?, ?, ?, ?)', 'direct', '', '', now)
  ).lastInsertRowid;

  const insertConvMemberSql = 'INSERT INTO conversation_members (conversation_id, user_id, joined_at) VALUES (?, ?, ?)';
  for (const uid of [mc1Id, mc2Id, mc3Id]) {
    await dbRun(insertConvMemberSql, convGlobalId, uid, now);
  }
  await dbRun(insertConvMemberSql, convDmId, mc1Id, now);
  await dbRun(insertConvMemberSql, convDmId, mc2Id, now);

  const insertMsgSql = `
    INSERT INTO messages (conversation_id, sender_id, content, media_url, media_type, font_family, font_color, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `;
  await dbRun(insertMsgSql, convGlobalId, mc1Id, '¡Qué pasa familia del Hip-Hop! Bienvenidos al Cypher Global de Rappers Socials. Aquí pueden cambiar de fuente, subir sus fuentes externas (.ttf/.woff2/Google Fonts), mandar notas de voz, beats y videos 🔥🎤', '', 'none', 'Space Grotesk', '#fbbf24', now - 3000000);
  await dbRun(insertMsgSql, convGlobalId, mc2Id, 'Shoutout from Brooklyn! Dropping a beat in the chat for anybody trying to spit bars right now.', '/uploads/demo/boom-bap-90.wav', 'audio', 'JetBrains Mono', '#22d3ee', now - 2400000);
  await dbRun(insertMsgSql, convGlobalId, mc3Id, '¡Ese bombo y caja suena durísimo! Ya mismo grabo un freestyle encima 👑', '', 'none', 'Permanent Marker', '#f472b6', now - 1800000);

  await dbRun(insertMsgSql, convDmId, mc2Id, 'Yo Kriss, heard your Medellín track. Let’s do a US x Latam tape!', '', 'none', 'Oswald', '#e4e4e7', now - 1200000);
  await dbRun(insertMsgSql, convDmId, mc1Id, 'De una hermano! Te paso el beat 90 BPM por aquí y vamos armando el EP.', '', 'none', 'Space Grotesk', '#fbbf24', now - 900000);

  // Welcome Notification for demo user
  await dbRun(
    `
    INSERT INTO notifications (user_id, actor_id, type, title, body, link_tab, is_read, created_at)
    VALUES (?, ?, ?, ?, ?, ?, 0, ?)
  `,
    mc1Id,
    mc2Id,
    'follow',
    'DJ Boombox NY te envió un mensaje',
    'Te escribió en el chat privado sobre el EP US x Latam',
    'chat',
    now - 900000
  );
}
