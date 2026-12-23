import { dbGet, dbRun } from './db.js';

export const HIPHOP_NEWS_SOURCES = [
  // US / Gringo
  { name: 'XXL Mag', region: 'us', url: 'https://www.xxlmag.com/feed/', lang: 'en' },
  { name: 'HipHopDX', region: 'us', url: 'https://www.hiphopdx.com/rss/news.xml', lang: 'en' },
  { name: 'HipHopWired', region: 'us', url: 'https://hiphopwired.com/feed/', lang: 'en' },
  { name: 'Ambrosia For Heads', region: 'us', url: 'https://ambrosiaforheads.com/feed/', lang: 'en' },
  { name: 'Rolling Stone Music', region: 'us', url: 'https://www.rollingstone.com/music/music-news/feed/', lang: 'en', filterHipHop: true },
  // Latino
  { name: 'Billboard Español', region: 'latino', url: 'https://www.billboard.com/c/espanol/feed/', lang: 'es', filterHipHop: true },
  { name: 'Remezcla', region: 'latino', url: 'https://remezcla.com/feed/', lang: 'en/es', filterHipHop: true },
  { name: 'MondoSonoro', region: 'latino', url: 'https://www.mondosonoro.com/feed/', lang: 'es', filterHipHop: true },
  // Mundial
  { name: 'The FADER', region: 'world', url: 'https://www.thefader.com/feed', lang: 'en', filterHipHop: true },
  { name: 'NME Music', region: 'world', url: 'https://www.nme.com/news/music/feed', lang: 'en', filterHipHop: true },
  { name: 'Pitchfork', region: 'world', url: 'https://pitchfork.com/feed/feed-news/rss', lang: 'en', filterHipHop: true },
];

const HIPHOP_KEYWORDS = /\b(hip[- ]?hop|rap|rapper|rapero|raperos|mc|freestyle|trap|drill|grime|boom[- ]?bap|cypher|urbano|urban|album|álbum|mixtape|beat|producer|productor|batalla|kendrick|drake|cole|eminem|nas|kanye|ye|travis|future|metro|nicki|cardi|doechii|tyler|bad bunny|residente|trueno|duki|bizarrap|canserbero|alcolirykoz|kase\.o|natos|wos|aczino|chuty|eladio|feid|mora|arcangel|arcángel|anuel|rauw|young miko|santa fe klan|alemán|nicki nicole|snoop|dre|50 cent|jay-z|lil wayne|central cee|stormzy|skepta|burna|wizkid|tems|aya nakamura|booba)\b/i;

const FALLBACK_STORIES = [
  {
    title: 'Kendrick Lamar & West Coast Producers Spark New Wave of Analog Boom-Bap & G-Funk Revival',
    summary: 'Independent studios across Los Angeles and Compton report a surge in hardware MPC and live bass production inspired by classic West Coast rap.',
    url: 'https://www.xxlmag.com/west-coast-analog-revival-archive',
    source_name: 'XXL Mag (Archivo)',
    region: 'us',
    image_url: '',
  },
  {
    title: 'La Escena del Rap Latino Rompe Récords Globales con Giras Conjuntas de Argentina, Colombia y España',
    summary: 'MCs y freestylers de habla hispana consolidan festivales dedicados exclusivamente al hip-hop, boom bap y batallas de plaza en Latinoamérica y Europa.',
    url: 'https://www.hhgroups.com/noticias/escena-rap-latino-global-archive',
    source_name: 'HHGroups (Archivo)',
    region: 'latino',
    image_url: '',
  },
  {
    title: 'UK Grime, French Drill & Afrobeats-Rap Crossovers Dominate International Festivals',
    summary: 'Collaborative EPs between London, Paris, Lagos and Tokyo MCs prove hip-hop remains the most connected underground language worldwide.',
    url: 'https://grmdaily.com/global-hip-hop-crossover-archive',
    source_name: 'GRM Daily (Archivo)',
    region: 'world',
    image_url: '',
  },
];

let lastSyncReport = {
  lastRunAt: null,
  liveFetched: 0,
  newPublished: 0,
  sourceStatuses: [],
};

function decodeEntities(str = '') {
  return str
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, num) => String.fromCharCode(Number(num)))
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractTag(block, tagName) {
  const re = new RegExp(`<${tagName}[^>]*>([\\s\\S]*?)<\\/${tagName}>`, 'i');
  const m = block.match(re);
  return m ? m[1] : '';
}

function extractImage(block, rawHtml = '') {
  const mediaMatch = block.match(/<(?:media:content|media:thumbnail|enclosure)[^>]+url=["']([^"']+)["'][^>]*>/i);
  if (mediaMatch && /\.(jpg|jpeg|png|webp|gif)|image/i.test(mediaMatch[0])) {
    return mediaMatch[1];
  }
  const imgMatch = rawHtml.match(/<img[^>]+src=["']([^"']+)["']/i);
  if (imgMatch) return imgMatch[1];
  return '';
}

