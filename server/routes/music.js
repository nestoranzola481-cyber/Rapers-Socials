import { Router } from 'express';
import { requireAuth } from '../auth.js';

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36';

let cachedSpotifyToken = null;
let cachedSpotifyTokenExpiry = 0;

function formatDurationMs(ms) {
  if (!ms || Number.isNaN(ms)) return '';
  const totalSec = Math.floor(ms / 1000);
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

function formatDurationSec(sec) {
  if (!sec || Number.isNaN(sec)) return '';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

export function extractYouTubeId(input) {
  if (!input) return null;
  const text = input.trim();
  const patterns = [
    /(?:youtube\.com\/watch\?.*v=|music\.youtube\.com\/watch\?.*v=)([A-Za-z0-9_-]{11})/,
    /youtu\.be\/([A-Za-z0-9_-]{11})/,
    /youtube\.com\/(?:embed|shorts|live)\/([A-Za-z0-9_-]{11})/,
  ];
  for (const re of patterns) {
    const m = text.match(re);
    if (m) return m[1];
  }
  return null;
}

export function extractSpotifyInfo(input) {
  if (!input) return null;
  const text = input.trim();
  const urlMatch = text.match(/open\.spotify\.com\/(?:intl-[a-z]{2}\/)?(track|album|playlist|episode)\/([A-Za-z0-9]{22})/i);
  if (urlMatch) {
    return { type: urlMatch[1].toLowerCase(), id: urlMatch[2] };
  }
  const uriMatch = text.match(/spotify:(track|album|playlist|episode):([A-Za-z0-9]{22})/i);
  if (uriMatch) {
    return { type: uriMatch[1].toLowerCase(), id: uriMatch[2] };
  }
  return null;
}

async function resolveYouTubeUrl(videoId) {
  const externalUrl = `https://www.youtube.com/watch?v=${videoId}`;
  let title = `YouTube Video (${videoId})`;
  let artist = 'YouTube';
  let thumbnail = `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
  try {
    const resp = await fetch(`https://www.youtube.com/oembed?url=${encodeURIComponent(externalUrl)}&format=json`, {
      signal: AbortSignal.timeout(6000),
    });
    if (resp.ok) {
      const data = await resp.json();
      title = data.title || title;
      artist = data.author_name || artist;
      thumbnail = data.thumbnail_url || thumbnail;
    }
  } catch {
    // use fallback metadata
  }
  return {
    id: `yt:${videoId}`,
    source: 'youtube',
    video_id: videoId,
    title,
    artist,
    duration: '',
    thumbnail,
    audio_url: externalUrl,
    external_url: externalUrl,
    embed_url: `https://www.youtube.com/embed/${videoId}?autoplay=1&rel=0`,
    bpm: 0,
  };
}

async function resolveSpotifyUrl(info) {
  const externalUrl = `https://open.spotify.com/${info.type}/${info.id}`;
  let title = `Spotify ${info.type} (${info.id.slice(0, 6)})`;
  let artist = 'Spotify';
  let thumbnail = '';
  try {
    const resp = await fetch(`https://open.spotify.com/oembed?url=${encodeURIComponent(externalUrl)}`, {
      signal: AbortSignal.timeout(6000),
    });
    if (resp.ok) {
      const data = await resp.json();
      title = data.title || title;
      thumbnail = data.thumbnail_url || '';
    }
  } catch {
    // use fallback metadata
  }
  return {
    id: `sp:${info.type}:${info.id}`,
    source: 'spotify',
    spotify_type: info.type,
    spotify_id: info.id,
    title,
    artist,
    duration: '',
    thumbnail,
    audio_url: externalUrl,
    external_url: externalUrl,
    embed_url: `https://open.spotify.com/embed/${info.type}/${info.id}?utm_source=generator&theme=0`,
    bpm: 0,
  };
}

async function searchYouTube(query, limit = 12) {
  const searchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`;
  const resp = await fetch(searchUrl, {
    headers: {
      'User-Agent': USER_AGENT,
      'Accept-Language': 'es-ES,es;q=0.9,en;q=0.8',
    },
    signal: AbortSignal.timeout(8000),
  });
  if (!resp.ok) {
    throw new Error(`YouTube respondió HTTP ${resp.status}`);
  }
  const html = await resp.text();
  const match = html.match(/var ytInitialData = (\{.*?\});<\/script>/s);
  if (!match) {
    return { results: [], search_url: searchUrl };
  }

  let data;
  try {
    data = JSON.parse(match[1]);
  } catch {
    return { results: [], search_url: searchUrl };
  }

  const sections =
    data?.contents?.twoColumnSearchResultsRenderer?.primaryContents?.sectionListRenderer?.contents || [];
  const results = [];
  const seen = new Set();

  for (const sec of sections) {
    const items = sec?.itemSectionRenderer?.contents || [];
    for (const item of items) {
      const vr = item.videoRenderer;
      if (!vr?.videoId || seen.has(vr.videoId)) continue;
      seen.add(vr.videoId);

      const title = vr.title?.runs?.map((r) => r.text).join('') || 'Sin título';
      const artist = vr.ownerText?.runs?.map((r) => r.text).join('') || 'YouTube';
      const duration = vr.lengthText?.simpleText || '';
      const thumbs = vr.thumbnail?.thumbnails || [];
      const thumbnail = thumbs[thumbs.length - 1]?.url || thumbs[0]?.url || `https://i.ytimg.com/vi/${vr.videoId}/hqdefault.jpg`;
      const externalUrl = `https://www.youtube.com/watch?v=${vr.videoId}`;

      results.push({
        id: `yt:${vr.videoId}`,
        source: 'youtube',
        video_id: vr.videoId,
        title,
        artist,
        duration,
        thumbnail,
        audio_url: externalUrl,
        external_url: externalUrl,
        embed_url: `https://www.youtube.com/embed/${vr.videoId}?autoplay=1&rel=0`,
        bpm: 0,
      });

      if (results.length >= limit) break;
    }
    if (results.length >= limit) break;
  }

  return { results, search_url: searchUrl };
}

