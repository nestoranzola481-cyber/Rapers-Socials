import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { api, resolveApiUrl } from '../api';
import { useAuth } from './AuthContext';

const PlayerContext = createContext(null);

const BUILTIN_BEATS = [
  {
    id: 'demo-1',
    title: 'Asfalto & Concreto (Instrumental)',
    artist: 'Rappers Studio',
    audio_url: '/uploads/demo/boom-bap-90.wav',
    bpm: 90,
  },
  {
    id: 'demo-2',
    title: 'Sunset Blvd G-Funk',
    artist: 'West Coast Studio',
    audio_url: '/uploads/demo/west-coast-96.wav',
    bpm: 96,
  },
  {
    id: 'demo-3',
    title: 'Fuego en el Bloque (808 Beat)',
    artist: 'Trap Latino Studio',
    audio_url: '/uploads/demo/latin-trap-130.wav',
    bpm: 130,
  },
];

function parseExternalEmbed(url) {
  if (!url || typeof url !== 'string') return null;
  const ytMatch =
    url.match(/(?:youtube\.com\/watch\?.*v=|music\.youtube\.com\/watch\?.*v=)([A-Za-z0-9_-]{11})/) ||
    url.match(/youtu\.be\/([A-Za-z0-9_-]{11})/) ||
    url.match(/youtube\.com\/(?:embed|shorts|live)\/([A-Za-z0-9_-]{11})/);
  if (ytMatch) {
    const videoId = ytMatch[1];
    return {
      source: 'youtube',
      embedUrl: `https://www.youtube.com/embed/${videoId}?autoplay=1&rel=0&playsinline=1`,
      externalUrl: `https://www.youtube.com/watch?v=${videoId}`,
    };
  }
  const spUrlMatch = url.match(/open\.spotify\.com\/(?:intl-[a-z]{2}\/)?(track|album|playlist|episode)\/([A-Za-z0-9]{22})/i);
  if (spUrlMatch) {
    const type = spUrlMatch[1].toLowerCase();
    const id = spUrlMatch[2];
    return {
      source: 'spotify',
      embedUrl: `https://open.spotify.com/embed/${type}/${id}?utm_source=generator&theme=0`,
      externalUrl: `https://open.spotify.com/${type}/${id}`,
    };
  }
  const spUriMatch = url.match(/spotify:(track|album|playlist|episode):([A-Za-z0-9]{22})/i);
  if (spUriMatch) {
    const type = spUriMatch[1].toLowerCase();
    const id = spUriMatch[2];
    return {
      source: 'spotify',
      embedUrl: `https://open.spotify.com/embed/${type}/${id}?utm_source=generator&theme=0`,
      externalUrl: `https://open.spotify.com/${type}/${id}`,
    };
  }
  return null;
}

