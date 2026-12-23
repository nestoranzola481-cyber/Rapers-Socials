import React, { useMemo, useRef, useState } from 'react';
import {
  BookmarkPlus,
  Check,
  ChevronDown,
  ChevronUp,
  Disc3,
  ExternalLink,
  Headphones,
  ListMusic,
  Loader2,
  Pause,
  Play,
  Plus,
  Repeat,
  Search,
  SkipBack,
  SkipForward,
  Volume2,
  X,
  Youtube,
} from 'lucide-react';
import { api } from '../api';
import { usePlayer } from '../context/PlayerContext';
import { useLang } from '../context/LangContext';
import { EqualizerBars } from './GraffitiArt';

function formatSec(sec) {
  if (!sec || Number.isNaN(sec)) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

function getSourceBadge(track) {
  const url = track?.audio_url || '';
  if (track?.source === 'youtube' || /youtu\.?be/i.test(url)) {
    return { label: 'YouTube', color: '#ef4444' };
  }
  if (track?.source === 'spotify' || /open\.spotify\.com|spotify:/i.test(url)) {
    return { label: 'Spotify', color: '#22c55e' };
  }
  if (track?.source === 'spotify_preview' || track?.is_preview) {
    return { label: 'Preview', color: '#22c55e' };
  }
  return null;
}

export default function MusicPlayer() {
  const {
    playlist,
    refreshLibrary,
    currentTrack,
    isPlaying,
    progress,
    duration,
    volume,
    setVolume,
    loop,
    setLoop,
    currentEmbed,
    showEmbed,
    setShowEmbed,
    closeEmbed,
    playTrack,
    togglePlay,
    nextTrack,
    prevTrack,
    seek,
  } = usePlayer();
  const { t } = useLang();

  const [showPicker, setShowPicker] = useState(false);
  const [searchTab, setSearchTab] = useState('local'); // 'local' | 'youtube' | 'spotify'
  const [query, setQuery] = useState('');
  const [remoteResults, setRemoteResults] = useState([]);
  const [remoteSearchUrl, setRemoteSearchUrl] = useState('');
  const [spotifyMode, setSpotifyMode] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [hasSearched, setHasSearched] = useState(false);
  const [savedIds, setSavedIds] = useState({});

  const [newTitle, setNewTitle] = useState('');
  const fileRef = useRef(null);

  const QUICK_QUERIES = ['Boom Bap Beat', 'Hip-Hop Latino', '90s East Coast', 'Freestyle Trap'];

  const filteredLocal = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return playlist;
    return playlist.filter(
      (tr) =>
        (tr.title || '').toLowerCase().includes(q) ||
        (tr.artist || '').toLowerCase().includes(q) ||
        String(tr.bpm || '').includes(q)
    );
  }, [playlist, query]);

  const runRemoteSearch = async (targetPlatform = searchTab, rawQuery = query) => {
    const q = rawQuery.trim();
    if (!q || targetPlatform === 'local') return;

    setSearching(true);
    setSearchError('');
    setHasSearched(true);

    try {
      const data = await api(
        `/api/music/search?platform=${encodeURIComponent(targetPlatform)}&q=${encodeURIComponent(q)}`
      );
      setRemoteResults(data.results || []);
      setRemoteSearchUrl(data.search_url || '');
      setSpotifyMode(data.spotify_mode || '');
      if (data.resolved_direct && data.platform && data.platform !== searchTab) {
        setSearchTab(data.platform);
      }
    } catch (err) {
      setRemoteResults([]);
      setSearchError(err.message || 'No se pudo completar la búsqueda.');
      setRemoteSearchUrl(
        targetPlatform === 'spotify'
          ? `https://open.spotify.com/search/${encodeURIComponent(q)}`
          : `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`
      );
    } finally {
      setSearching(false);
    }
  };

  const handleTabSwitch = (nextTab) => {
    setSearchTab(nextTab);
    setSearchError('');
    setRemoteResults([]);
    setRemoteSearchUrl('');
    setSpotifyMode('');
    setHasSearched(false);
    if (nextTab !== 'local' && query.trim()) {
      runRemoteSearch(nextTab, query);
    }
  };

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    const q = query.trim();
    if (!q) return;

    // Auto-detect pasted YouTube or Spotify links even when on Local tab
    if (/youtu\.?be/i.test(q)) {
      setSearchTab('youtube');
      runRemoteSearch('youtube', q);
      return;
    }
    if (/open\.spotify\.com|spotify:/i.test(q)) {
      setSearchTab('spotify');
      runRemoteSearch('spotify', q);
      return;
    }

    if (searchTab !== 'local') {
      runRemoteSearch(searchTab, q);
    }
  };

  const handleSaveTrack = async (item) => {
    try {
      await api('/api/users/me/tracks', {
        method: 'POST',
        body: JSON.stringify({
          title: item.title,
          artist: item.artist || (item.source === 'youtube' ? 'YouTube' : 'Spotify'),
          audio_url: item.audio_url || item.external_url,
          bpm: item.bpm || 0,
        }),
      });
      setSavedIds((prev) => ({ ...prev, [item.id]: true }));
      await refreshLibrary();
    } catch (err) {
      setSearchError(err.message || 'No se pudo guardar el track.');
    }
  };

  const handleUploadAudio = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const fd = new FormData();
    fd.append('file', file);
    fd.append('title', newTitle || file.name.replace(/\.[^.]+$/, ''));
    const data = await api('/api/users/me/tracks', { method: 'POST', body: fd });
    setNewTitle('');
    await refreshLibrary();
    playTrack(data.track);
  };

  const activeBadge = getSourceBadge(currentTrack);

  return (
    <>
      {/* Persistent YouTube / Spotify Embed Dock (stays mounted when minimized for background playback) */}
      {currentEmbed && (
        <div
          className={`boombox-embed-dock ${showEmbed ? '' : 'is-minimized'}`}
          role="region"
          aria-label="Reproductor externo"
          aria-hidden={!showEmbed}
        >
          <div className="boombox-embed-header">
            <div style={{ display: 'flex', alignItems: 'center', gap: 7, minWidth: 0, flex: 1 }}>
              <span
                className="boombox-source-pill"
                style={{
                  background: currentEmbed.source === 'youtube' ? '#ef4444' : '#22c55e',
                  color: currentEmbed.source === 'youtube' ? '#fff' : '#09100b',
                }}
              >
                {currentEmbed.source === 'youtube' ? 'YouTube' : 'Spotify'}
              </span>
              <span
                style={{
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  color: '#F5F5F5',
                }}
              >
                {currentEmbed.title}
              </span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexShrink: 0 }}>
              {currentEmbed.externalUrl && (
                <a
                  href={currentEmbed.externalUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="btn btn-sm"
                  style={{ padding: '4px 7px' }}
                  title="Abrir en nueva pestaña"
                >
                  <ExternalLink size={12} />
                </a>
              )}
              <button
                type="button"
                className="btn btn-sm"
                style={{ padding: '4px 7px' }}
                onClick={() => setShowEmbed(false)}
                title="Minimizar"
                aria-label="Minimizar reproductor"
              >
                <ChevronDown size={13} />
              </button>
              <button
                type="button"
                className="btn btn-sm"
                style={{ padding: '4px 7px' }}
                onClick={closeEmbed}
                title="Cerrar"
                aria-label="Cerrar reproductor"
              >
                <X size={13} />
              </button>
            </div>
          </div>

          <iframe
            key={currentEmbed.embedUrl}
            src={currentEmbed.embedUrl}
            title={currentEmbed.title}
            allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
            allowFullScreen
            style={{
              width: '100%',
              height: currentEmbed.source === 'youtube' ? 186 : 152,
              border: 0,
              display: 'block',
              background: '#09090d',
            }}
          />
        </div>
      )}

      {/* Track Switcher & Search Modal above Boombox Bar */}
      {showPicker && (
        <div className="modal-backdrop" onClick={() => setShowPicker(false)}>
          <div
            className="modal-box"
            onClick={(e) => e.stopPropagation()}
            style={{ display: 'grid', gap: 12, maxWidth: 620 }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 className="font-display" style={{ margin: 0, fontSize: '1.35rem', color: '#FFC400' }}>
                🎵 BUSCADOR & TRACK DE NAVEGACIÓN
              </h3>
              <button type="button" className="btn btn-sm" onClick={() => setShowPicker(false)}>
                <X size={15} />
              </button>
            </div>

            {/* Source Tabs */}
            <div className="music-search-tabs">
              <button
                type="button"
                className={`btn btn-sm ${searchTab === 'local' ? 'btn-gold' : ''}`}
                onClick={() => handleTabSwitch('local')}
              >
                <ListMusic size={14} /> Local ({playlist.length})
              </button>
              <button
                type="button"
                className={`btn btn-sm ${searchTab === 'youtube' ? 'btn-yt' : ''}`}
                onClick={() => handleTabSwitch('youtube')}
              >
                <Youtube size={14} /> YouTube
              </button>
              <button
                type="button"
                className={`btn btn-sm ${searchTab === 'spotify' ? 'btn-spotify' : ''}`}
                onClick={() => handleTabSwitch('spotify')}
              >
                <Headphones size={14} /> Spotify
              </button>
            </div>

            {/* Unified Search Bar */}
            <form onSubmit={handleSearchSubmit} style={{ display: 'flex', gap: 7 }}>
              <div style={{ position: 'relative', flex: 1 }}>
                <Search
                  size={15}
                  color="#9b98b0"
                  style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }}
                />
                <input
                  className="input"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  style={{ paddingLeft: 34 }}
                  placeholder={
                    searchTab === 'local'
                      ? 'Buscar en tu biblioteca local...'
                      : searchTab === 'youtube'
                      ? 'Buscar canción, artista o beat en YouTube...'
                      : 'Buscar canción o artista en Spotify...'
                  }
                />
              </div>
              {searchTab !== 'local' && (
                <button
                  type="submit"
                  className={`btn btn-sm ${searchTab === 'youtube' ? 'btn-yt' : 'btn-spotify'}`}
                  disabled={searching || !query.trim()}
                >
                  {searching ? <Loader2 size={14} className="vinyl-spin" /> : <Search size={14} />}
                  Buscar
                </button>
              )}
            </form>

            {/* LOCAL TAB */}
            {searchTab === 'local' && (
              <>
                <div style={{ maxHeight: 240, overflowY: 'auto', display: 'grid', gap: 6 }}>
                  {filteredLocal.length === 0 ? (
                    <div style={{ textAlign: 'center', padding: '16px 10px', fontSize: '0.84rem', color: '#A9A6BA' }}>
                      Sin resultados locales para «{query}».
                      {query.trim() && (
                        <div style={{ display: 'flex', justifyContent: 'center', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
                          <button type="button" className="btn btn-yt btn-sm" onClick={() => handleTabSwitch('youtube')}>
                            <Youtube size={14} /> Buscar en YouTube
                          </button>
                          <button type="button" className="btn btn-spotify btn-sm" onClick={() => handleTabSwitch('spotify')}>
                            <Headphones size={14} /> Buscar en Spotify
                          </button>
                        </div>
                      )}
                    </div>
                  ) : (
                    filteredLocal.map((tr, i) => {
                      const active = currentTrack?.audio_url === tr.audio_url;
                      const badge = getSourceBadge(tr);
                      return (
                        <button
                          key={`${tr.audio_url}-${i}`}
                          type="button"
                          className={`btn btn-sm ${active ? 'btn-gold' : ''}`}
                          style={{ justifyContent: 'space-between', width: '100%' }}
                          onClick={() => {
                            playTrack(tr);
                            setShowPicker(false);
                          }}
                        >
                          <span
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: 6,
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                              minWidth: 0,
                            }}
                          >
                            <span>{active ? '🔊' : '▶'}</span>
                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {tr.title} — {tr.artist}
                            </span>
                            {badge && (
                              <span
                                className="boombox-source-pill"
                                style={{ background: badge.color, color: badge.color === '#22c55e' ? '#09100b' : '#fff' }}
                              >
                                {badge.label}
                              </span>
                            )}
                          </span>
                          <span className="font-mono-beat" style={{ fontSize: '0.72rem', flexShrink: 0 }}>
                            {tr.bpm ? `${tr.bpm} BPM` : badge ? badge.label : '90 BPM'}
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>

                {/* Quick Local Upload */}
                <div style={{ borderTop: '1px solid rgba(255,255,255,0.1)', paddingTop: 10, display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                  <input
                    className="input"
                    style={{ flex: '1 1 180px' }}
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    placeholder="Nombre de tu canción o beat..."
                  />
                  <input ref={fileRef} type="file" accept="audio/*" hidden onChange={handleUploadAudio} />
                  <button type="button" className="btn btn-gold btn-sm" onClick={() => fileRef.current?.click()}>
                    <Plus size={14} /> Subir MP3/WAV
                  </button>
                </div>
              </>
            )}

            {/* YOUTUBE & SPOTIFY TABS */}
            {searchTab !== 'local' && (
              <div style={{ display: 'grid', gap: 10 }}>
                {searchTab === 'spotify' && spotifyMode === 'preview_bridge' && (
                  <div
                    style={{
                      fontSize: '0.74rem',
                      color: '#b8f3c9',
                      background: 'rgba(34, 197, 94, 0.12)',
                      border: '1px solid rgba(34, 197, 94, 0.35)',
                      borderRadius: 10,
                      padding: '7px 10px',
                    }}
                  >
                    Reproduciendo vistas previas en vivo (30s) con enlace directo a Spotify.
                  </div>
                )}

                {searchError && (
                  <div
                    style={{
                      fontSize: '0.78rem',
                      color: '#fecaca',
                      background: 'rgba(239, 68, 68, 0.14)',
                      border: '1px solid rgba(239, 68, 68, 0.35)',
                      borderRadius: 10,
                      padding: '8px 10px',
                    }}
                  >
                    {searchError}
                  </div>
                )}

                {remoteSearchUrl && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <span style={{ fontSize: '0.76rem', color: '#A9A6BA' }}>
                      {searching
                        ? `Buscando en ${searchTab === 'youtube' ? 'YouTube' : 'Spotify'}...`
                        : `${remoteResults.length} resultado${remoteResults.length === 1 ? '' : 's'}`}
                    </span>
                    <a
                      href={remoteSearchUrl}
                      target="_blank"
                      rel="noreferrer"
                      className={`btn btn-sm ${searchTab === 'youtube' ? 'btn-yt' : 'btn-spotify'}`}
                    >
                      <ExternalLink size={13} /> Abrir en {searchTab === 'youtube' ? 'YouTube' : 'Spotify'}
                    </a>
                  </div>
                )}

                <div style={{ maxHeight: 300, overflowY: 'auto', display: 'grid', gap: 7 }}>
                  {searching && (
                    <div style={{ textAlign: 'center', padding: 24, color: '#A9A6BA', fontSize: '0.86rem' }}>
                      <Loader2 size={20} className="vinyl-spin" style={{ marginBottom: 6 }} />
                      <div>Buscando en {searchTab === 'youtube' ? 'YouTube' : 'Spotify'}...</div>
                    </div>
                  )}

                  {!searching && !hasSearched && (
                    <div style={{ textAlign: 'center', padding: '18px 10px', color: '#A9A6BA', fontSize: '0.84rem', display: 'grid', gap: 10 }}>
                      <div>
                        {searchTab === 'youtube'
                          ? 'Escribe el nombre de un artista, canción o beat para buscar y reproducir directo desde YouTube.'
                          : 'Escribe el nombre de un artista o canción para buscar, escuchar vista previa y abrir en Spotify.'}
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'center', gap: 6, flexWrap: 'wrap' }}>
                        {QUICK_QUERIES.map((chip) => (
                          <button
                            key={chip}
                            type="button"
                            className="btn btn-sm"
                            onClick={() => {
                              setQuery(chip);
                              runRemoteSearch(searchTab, chip);
                            }}
                          >
                            {chip}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {!searching && hasSearched && remoteResults.length === 0 && !searchError && (
                    <div style={{ textAlign: 'center', padding: 20, color: '#A9A6BA', fontSize: '0.84rem' }}>
                      No se encontraron resultados para «{query}».
                    </div>
                  )}

                  {!searching &&
                    remoteResults.map((item) => {
                      const isSaved = !!savedIds[item.id];
                      const active = currentTrack?.id === item.id;
                      return (
                        <div key={item.id} className={`music-result-card ${active ? 'is-active' : ''}`}>
                          {item.thumbnail ? (
                            <img src={item.thumbnail} alt="" className="music-result-thumb" />
                          ) : (
                            <div className="music-result-thumb" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                              <Disc3 size={18} color="#FFC400" />
                            </div>
                          )}

                          <div style={{ minWidth: 0, flex: 1 }}>
                            <div
                              style={{
                                fontSize: '0.83rem',
                                fontWeight: 700,
                                color: active ? '#FFC400' : '#F5F5F5',
                                whiteSpace: 'nowrap',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                              }}
                            >
                              {item.title}
                            </div>
                            <div
                              style={{
                                fontSize: '0.72rem',
                                color: '#A9A6BA',
                                display: 'flex',
                                alignItems: 'center',
                                gap: 6,
                                whiteSpace: 'nowrap',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                              }}
                            >
                              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{item.artist}</span>
                              {item.duration && <span className="font-mono-beat">• {item.duration}</span>}
                            </div>
                          </div>

                          <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexShrink: 0 }}>
                            <button
                              type="button"
                              className="btn btn-gold btn-sm"
                              style={{ padding: '6px 8px' }}
                              onClick={() => {
                                playTrack(item);
                                setShowPicker(false);
                              }}
                              title="Reproducir"
                              aria-label="Reproducir"
                            >
                              <Play size={13} />
                            </button>
                            <button
                              type="button"
                              className={`btn btn-sm ${isSaved ? 'btn-spotify' : ''}`}
                              style={{ padding: '6px 8px' }}
                              onClick={() => handleSaveTrack(item)}
                              disabled={isSaved}
                              title={isSaved ? 'Guardado en biblioteca' : 'Guardar en mi biblioteca'}
                              aria-label="Guardar en biblioteca"
                            >
                              {isSaved ? <Check size={13} /> : <BookmarkPlus size={13} />}
                            </button>
                            <a
                              href={item.external_url}
                              target="_blank"
                              rel="noreferrer"
                              className="btn btn-sm"
                              style={{ padding: '6px 8px' }}
                              title={item.source === 'youtube' ? 'Abrir en YouTube' : 'Abrir en Spotify'}
                            >
                              <ExternalLink size={13} />
                            </a>
                          </div>
                        </div>
                      );
                    })}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      <div className="boombox-bar">
        {/* Slim live playback progress hairline */}
        <div className="boombox-progress-track" aria-hidden="true">
          <div
            className="boombox-progress-fill"
            style={{ width: `${duration ? Math.min(100, (progress / duration) * 100) : currentEmbed ? 100 : 0}%` }}
          />
        </div>

        <div
          style={{
            maxWidth: 1460,
            margin: '0 auto',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 9,
          }}
        >
          {/* Disc / Cover + Title + Track Picker Button */}
          <div
            onClick={() => setShowPicker(true)}
            style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0, flex: '1 1 150px', cursor: 'pointer' }}
            title="Toca para buscar o cambiar de track"
          >
            <div className="boombox-disc-ring">
              <div className="boombox-disc-inner">
                <img
                  src={currentTrack?.thumbnail || '/assets/rappers-socials-logo.jpg'}
                  alt=""
                  className={isPlaying ? 'vinyl-spin' : ''}
                  style={{ width: '100%', height: '100%', objectFit: 'cover', opacity: currentTrack ? 0.92 : 0.72 }}
                />
                {!currentTrack && (
                  <Disc3
                    size={16}
                    color="#FFC400"
                    style={{ position: 'absolute', filter: 'drop-shadow(0 0 4px #000)' }}
                  />
                )}
              </div>
            </div>

            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                <span
                  style={{
                    fontWeight: 700,
                    fontSize: '0.82rem',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    color: currentTrack ? '#FFC400' : '#F5F5F5',
                  }}
                >
                  {currentTrack ? currentTrack.title : 'Toca para elegir o buscar track'}
                </span>
                <EqualizerBars playing={isPlaying} color="#FFC400" height={12} />
              </div>
              <div style={{ fontSize: '0.68rem', color: '#A9A6BA', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', display: 'flex', alignItems: 'center', gap: 5 }}>
                {activeBadge && (
                  <span
                    className="boombox-source-pill"
                    style={{ background: activeBadge.color, color: activeBadge.color === '#22c55e' ? '#09100b' : '#fff' }}
                  >
                    {activeBadge.label}
                  </span>
                )}
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {currentTrack
                    ? currentEmbed
                      ? `${currentTrack.artist}${!showEmbed ? ' • En 2º plano' : ''}`
                      : `${currentTrack.artist} • ${currentTrack.bpm || 90} BPM`
                    : t.appName}
                </span>
              </div>
            </div>
          </div>

          {/* Controls */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexShrink: 0 }}>
            <button type="button" className="btn btn-sm" onClick={prevTrack} title="Anterior" aria-label="Anterior" style={{ padding: '6px 8px' }}>
              <SkipBack size={14} />
            </button>
            <button
              type="button"
              className="btn btn-gold btn-sm boombox-play-btn"
              onClick={togglePlay}
              aria-label={currentEmbed ? (showEmbed ? 'Minimizar en segundo plano' : 'Mostrar reproductor') : isPlaying ? 'Pausar' : 'Reproducir'}
              title={currentEmbed ? (showEmbed ? 'Minimizar y seguir escuchando' : 'Mostrar reproductor') : isPlaying ? 'Pausar' : 'Reproducir'}
            >
              {currentEmbed ? (
                showEmbed ? <ChevronDown size={15} /> : <ChevronUp size={15} />
              ) : isPlaying ? (
                <Pause size={15} />
              ) : (
                <Play size={15} style={{ marginLeft: 1 }} />
              )}
            </button>
            <button type="button" className="btn btn-sm" onClick={nextTrack} title="Siguiente" aria-label="Siguiente" style={{ padding: '6px 8px' }}>
              <SkipForward size={14} />
            </button>
            <button
              type="button"
              className="btn btn-pink btn-sm"
              onClick={() => {
                setShowPicker(true);
                if (searchTab === 'local') setSearchTab('youtube');
              }}
              title="Buscar en YouTube o Spotify"
              aria-label="Buscar música"
              style={{ padding: '6px 8px' }}
            >
              <Search size={14} />
            </button>
            <button
              type="button"
              className="btn btn-cyan btn-sm"
              onClick={() => {
                setShowPicker(true);
                setSearchTab('local');
              }}
              title="Biblioteca local"
              aria-label="Lista musical"
              style={{ padding: '6px 8px' }}
            >
              <ListMusic size={15} />
            </button>
            <button
              type="button"
              className={`btn btn-sm hide-on-mobile ${loop ? 'btn-pink' : ''}`}
              onClick={() => setLoop(!loop)}
              title="Loop Beat"
            >
              <Repeat size={13} />
            </button>
          </div>

          {/* Desktop Seek & Volume */}
          <div className="hide-on-mobile" style={{ display: 'flex', alignItems: 'center', gap: 8, flex: '1 1 200px', maxWidth: 320 }}>
            <span className="font-mono-beat" style={{ fontSize: '0.68rem', color: '#A9A6BA' }}>
              {currentEmbed ? 'LIVE' : formatSec(progress)}
            </span>
            <input
              type="range"
              min={0}
              max={duration || 1}
              step={0.1}
              value={progress}
              disabled={!!currentEmbed}
              onChange={(e) => seek(Number(e.target.value))}
              style={{ flex: 1, accentColor: '#FFC400', cursor: currentEmbed ? 'not-allowed' : 'pointer' }}
            />
            <Volume2 size={14} color="#00D9F5" />
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={volume}
              onChange={(e) => setVolume(Number(e.target.value))}
              style={{ width: 64, accentColor: '#8B20FF', cursor: 'pointer' }}
            />
          </div>
        </div>
      </div>
    </>
  );
}
