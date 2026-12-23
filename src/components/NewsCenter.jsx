import React, { useEffect, useState } from 'react';
import { ExternalLink, Globe2, Languages, RefreshCw } from 'lucide-react';
import { api } from '../api';
import { useLang } from '../context/LangContext';
import UserCoverBanner from './UserCoverBanner';

export default function NewsCenter() {
  const { t, lang } = useLang();
  const [region, setRegion] = useState('all');
  const [articles, setArticles] = useState([]);
  const [sources, setSources] = useState([]);
  const [report, setReport] = useState(null);
  const [syncing, setSyncing] = useState(false);

  const [translations, setTranslations] = useState({});
  const [translatingIds, setTranslatingIds] = useState({});
  const [translatingAll, setTranslatingAll] = useState(false);

  const loadNews = async (reg = region) => {
    const data = await api(`/api/news?region=${reg}`);
    setArticles(data.articles || []);
    setSources(data.sources || []);
    setReport(data.report || null);
  };

  useEffect(() => {
    loadNews(region);
  }, [region]);

  const handleSync = async () => {
    setSyncing(true);
    try {
      const data = await api('/api/news/sync', { method: 'POST' });
      setReport(data.report);
      await loadNews(region);
    } finally {
      setSyncing(false);
    }
  };

  const translateArticle = async (art) => {
    const existing = translations[art.id];
    if (existing) {
      setTranslations((prev) => ({
        ...prev,
        [art.id]: { ...existing, showOriginal: !existing.showOriginal },
      }));
      return;
    }

    setTranslatingIds((prev) => ({ ...prev, [art.id]: true }));
    try {
      const data = await api('/api/news/translate', {
        method: 'POST',
        body: JSON.stringify({
          title: art.title,
          summary: art.summary,
          targetLang: lang,
        }),
      });
      setTranslations((prev) => ({
        ...prev,
        [art.id]: {
          title: data.translatedTitle,
          summary: data.translatedSummary,
          showOriginal: false,
        },
      }));
    } catch {
      // ignore
    } finally {
      setTranslatingIds((prev) => ({ ...prev, [art.id]: false }));
    }
  };

  const translateVisibleAll = async () => {
    setTranslatingAll(true);
    try {
      for (const art of articles.slice(0, 12)) {
        if (!translations[art.id]) {
          await translateArticle(art);
        }
      }
    } finally {
      setTranslatingAll(false);
    }
  };

  return (
    <div style={{ display: 'grid', gap: 14 }}>
      <UserCoverBanner
        title={t.news.title}
        subtitle="Noticias automáticas US, Latino y Mundial con traducción."
        badge="📰 AUTO-RSS EN VIVO"
        rightSlot={
          <>
            <button type="button" className="btn btn-cyan btn-sm" onClick={translateVisibleAll} disabled={translatingAll}>
              <Languages size={14} />
              {translatingAll ? 'Traduciendo...' : `Traducir Todo (${lang.toUpperCase()})`}
            </button>
            <button type="button" className="btn btn-gold btn-sm" onClick={handleSync} disabled={syncing}>
              <RefreshCw size={14} className={syncing ? 'vinyl-spin' : ''} />
              {syncing ? '...' : t.news.syncNow}
            </button>
          </>
        }
      />

      <div className="card" style={{ display: 'grid', gap: 10 }}>
        <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap' }}>
          {[
            { id: 'all', label: t.news.all },
            { id: 'us', label: t.news.us },
            { id: 'latino', label: t.news.latino },
            { id: 'world', label: t.news.world },
          ].map((r) => (
            <button
              key={r.id}
              type="button"
              className={`btn btn-sm ${region === r.id ? 'btn-gold' : ''}`}
              onClick={() => setRegion(r.id)}
            >
              {r.label}
            </button>
          ))}
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {sources.map((src) => {
            const status = report?.sourceStatuses?.find((s) => s.name === src.name);
            return (
              <span key={src.name} className={`badge ${status?.ok ? 'badge-cyan' : 'badge-purple'}`}>
                <Globe2 size={11} /> {src.name}
              </span>
            );
          })}
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 260px), 1fr))', gap: 14 }}>
        {articles.map((art) => {
          const tr = translations[art.id];
          const isTranslated = tr && !tr.showOriginal;
          const displayTitle = isTranslated ? tr.title : art.title;
          const displaySummary = isTranslated ? tr.summary : art.summary;

          return (
            <article
              key={art.id}
              className="card"
              style={{
                padding: 0,
                overflow: 'hidden',
                display: 'flex',
                flexDirection: 'column',
                borderTop: `2.5px solid ${art.region === 'latino' ? '#F32991' : art.region === 'us' ? '#FFC400' : '#00D9F5'}`,
                borderColor: isTranslated ? 'rgba(0, 217, 245, 0.5)' : 'rgba(255, 255, 255, 0.09)',
              }}
            >
              {art.image_url && (
                <img src={art.image_url} alt={displayTitle} style={{ width: '100%', height: 170, objectFit: 'cover' }} />
              )}
              <div style={{ padding: 14, flex: 1, display: 'flex', flexDirection: 'column', gap: 9 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                  <span
                    className={`badge ${
                      art.region === 'latino' ? 'badge-red' : art.region === 'us' ? 'badge-gold' : 'badge-cyan'
                    }`}
                  >
                    {art.region.toUpperCase()} • {art.source_name}
                  </span>
                  <button
                    type="button"
                    className="btn btn-sm btn-cyan"
                    style={{ padding: '4px 9px', fontSize: '0.75rem' }}
                    onClick={() => translateArticle(art)}
                    disabled={!!translatingIds[art.id]}
                  >
                    <Languages size={12} />
                    {translatingIds[art.id] ? '...' : isTranslated ? 'Original' : `Traducir (${lang.toUpperCase()})`}
                  </button>
                </div>

                <h3 style={{ margin: 0, fontSize: '1rem', lineHeight: 1.38 }}>{displayTitle}</h3>
                <p style={{ margin: 0, fontSize: '0.86rem', color: '#b4b2c7', lineHeight: 1.5, flex: 1 }}>
                  {displaySummary}
                </p>

                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    paddingTop: 8,
                    borderTop: '1px solid rgba(255,255,255,0.07)',
                  }}
                >
                  <span style={{ fontSize: '0.74rem', color: '#94a3b8' }}>
                    {new Date(art.published_at).toLocaleDateString()}
                  </span>
                  <a href={art.url} target="_blank" rel="noreferrer" className="btn btn-sm" style={{ padding: '5px 10px', fontSize: '0.76rem' }}>
                    Leer <ExternalLink size={12} />
                  </a>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