export function PlayerProvider({ children }) {
  const { user } = useAuth();
  const audioRef = useRef(null);
  const playlistRef = useRef(BUILTIN_BEATS);
  const currentTrackRef = useRef(null);
  const currentEmbedRef = useRef(null);

  const [playlist, setPlaylist] = useState(BUILTIN_BEATS);
  const [currentTrack, setCurrentTrack] = useState(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(0.8);
  const [loop, setLoop] = useState(true);
  const [currentEmbed, setCurrentEmbed] = useState(null);
  const [showEmbed, setShowEmbed] = useState(false);

  useEffect(() => {
    playlistRef.current = playlist;
  }, [playlist]);

  useEffect(() => {
    currentTrackRef.current = currentTrack;
  }, [currentTrack]);

  useEffect(() => {
    currentEmbedRef.current = currentEmbed;
  }, [currentEmbed]);

  const refreshLibrary = async () => {
    if (!user) return;
    try {
      const data = await api('/api/users/tracks/library');
      const combined = [...(data.mine || []), ...(data.community || []), ...BUILTIN_BEATS];
      const unique = [];
      const seen = new Set();
      for (const tr of combined) {
        if (!seen.has(tr.audio_url)) {
          seen.add(tr.audio_url);
          unique.push(tr);
        }
      }
      setPlaylist(unique);
    } catch {
      // keep fallback
    }
  };

  useEffect(() => {
    refreshLibrary();
  }, [user?.id]);

  const playTrack = (track, list = null) => {
    if (list && Array.isArray(list) && list.length) {
      setPlaylist(list);
      playlistRef.current = list;
    }
    const audio = audioRef.current;
    if (!track) return;

    const embedInfo = track.embed_url
      ? {
          source: track.source === 'spotify' ? 'spotify' : 'youtube',
          embedUrl:
            track.source === 'youtube' && !track.embed_url.includes('playsinline=1')
              ? `${track.embed_url}&playsinline=1`
              : track.embed_url,
          externalUrl: track.external_url || track.audio_url || '',
        }
      : parseExternalEmbed(track.audio_url);

    if (embedInfo) {
      if (audio) {
        audio.pause();
        audio.removeAttribute('src');
      }
      setProgress(0);
      setDuration(0);
      setCurrentTrack(track);
      setCurrentEmbed({
        ...embedInfo,
        title: track.title || 'Track',
        artist: track.artist || '',
        thumbnail: track.thumbnail || track.cover_url || '',
      });
      setShowEmbed(true);
      setIsPlaying(true);
      return;
    }

    if (!audio || !track.audio_url) return;

    const hadEmbed = !!currentEmbedRef.current;
    setCurrentEmbed(null);
    setShowEmbed(false);

    if (
      !hadEmbed &&
      currentTrackRef.current?.audio_url === track.audio_url &&
      currentTrackRef.current?.id === track.id
    ) {
      if (audio.paused) audio.play().catch(() => {});
      else audio.pause();
      return;
    }

    setCurrentTrack(track);
    audio.src = resolveApiUrl(track.audio_url);
    audio.load();
    audio.play().catch(() => {});
  };

  const closeEmbed = () => {
    setCurrentEmbed(null);
    setShowEmbed(false);
    setIsPlaying(false);
  };

  const togglePlay = () => {
    if (currentEmbedRef.current) {
      setShowEmbed((prev) => !prev);
      return;
    }
    const audio = audioRef.current;
    if (!audio) return;
    if (!currentTrackRef.current && playlistRef.current.length) {
      playTrack(playlistRef.current[0]);
      return;
    }
    if (audio.paused) audio.play().catch(() => {});
    else audio.pause();
  };

  const nextTrack = () => {
    const list = playlistRef.current;
    if (!list.length) return;
    const idx = list.findIndex((t) => t.audio_url === currentTrackRef.current?.audio_url);
    const next = list[(idx + 1) % list.length];
    playTrack(next);
  };

  const prevTrack = () => {
    const list = playlistRef.current;
    if (!list.length) return;
    const idx = list.findIndex((t) => t.audio_url === currentTrackRef.current?.audio_url);
    const prev = list[(idx - 1 + list.length) % list.length];
    playTrack(prev);
  };

  const seek = (timeSec) => {
    if (audioRef.current && !currentEmbedRef.current) {
      audioRef.current.currentTime = timeSec;
      setProgress(timeSec);
    }
  };

  // Persistent HTML5 Audio engine for seamless background playback
  useEffect(() => {
    const audio = new Audio();
    audio.preload = 'auto';
    audio.setAttribute('playsinline', '');
    audio.volume = volume;
    audio.loop = loop;
    audioRef.current = audio;

    const onTime = () => {
      const cur = audio.currentTime || 0;
      setProgress(cur);
      if ('mediaSession' in navigator && typeof navigator.mediaSession.setPositionState === 'function') {
        if (Number.isFinite(audio.duration) && audio.duration > 0) {
          try {
            navigator.mediaSession.setPositionState({
              duration: audio.duration,
              playbackRate: audio.playbackRate || 1,
              position: Math.min(cur, audio.duration),
            });
          } catch {
            // ignore unsupported browsers
          }
        }
      }
    };
    const onMeta = () => setDuration(audio.duration || 0);
    const onPlay = () => setIsPlaying(true);
    const onPause = () => {
      if (!currentEmbedRef.current) setIsPlaying(false);
    };
    const onEnded = () => {
      if (!audio.loop && !currentEmbedRef.current) {
        nextTrack();
      }
    };

    audio.addEventListener('timeupdate', onTime);
    audio.addEventListener('loadedmetadata', onMeta);
    audio.addEventListener('play', onPlay);
    audio.addEventListener('pause', onPause);
    audio.addEventListener('ended', onEnded);

    return () => {
      audio.pause();
      audio.removeEventListener('timeupdate', onTime);
      audio.removeEventListener('loadedmetadata', onMeta);
      audio.removeEventListener('play', onPlay);
      audio.removeEventListener('pause', onPause);
      audio.removeEventListener('ended', onEnded);
    };
  }, []);

  useEffect(() => {
    if (audioRef.current) audioRef.current.volume = volume;
  }, [volume]);

  useEffect(() => {
    if (audioRef.current) audioRef.current.loop = loop;
  }, [loop]);

  // OS / Lock-screen Media Session API for real background controls
  useEffect(() => {
    if (!('mediaSession' in navigator)) return;

    if (currentTrack) {
      const artSrc = currentTrack.thumbnail || currentTrack.cover_url || `${window.location.origin}/assets/rappers-socials-logo.jpg`;
      try {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: currentTrack.title || 'Rappers Socials',
          artist: currentTrack.artist || 'Rappers Socials',
          album: 'Rappers Socials Boombox',
          artwork: [
            { src: artSrc, sizes: '512x512', type: artSrc.endsWith('.png') ? 'image/png' : 'image/jpeg' },
          ],
        });
      } catch {
        // ignore
      }
    }

    navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused';

    const handlers = [
      ['play', () => {
        if (currentEmbedRef.current) setShowEmbed(true);
        else audioRef.current?.play().catch(() => {});
      }],
      ['pause', () => {
        if (currentEmbedRef.current) setShowEmbed(false);
        else audioRef.current?.pause();
      }],
      ['previoustrack', () => prevTrack()],
      ['nexttrack', () => nextTrack()],
      ['stop', () => {
        if (currentEmbedRef.current) closeEmbed();
        else {
          audioRef.current?.pause();
          setIsPlaying(false);
        }
      }],
      ['seekto', (details) => {
        if (typeof details?.seekTime === 'number' && !currentEmbedRef.current) {
          seek(details.seekTime);
        }
      }],
    ];

    for (const [action, fn] of handlers) {
      try {
        navigator.mediaSession.setActionHandler(action, fn);
      } catch {
        // unsupported action on this device
      }
    }
  }, [currentTrack, isPlaying]);

  return (
    <PlayerContext.Provider
      value={{
        playlist,
        setPlaylist,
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
      }}
    >
      {children}
    </PlayerContext.Provider>
  );
}

export function usePlayer() {
  return useContext(PlayerContext);
}