export function parseRssOrAtom(xml, source) {
  const items = [];
  const itemMatches = xml.match(/<(?:item|entry)\b[\s\S]*?<\/(?:item|entry)>/gi) || [];

  for (const block of itemMatches.slice(0, 8)) {
    const rawTitle = extractTag(block, 'title');
    const title = decodeEntities(rawTitle);
    if (!title) continue;

    let link = decodeEntities(extractTag(block, 'link'));
    if (!link) {
      const atomLink = block.match(/<link[^>]+href=["']([^"']+)["'][^>]*>/i);
      if (atomLink) link = atomLink[1];
    }
    if (!link || !link.startsWith('http')) continue;

    const rawDesc =
      extractTag(block, 'description') ||
      extractTag(block, 'content:encoded') ||
      extractTag(block, 'summary') ||
      extractTag(block, 'content');
    const summary = decodeEntities(rawDesc).slice(0, 280);

    if (source.filterHipHop && !HIPHOP_KEYWORDS.test(`${title} ${summary}`)) {
      continue;
    }

    const rawDate =
      extractTag(block, 'pubDate') ||
      extractTag(block, 'published') ||
      extractTag(block, 'updated');
    const parsedDate = rawDate ? Date.parse(decodeEntities(rawDate)) : Date.now();
    const publishedAt = Number.isNaN(parsedDate) ? Date.now() : parsedDate;
    const imageUrl = extractImage(block, rawDesc);

    items.push({
      title,
      summary: summary || `${source.name} — Cobertura oficial de cultura Hip-Hop.`,
      url: link,
      image_url: imageUrl,
      source_name: source.name,
      region: source.region,
      published_at: publishedAt,
    });
  }

  return items;
}

async function publishArticleAndPost(article, broadcastFn) {
  const existing = await dbGet('SELECT id FROM news_articles WHERE url = ? OR title = ?', article.url, article.title);
  if (existing) return false;

  const bot = await dbGet('SELECT id FROM users WHERE is_bot = 1 LIMIT 1');
  const now = Date.now();
  let postId = null;

  if (bot) {
    const regionBadge =
      article.region === 'us'
        ? '🇺🇸 HIP-HOP US / GRINGO'
        : article.region === 'latino'
          ? '🌎 HIP-HOP LATINO'
          : '🌍 HIP-HOP MUNDIAL';

    let domain = '';
    try {
      domain = new URL(article.url).hostname.replace(/^www\./, '');
    } catch {
      domain = article.source_name;
    }

    const postContent = `${regionBadge} • ${article.source_name}\n\n📰 ${article.title}\n\n${article.summary}`;

    postId = (
      await dbRun(
        `
      INSERT INTO posts (
        user_id, content, media_url, media_type, link_url, link_title, link_domain,
        is_news, news_region, news_source, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)
    `,
        bot.id,
        postContent,
        article.image_url || '',
        article.image_url ? 'image' : 'none',
        article.url,
        article.title,
        domain,
        article.region,
        article.source_name,
        article.published_at || now
      )
    ).lastInsertRowid;
  }

  await dbRun(
    `
    INSERT INTO news_articles (title, summary, url, image_url, source_name, region, published_at, fetched_at, post_id)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `,
    article.title,
    article.summary,
    article.url,
    article.image_url || '',
    article.source_name,
    article.region,
    article.published_at || now,
    now,
    postId
  );

  if (broadcastFn && postId) {
    broadcastFn({
      type: 'news_published',
      article: { ...article, post_id: postId },
    });
  }

  return true;
}

export async function syncHipHopNews(broadcastFn = null) {
  const sourceStatuses = [];
  let liveFetched = 0;
  let newPublished = 0;

  const results = await Promise.allSettled(
    HIPHOP_NEWS_SOURCES.map(async (source) => {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 7500);
      try {
        const resp = await fetch(source.url, {
          signal: controller.signal,
          headers: {
            'User-Agent': 'RappersSocialsBot/1.0 (+https://rapperssocials.local)',
            Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.8',
          },
        });
        if (!resp.ok) {
          throw new Error(`HTTP ${resp.status}`);
        }
        const xml = await resp.text();
        const items = parseRssOrAtom(xml, source);
        return { source, items, ok: true };
      } catch (err) {
        return { source, items: [], ok: false, error: err.message };
      } finally {
        clearTimeout(timeout);
      }
    })
  );

  for (const res of results) {
    if (res.status === 'fulfilled') {
      const { source, items, ok, error } = res.value;
      sourceStatuses.push({
        name: source.name,
        region: source.region,
        url: source.url,
        ok,
        count: items.length,
        error: ok ? null : error,
      });
      liveFetched += items.length;
      for (const item of items.slice(0, 3)) {
        if (await publishArticleAndPost(item, broadcastFn)) {
          newPublished++;
        }
      }
    }
  }

  // Ensure at least initial stories exist if offline or all feeds blocked
  const totalStored = Number((await dbGet('SELECT COUNT(*) as c FROM news_articles'))?.c || 0);
  if (totalStored === 0) {
    for (const fallback of FALLBACK_STORIES) {
      if (await publishArticleAndPost({ ...fallback, published_at: Date.now() }, broadcastFn)) {
        newPublished++;
      }
    }
  }

  lastSyncReport = {
    lastRunAt: Date.now(),
    liveFetched,
    newPublished,
    sourceStatuses,
  };

  return lastSyncReport;
}

export function getNewsSyncReport() {
  return lastSyncReport;
}

export function startNewsScheduler(broadcastFn) {
  // Run initial sync shortly after boot without blocking startup
  setTimeout(() => {
    syncHipHopNews(broadcastFn).catch(() => {});
  }, 1500);

  // Auto-sync every 15 minutes
  setInterval(() => {
    syncHipHopNews(broadcastFn).catch(() => {});
  }, 15 * 60 * 1000);
}