async function getSpotifyAccessToken() {
  const clientId = process.env.SPOTIFY_CLIENT_ID;
  const clientSecret = process.env.SPOTIFY_CLIENT_SECRET;
  if (!clientId || !clientSecret) return null;

  if (cachedSpotifyToken && Date.now() < cachedSpotifyTokenExpiry - 30000) {
    return cachedSpotifyToken;
  }

  const creds = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
  const resp = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: {
      Authorization: `Basic ${creds}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: 'grant_type=client_credentials',
    signal: AbortSignal.timeout(7000),
  });
  if (!resp.ok) return null;

  const data = await resp.json();
  cachedSpotifyToken = data.access_token;
  cachedSpotifyTokenExpiry = Date.now() + (Number(data.expires_in) || 3600) * 1000;
  return cachedSpotifyToken;
}

async function searchSpotifyOfficial(query, token, limit = 12) {
  const searchUrl = `https://open.spotify.com/search/${encodeURIComponent(query)}`;
  const apiUrl = `https://api.spotify.com/v1/search?q=${encodeURIComponent(query)}&type=track&limit=${limit}`;
  const resp = await fetch(apiUrl, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(8000),
  });
  if (!resp.ok) {
    throw new Error(`Spotify API respondió HTTP ${resp.status}`);
  }
  const data = await resp.json();
  const tracks = data?.tracks?.items || [];
  const results = tracks.map((tr) => ({
    id: `sp:track:${tr.id}`,
    source: 'spotify',
    spotify_type: 'track',
    spotify_id: tr.id,
    title: tr.name,
    artist: (tr.artists || []).map((a) => a.name).join(', ') || 'Spotify',
    duration: formatDurationMs(tr.duration_ms),
    thumbnail: tr.album?.images?.[1]?.url || tr.album?.images?.[0]?.url || '',
    audio_url: tr.external_urls?.spotify || `https://open.spotify.com/track/${tr.id}`,
    external_url: tr.external_urls?.spotify || `https://open.spotify.com/track/${tr.id}`,
    embed_url: `https://open.spotify.com/embed/track/${tr.id}?utm_source=generator&theme=0`,
    preview_url: tr.preview_url || '',
    bpm: 0,
  }));
  return { results, search_url: searchUrl, spotify_mode: 'official_api' };
}

async function searchSpotifyPreviewBridge(query, limit = 12) {
  const searchUrl = `https://open.spotify.com/search/${encodeURIComponent(query)}`;
  const apiUrl = `https://api.deezer.com/search?q=${encodeURIComponent(query)}&limit=${limit}`;
  const resp = await fetch(apiUrl, {
    signal: AbortSignal.timeout(8000),
  });
  if (!resp.ok) {
    return { results: [], search_url: searchUrl, spotify_mode: 'link_only' };
  }
  const data = await resp.json();
  const items = Array.isArray(data?.data) ? data.data : [];
  const results = items
    .filter((it) => it?.preview && it?.title)
    .map((it) => {
      const artist = it.artist?.name || 'Artista';
      const title = it.title;
      const spotifySearchLink = `https://open.spotify.com/search/${encodeURIComponent(`${artist} ${title}`)}`;
      return {
        id: `sp-preview:${it.id}`,
        source: 'spotify_preview',
        title,
        artist,
        duration: formatDurationSec(it.duration),
        thumbnail: it.album?.cover_medium || it.album?.cover_small || '',
        audio_url: it.preview,
        external_url: spotifySearchLink,
        embed_url: null,
        is_preview: true,
        bpm: 0,
      };
    });
  return { results, search_url: searchUrl, spotify_mode: 'preview_bridge' };
}

const router = Router();

router.get('/search', requireAuth, async (req, res) => {
  const q = String(req.query.q || '').trim();
  const platform = String(req.query.platform || 'youtube').toLowerCase();

  if (!q) {
    return res.json({ results: [], platform, search_url: '' });
  }

  try {
    // Auto-resolve direct YouTube or Spotify links regardless of active tab
    const ytId = extractYouTubeId(q);
    if (ytId) {
      const resolved = await resolveYouTubeUrl(ytId);
      return res.json({
        platform: 'youtube',
        results: [resolved],
        search_url: resolved.external_url,
        resolved_direct: true,
      });
    }

    const spInfo = extractSpotifyInfo(q);
    if (spInfo) {
      const resolved = await resolveSpotifyUrl(spInfo);
      return res.json({
        platform: 'spotify',
        results: [resolved],
        search_url: resolved.external_url,
        spotify_mode: 'direct_embed',
        resolved_direct: true,
      });
    }

    if (platform === 'spotify') {
      const token = await getSpotifyAccessToken().catch(() => null);
      if (token) {
        const data = await searchSpotifyOfficial(q, token);
        return res.json({ platform: 'spotify', ...data });
      }
      const fallback = await searchSpotifyPreviewBridge(q);
      return res.json({ platform: 'spotify', ...fallback });
    }

    // Default: YouTube search
    const data = await searchYouTube(q);
    return res.json({ platform: 'youtube', ...data });
  } catch (err) {
    const fallbackUrl =
      platform === 'spotify'
        ? `https://open.spotify.com/search/${encodeURIComponent(q)}`
        : `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`;
    res.status(502).json({
      error: err.message || 'Error al buscar en el servicio externo',
      results: [],
      search_url: fallbackUrl,
      platform,
    });
  }
});

export default router;
