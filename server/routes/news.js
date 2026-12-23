import crypto from 'node:crypto';
import { Router } from 'express';
import { db } from '../db.js';
import { requireAuth } from '../auth.js';
import { getNewsSyncReport, HIPHOP_NEWS_SOURCES, syncHipHopNews } from '../newsFetcher.js';

async function translateTextServer(text, targetLang = 'es') {
  const clean = (text || '').trim();
  if (!clean) return '';

  const lang = ['es', 'en', 'pt', 'fr'].includes(targetLang) ? targetLang : 'es';
  const cacheKey = crypto.createHash('sha256').update(`${lang}:${clean}`).digest('hex');

  const cached = db.prepare('SELECT translated_text FROM text_translations WHERE cache_key = ?').get(cacheKey);
  if (cached) return cached.translated_text;

  let translated = '';

  // Primary: Google Translate free GTX endpoint (server-side, no CORS)
  try {
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${encodeURIComponent(lang)}&dt=t&q=${encodeURIComponent(clean)}`;
    const resp = await fetch(url, { signal: AbortSignal.timeout(6000) });
    if (resp.ok) {
      const data = await resp.json();
      if (Array.isArray(data?.[0])) {
        translated = data[0].map((seg) => seg[0] || '').join('');
      }
    }
  } catch {
    // fallback below
  }

  // Fallback: MyMemory API
  if (!translated) {
    try {
      const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(clean.slice(0, 480))}&langpair=en|${encodeURIComponent(lang)}`;
      const resp = await fetch(url, { signal: AbortSignal.timeout(6000) });
      if (resp.ok) {
        const data = await resp.json();
        if (data?.responseData?.translatedText) {
          translated = data.responseData.translatedText;
        }
      }
    } catch {
      // ignore
    }
  }

  if (!translated) {
    throw new Error('No se pudo conectar con el servicio de traducción en este momento');
  }

  db.prepare(
    'INSERT OR REPLACE INTO text_translations (cache_key, target_lang, translated_text, created_at) VALUES (?, ?, ?, ?)'
  ).run(cacheKey, lang, translated, Date.now());

  return translated;
}

export function createNewsRouter(broadcastFn) {
  const router = Router();

  router.get('/', requireAuth, (req, res) => {
    const { region = 'all' } = req.query;
    const rows = region === 'all'
      ? db.prepare('SELECT * FROM news_articles ORDER BY published_at DESC LIMIT 60').all()
      : db.prepare('SELECT * FROM news_articles WHERE region = ? ORDER BY published_at DESC LIMIT 60').all(region);

    res.json({
      articles: rows,
      report: getNewsSyncReport(),
      sources: HIPHOP_NEWS_SOURCES,
    });
  });

  router.post('/sync', requireAuth, async (_req, res) => {
    try {
      const report = await syncHipHopNews(broadcastFn);
      const articles = db.prepare('SELECT * FROM news_articles ORDER BY published_at DESC LIMIT 60').all();
      res.json({ report, articles });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  router.post('/translate', requireAuth, async (req, res) => {
    try {
      const { title = '', summary = '', text = '', targetLang = 'es' } = req.body || {};
      if (text) {
        const translatedText = await translateTextServer(text, targetLang);
        return res.json({ translatedText, targetLang });
      }
      const [translatedTitle, translatedSummary] = await Promise.all([
        translateTextServer(title, targetLang),
        summary ? translateTextServer(summary, targetLang) : Promise.resolve(''),
      ]);
      res.json({ translatedTitle, translatedSummary, targetLang });
    } catch (err) {
      res.status(502).json({ error: err.message });
    }
  });

  return router;
}
