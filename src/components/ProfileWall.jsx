import React, { useEffect, useRef, useState } from 'react';
import {
  BadgeCheck,
  Camera,
  Edit3,
  Eye,
  EyeOff,
  Film,
  Image as ImageIcon,
  Lock,
  MapPin,
  MessageSquare,
  Music,
  Palette,
  Play,
  Plus,
  ShieldAlert,
  Sparkles,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  Video,
  X,
} from 'lucide-react';
import { api } from '../api';
import { useAuth } from '../context/AuthContext';
import { usePlayer } from '../context/PlayerContext';
import { useLang } from '../context/LangContext';
import { ABOUT_DETAIL_FIELDS, EMPTY_ABOUT_DETAILS, sanitizeAboutDetails } from '../../shared/authRules';
import PostComposer from './PostComposer';
import PostCard from './PostCard';
import { EqualizerBars } from './GraffitiArt';

const ONE_CLICK_THEMES = [
  {
    id: 'gold-chain',
    name: 'Gold & Purple',
    accent: '#FFC400',
    secondary: '#8B20FF',
    bgGradient: 'linear-gradient(135deg, #09090D 0%, #1F1233 52%, #15141B 100%)',
    cardBg: 'rgba(21, 20, 27, 0.92)',
    pattern: 'vinyl',
    textAccent: '#FFC400',
  },
  {
    id: 'west-coast-purple',
    name: 'West Coast Haze',
    accent: '#8B20FF',
    secondary: '#00D9F5',
    bgGradient: 'linear-gradient(135deg, #0D0919 0%, #270F4A 55%, #09090D 100%)',
    cardBg: 'rgba(22, 16, 36, 0.92)',
    pattern: 'speaker',
    textAccent: '#CFA0FF',
  },
  {
    id: 'graffiti-neon',
    name: 'Graffiti Neon',
    accent: '#00D9F5',
    secondary: '#F32991',
    bgGradient: 'linear-gradient(135deg, #09131C 0%, #151428 50%, #1A0B18 100%)',
    cardBg: 'rgba(15, 20, 30, 0.92)',
    pattern: 'grid',
    textAccent: '#00D9F5',
  },
  {
    id: 'crimson-cypher',
    name: 'Crimson Cypher',
    accent: '#F32991',
    secondary: '#FFC400',
    bgGradient: 'linear-gradient(135deg, #190913 0%, #330E24 52%, #0D0A12 100%)',
    cardBg: 'rgba(26, 15, 23, 0.92)',
    pattern: 'concrete',
    textAccent: '#FF78BE',
  },
  {
    id: 'lime-boombox',
    name: 'Lime Boombox',
    accent: '#A3FF12',
    secondary: '#00D9F5',
    bgGradient: 'linear-gradient(135deg, #09150E 0%, #122E1A 52%, #09090D 100%)',
    cardBg: 'rgba(14, 24, 18, 0.92)',
    pattern: 'vinyl',
    textAccent: '#A3FF12',
  },
];

export default function ProfileWall({ userId, onOpenProfile, onOpenDirectChat }) {
  const { user: me, setUser: setMe, logout } = useAuth();
  const { playTrack, currentTrack, isPlaying } = usePlayer();
  const { t } = useLang();

  const targetId = userId || me.id;
  const isOwner = Number(targetId) === Number(me.id);

  const [profile, setProfile] = useState(null);
  const [tracks, setTracks] = useState([]);
  const [gallery, setGallery] = useState([]);
  const [storiesReels, setStoriesReels] = useState([]);
  const [posts, setPosts] = useState([]);
  const [activeTab, setActiveTab] = useState('wall');

  // Modals (keeps UI clean & unstacked)
  const [showThemeModal, setShowThemeModal] = useState(false);
  const [showEditBioModal, setShowEditBioModal] = useState(false);
  const [showAboutFormModal, setShowAboutFormModal] = useState(false);
  const [showAddTrackModal, setShowAddTrackModal] = useState(false);
  const [showAddGalleryModal, setShowAddGalleryModal] = useState(false);

  const [bioForm, setBioForm] = useState({ display_name: '', mc_alias: '', bio: '', location: '' });
  const [aboutForm, setAboutForm] = useState(EMPTY_ABOUT_DETAILS);
  const [accountActionMode, setAccountActionMode] = useState(''); // '' | 'deactivate' | 'delete'
  const [accountActionSecret, setAccountActionSecret] = useState('');
  const [accountActionError, setAccountActionError] = useState('');
  const [accountActionBusy, setAccountActionBusy] = useState(false);
  const [customColor, setCustomColor] = useState('#FFD100');
  const [trackTitle, setTrackTitle] = useState('');
  const [trackBpm, setTrackBpm] = useState('90');
  const [galleryCaption, setGalleryCaption] = useState('');
  const [galleryVisibility, setGalleryVisibility] = useState('public');
  const [editingGallery, setEditingGallery] = useState(null);
  const [editingReel, setEditingReel] = useState(null);

  const avatarInputRef = useRef(null);
  const coverInputRef = useRef(null);
  const trackFileRef = useRef(null);
  const galleryFileRef = useRef(null);
  const galleryCamPhotoRef = useRef(null);
  const galleryCamVideoRef = useRef(null);

  const loadProfile = async () => {
    try {
      const [profData, wallPosts] = await Promise.all([
        api(`/api/users/${targetId}`),
        api(`/api/posts?scope=wall&userId=${targetId}`),
      ]);
      setProfile(profData.user);
      setTracks(profData.tracks || []);
      setGallery(profData.gallery || []);
      setStoriesReels(profData.storiesReels || []);
      setPosts(wallPosts.posts || []);
      setBioForm({
        display_name: profData.user.display_name || '',
        mc_alias: profData.user.mc_alias || '',
        bio: profData.user.bio || '',
        location: profData.user.location || '',
      });
      setAboutForm(sanitizeAboutDetails(profData.user.about_details));
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadProfile();
  }, [targetId]);

  if (!profile) {
    return <div className="card">Cargando muro del MC...</div>;
  }

  const theme = profile.wall_theme || ONE_CLICK_THEMES[0];

  const applyOneClickTheme = async (chosen) => {
    setProfile((prev) => ({ ...prev, wall_theme: chosen }));
    try {
      const data = await api('/api/users/me', {
        method: 'PUT',
        body: JSON.stringify({ wall_theme: chosen }),
      });
      setMe(data.user);
    } catch {
      // ignore
    }
  };

  const applyCustomAccent = (hex) => {
    setCustomColor(hex);
    applyOneClickTheme({
      ...theme,
      id: 'custom',
      name: 'Custom Studio',
      accent: hex,
      textAccent: hex,
      bgGradient: `linear-gradient(135deg, #0c0a14 0%, ${hex}33 52%, #0c0a14 100%)`,
    });
  };

  const handleAvatarUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const fd = new FormData();
    fd.append('file', file);
    const data = await api('/api/users/me/upload-avatar', { method: 'POST', body: fd });
    setProfile((prev) => ({ ...prev, avatar_url: data.url }));
    setMe(data.user);
  };

  const handleCoverUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const fd = new FormData();
    fd.append('file', file);
    const data = await api('/api/users/me/upload-cover', { method: 'POST', body: fd });
    setProfile((prev) => ({ ...prev, cover_url: data.url, cover_type: data.cover_type }));
    setMe(data.user);
  };

  const saveBio = async (e) => {
    e.preventDefault();
    const data = await api('/api/users/me', {
      method: 'PUT',
      body: JSON.stringify(bioForm),
    });
    setProfile((prev) => ({ ...prev, ...data.user }));
    setMe(data.user);
    setShowEditBioModal(false);
  };

  const saveAboutDetails = async (e) => {
    e.preventDefault();
    const cleaned = sanitizeAboutDetails(aboutForm);
    const data = await api('/api/users/me', {
      method: 'PUT',
      body: JSON.stringify({ about_details: cleaned }),
    });
    setProfile((prev) => ({ ...prev, ...data.user }));
    setMe(data.user);
    setShowAboutFormModal(false);
  };

  const executeAccountAction = async () => {
    setAccountActionError('');
    setAccountActionBusy(true);
    try {
      const endpoint = accountActionMode === 'delete' ? '/api/users/me/delete-account' : '/api/users/me/deactivate';
      const body = me.has_password
        ? { password: accountActionSecret }
        : { confirmText: accountActionSecret };
      await api(endpoint, { method: 'POST', body: JSON.stringify(body) });
      setShowEditBioModal(false);
      await logout();
    } catch (err) {
      setAccountActionError(err.message);
    } finally {
      setAccountActionBusy(false);
    }
  };

  const toggleFollow = async () => {
    const data = await api(`/api/users/${profile.id}/follow`, { method: 'POST' });
    setProfile((prev) => ({
      ...prev,
      is_following: data.following,
      followers_count: prev.followers_count + (data.following ? 1 : -1),
    }));
  };

  const handleUploadTrack = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const fd = new FormData();
    fd.append('file', file);
    fd.append('title', trackTitle || file.name.replace(/\.[^.]+$/, ''));
    fd.append('bpm', trackBpm || '90');
    const data = await api('/api/users/me/tracks', { method: 'POST', body: fd });
    setTracks([data.track, ...tracks]);
    setTrackTitle('');
    setShowAddTrackModal(false);
  };

  const deleteTrack = async (trackId) => {
    await api(`/api/users/me/tracks/${trackId}`, { method: 'DELETE' });
    setTracks(tracks.filter((tr) => tr.id !== trackId));
  };

  const handleUploadGallery = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const fd = new FormData();
    fd.append('file', file);
    fd.append('caption', galleryCaption);
    fd.append('visibility', galleryVisibility);
    const data = await api('/api/users/me/gallery', { method: 'POST', body: fd });
    setGallery([data.item, ...gallery]);
    setGalleryCaption('');
    setGalleryVisibility('public');
    setShowAddGalleryModal(false);
  };

  const saveEditGallery = async (e) => {
    e.preventDefault();
    if (!editingGallery) return;
    const data = await api(`/api/users/me/gallery/${editingGallery.id}`, {
      method: 'PUT',
      body: JSON.stringify({ caption: editingGallery.caption, visibility: editingGallery.visibility }),
    });
    setGallery(gallery.map((g) => (Number(g.id) === Number(editingGallery.id) ? data.item : g)));
    setEditingGallery(null);
  };

  const saveEditReel = async (e) => {
    e.preventDefault();
    if (!editingReel) return;
    const data = await api(`/api/posts/stories-reels/${editingReel.id}`, {
      method: 'PUT',
      body: JSON.stringify({
        caption: editingReel.caption,
        audio_title: editingReel.audio_title,
        visibility: editingReel.visibility,
      }),
    });
    setStoriesReels(storiesReels.map((sr) => (Number(sr.id) === Number(editingReel.id) ? data.item : sr)));
    setEditingReel(null);
  };

  const deleteGallery = async (itemId) => {
    await api(`/api/users/me/gallery/${itemId}`, { method: 'DELETE' });
    setGallery(gallery.filter((g) => Number(g.id) !== Number(itemId)));
  };

  return (
    <div
      className={`profile-wall-shell pattern-${theme.pattern || 'vinyl'}`}
      style={{
        background: theme.bgGradient,
        borderRadius: 20,
        padding: 16,
        border: `1px solid ${theme.accent}55`,
        boxShadow: `0 18px 48px rgba(0,0,0,0.52), inset 0 1px 0 rgba(255,255,255,0.06)`,
        maxWidth: '100%',
        overflow: 'hidden',
      }}
    >
      {/* Cover Banner (PNG / GIF / Video) */}
      <div
        className="profile-cover-frame"
        style={{
          border: `1.5px solid ${theme.accent}70`,
          boxShadow: `0 8px 24px rgba(0,0,0,0.45)`,
        }}
      >
        {profile.cover_type === 'video' && profile.cover_url ? (
          <video
            src={profile.cover_url}
            autoPlay
            loop
            muted
            playsInline
            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
          />
        ) : profile.cover_url ? (
          <img
            src={profile.cover_url}
            alt="Portada"
            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
          />
        ) : (
          <div
            style={{
              width: '100%',
              height: '100%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              background: `linear-gradient(125deg, ${theme.accent}33, #1F1233 55%, #09090D)`,
            }}
          >
            <span className="font-artist" style={{ fontSize: 'clamp(1.8rem, 6vw, 2.8rem)', color: theme.textAccent, textShadow: '3px 3px 0 #09090D' }}>
              {profile.display_name}
            </span>
          </div>
        )}

        <div className="profile-cover-scrim" />

        {isOwner && (
          <div style={{ position: 'absolute', top: 12, right: 12, display: 'flex', gap: 7, flexWrap: 'wrap', zIndex: 3 }}>
            <input
              ref={coverInputRef}
              type="file"
              accept="image/*,.gif,video/*"
              hidden
              onChange={handleCoverUpload}
            />
            <button
              type="button"
              className="btn btn-sm"
              style={{ background: 'rgba(9,9,13,0.78)', borderColor: 'rgba(255,255,255,0.2)' }}
              onClick={() => coverInputRef.current?.click()}
            >
              <Video size={14} /> {t.profile.uploadCover}
            </button>
            <button type="button" className="btn btn-gold btn-sm" onClick={() => setShowThemeModal(true)}>
              <Palette size={14} /> {t.profile.oneClickTheme}
            </button>
          </div>
        )}
      </div>

      {/* Avatar & Artist Header Info */}
      <div
        style={{
          display: 'flex',
          alignItems: 'flex-end',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 14,
          marginTop: -54,
          padding: '0 10px',
          position: 'relative',
          zIndex: 2,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'flex-end', gap: 14, flexWrap: 'wrap', minWidth: 0 }}>
          <div style={{ position: 'relative', flexShrink: 0 }}>
            <img
              src={profile.avatar_url}
              alt={profile.display_name}
              style={{
                width: 112,
                height: 112,
                borderRadius: 24,
                objectFit: 'cover',
                border: `3.5px solid ${theme.accent}`,
                background: '#09090D',
                boxShadow: `0 10px 26px rgba(0,0,0,0.68), 0 0 18px ${theme.accent}44`,
              }}
            />
            {isOwner && (
              <>
                <input ref={avatarInputRef} type="file" accept="image/*" hidden onChange={handleAvatarUpload} />
                <button
                  type="button"
                  onClick={() => avatarInputRef.current?.click()}
                  style={{
                    position: 'absolute',
                    bottom: 4,
                    right: 4,
                    width: 32,
                    height: 32,
                    borderRadius: '50%',
                    border: '2px solid #09090D',
                    background: theme.accent,
                    color: '#09090D',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    boxShadow: '0 3px 10px rgba(0,0,0,0.6)',
                  }}
                  title={t.profile.uploadAvatar}
                >
                  <Camera size={15} />
                </button>
              </>
            )}
          </div>

          <div style={{ paddingBottom: 4, minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <h2
                className="font-artist"
                style={{
                  fontSize: 'clamp(1.65rem, 5.2vw, 2.2rem)',
                  margin: 0,
                  lineHeight: 1.05,
                  color: '#F5F5F5',
                  textShadow: `2px 2px 0 ${theme.secondary || '#8B20FF'}`,
                }}
              >
                {profile.display_name}
              </h2>
              {profile.is_verified === 1 && <BadgeCheck size={20} color={theme.textAccent} />}
              {profile.mc_alias && (
                <span className="badge" style={{ background: `${theme.accent}24`, color: theme.textAccent, border: `1px solid ${theme.accent}55` }}>
                  {profile.mc_alias}
                </span>
              )}
            </div>
            <div style={{ color: '#DFDCEB', fontSize: '0.84rem', display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginTop: 7 }}>
              <span className="profile-stat-chip">@{profile.username}</span>
              {profile.location && (
                <span className="profile-stat-chip">
                  <MapPin size={13} color={theme.textAccent} /> {profile.location}
                </span>
              )}
              <span className="profile-stat-chip">
                <strong style={{ color: '#FFC400' }}>{profile.followers_count || 0}</strong> seguidores
              </span>
              <span className="profile-stat-chip">
                <strong style={{ color: '#00D9F5' }}>{profile.following_count || 0}</strong> siguiendo
              </span>
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 8, paddingBottom: 4, flexWrap: 'wrap' }}>
          {isOwner ? (
            <button type="button" className="btn btn-purple btn-sm" onClick={() => setShowEditBioModal(true)}>
              <Edit3 size={14} /> {t.profile.editProfile}
            </button>
          ) : (
            <>
              <button
                type="button"
                className={`btn btn-sm ${profile.is_following ? '' : 'btn-gold'}`}
                onClick={toggleFollow}
              >
                {profile.is_following ? <UserCheck size={14} /> : <UserPlus size={14} />}
                {profile.is_following ? t.profile.following : t.profile.follow}
              </button>
              <button type="button" className="btn btn-cyan btn-sm" onClick={() => onOpenDirectChat?.(profile.id)}>
                <MessageSquare size={14} /> Chat Privado
              </button>
            </>
          )}
        </div>
      </div>

      {/* Bio + Boombox Wall Player Row */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 260px), 1fr))',
          gap: 14,
          marginTop: 18,
        }}
      >
        <div className="card" style={{ background: theme.cardBg, borderTop: `2.5px solid ${theme.accent}` }}>
          <div className="font-label" style={{ fontSize: '0.72rem', color: theme.textAccent, marginBottom: 8 }}>
            {t.profile.bioTitle}
          </div>
          <p style={{ margin: 0, lineHeight: 1.62, color: '#F0EEF7', fontSize: '0.92rem' }}>
            {profile.bio || 'Sin biografía aún.'}
          </p>
        </div>

        {/* Profile Wall Boombox Mini-Playlist */}
        <div className="card" style={{ background: theme.cardBg, borderColor: `${theme.accent}55`, borderTop: '2.5px solid #00D9F5' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10, gap: 8, flexWrap: 'wrap' }}>
            <span className="font-label" style={{ fontSize: '0.72rem', color: theme.textAccent, display: 'flex', alignItems: 'center', gap: 6 }}>
              <Music size={15} color="#00D9F5" /> {t.profile.musicPlayerTitle}
              <EqualizerBars playing={isPlaying && tracks.some((tr) => tr.audio_url === currentTrack?.audio_url)} color={theme.accent} height={13} />
            </span>
            {tracks.length > 0 && (
              <button type="button" className="btn btn-gold btn-sm" onClick={() => playTrack(tracks[0], tracks)}>
                <Play size={13} /> Play Muro
              </button>
            )}
          </div>
          {tracks.length === 0 ? (
            <div style={{ fontSize: '0.84rem', color: '#A9A6BA' }}>Sin tracks subidos todavía.</div>
          ) : (
            <div style={{ display: 'grid', gap: 7, maxHeight: 145, overflowY: 'auto' }}>
              {tracks.map((tr) => {
                const active = currentTrack?.audio_url === tr.audio_url && isPlaying;
                return (
                  <div
                    key={tr.id}
                    onClick={() => playTrack(tr, tracks)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '8px 11px',
                      borderRadius: 10,
                      cursor: 'pointer',
                      border: `1px solid ${active ? theme.accent : 'rgba(255,255,255,0.06)'}`,
                      background: active ? `${theme.accent}24` : 'rgba(9,9,13,0.48)',
                    }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: '0.85rem', fontWeight: 600, color: active ? theme.textAccent : '#F5F5F5' }}>
                        {active ? '🔊 ' : '▶ '} {tr.title}
                      </div>
                      <div className="font-mono-beat" style={{ fontSize: '0.7rem', color: '#00D9F5' }}>{tr.bpm} BPM</div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Personal Presentation Card (optional fields, visible to public only if owner allows) */}
      {(() => {
        const details = sanitizeAboutDetails(profile.about_details);
        const filledFields = ABOUT_DETAIL_FIELDS.filter((f) => Boolean(details[f.key]));
        const visibleToViewer = isOwner || (details.is_public && filledFields.length > 0);
        if (!visibleToViewer) return null;

        return (
          <div
            className="card"
            style={{
              marginTop: 14,
              background: theme.cardBg,
              borderLeft: `3px solid ${theme.accent}`,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', marginBottom: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <Sparkles size={15} color={theme.textAccent} />
                <span className="font-label" style={{ fontSize: '0.76rem', color: theme.textAccent }}>
                  FICHA PERSONAL / CONOCE AL ARTISTA
                </span>
                {isOwner && (
                  <span className={`badge ${details.is_public ? 'badge-gold' : 'badge-pink'}`} style={{ fontSize: '0.68rem' }}>
                    {details.is_public ? <Eye size={10} /> : <Lock size={10} />}
                    {details.is_public ? 'Visible al público' : 'Solo visible para ti'}
                  </span>
                )}
              </div>
              {isOwner && (
                <button
                  type="button"
                  className="btn btn-sm btn-cyan"
                  onClick={() => {
                    setAboutForm(details);
                    setShowAboutFormModal(true);
                  }}
                >
                  <Edit3 size={13} /> {filledFields.length ? 'Editar Ficha' : 'Llenar Ficha'}
                </button>
              )}
            </div>

            {filledFields.length === 0 ? (
              <div style={{ fontSize: '0.84rem', color: '#a1a1aa' }}>
                Completa tus datos opcionales (gustos, hobbies, género musical, ocupación, etc.) y elige si quieres mostrarlos al público para darte a conocer.
              </div>
            ) : (
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 210px), 1fr))',
                  gap: 10,
                }}
              >
                {filledFields.map((field) => (
                  <div
                    key={field.key}
                    style={{
                      padding: '8px 11px',
                      borderRadius: 10,
                      background: 'rgba(9,9,13,0.48)',
                      border: '1px solid rgba(255,255,255,0.08)',
                    }}
                  >
                    <div style={{ fontSize: '0.69rem', color: theme.textAccent, fontWeight: 700, textTransform: 'uppercase' }}>
                      {field.label}
                    </div>
                    <div style={{ fontSize: '0.86rem', color: '#f4f4f5', marginTop: 2, wordBreak: 'break-word' }}>
                      {details[field.key]}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })()}

      {/* Profile Section Tabs */}
      <div className="profile-tabs-row">
        {[
          { id: 'wall', label: t.profile.tabWall, icon: Edit3 },
          { id: 'gallery', label: `${t.profile.tabGallery} (${gallery.length})`, icon: ImageIcon },
          { id: 'reels', label: `${t.profile.tabReels} (${storiesReels.length})`, icon: Film },
          { id: 'music', label: `${t.profile.tabMusic} (${tracks.length})`, icon: Music },
        ].map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              type="button"
              className={`btn btn-sm ${activeTab === tab.id ? 'btn-gold' : ''}`}
              onClick={() => setActiveTab(tab.id)}
            >
              <Icon size={14} /> {tab.label}
            </button>
          );
        })}
      </div>

      {/* Tab Content */}
      {activeTab === 'wall' && (
        <div style={{ maxWidth: 860 }}>
          <PostComposer
            wallUserId={profile.id}
            placeholder={t.profile.wallPostPlaceholder}
            onCreated={(newPost) => setPosts([newPost, ...posts])}
          />
          {posts.map((p) => (
            <PostCard
              key={p.id}
              post={p}
              onOpenProfile={onOpenProfile}
              onOpenDirectChat={onOpenDirectChat}
              onUpdated={(up) => setPosts(posts.map((x) => (x.id === up.id ? up : x)))}
              onDeleted={(id) => setPosts(posts.filter((x) => x.id !== id))}
            />
          ))}
        </div>
      )}

      {activeTab === 'gallery' && (
        <div className="card" style={{ background: theme.cardBg }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
            <h3 className="font-display" style={{ margin: 0, fontSize: '1.5rem', color: theme.textAccent }}>
              GALERÍA DEL MURO
            </h3>
            {isOwner && (
              <button type="button" className="btn btn-gold btn-sm" onClick={() => setShowAddGalleryModal(true)}>
                <Plus size={14} /> Subir Foto o Video
              </button>
            )}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 210px), 1fr))', gap: 14 }}>
            {gallery.map((item) => (
              <div
                key={item.id}
                style={{
                  position: 'relative',
                  borderRadius: 14,
                  overflow: 'hidden',
                  background: '#0d0b14',
                  border: '1px solid rgba(255,255,255,0.1)',
                }}
              >
                {item.media_type === 'video' ? (
                  <video src={item.media_url} controls style={{ width: '100%', height: 200, objectFit: 'cover' }} />
                ) : (
                  <img src={item.media_url} alt={item.caption} style={{ width: '100%', height: 200, objectFit: 'cover' }} />
                )}
                <div style={{ padding: 10, fontSize: '0.84rem', color: '#e4e4e7', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.caption || 'Galería'}</span>
                  {item.visibility === 'friends' && <span className="badge badge-purple" style={{ fontSize: '0.65rem' }}><Users size={9} /> Amigos</span>}
                  {item.visibility === 'private' && <span className="badge badge-gold" style={{ fontSize: '0.65rem' }}><Lock size={9} /> Privado</span>}
                  {item.visibility === 'hidden' && <span className="badge badge-pink" style={{ fontSize: '0.65rem' }}><EyeOff size={9} /> Oculto</span>}
                </div>
                {isOwner && (
                  <div style={{ position: 'absolute', top: 8, right: 8, display: 'flex', gap: 5 }}>
                    <button
                      type="button"
                      onClick={() => setEditingGallery({ id: item.id, caption: item.caption || '', visibility: item.visibility || 'public' })}
                      style={{
                        background: 'rgba(0,0,0,0.75)',
                        border: 'none',
                        borderRadius: 9,
                        padding: 6,
                        cursor: 'pointer',
                      }}
                      title="Editar"
                    >
                      <Edit3 size={14} color="#00D9F5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteGallery(item.id)}
                      style={{
                        background: 'rgba(0,0,0,0.75)',
                        border: 'none',
                        borderRadius: 9,
                        padding: 6,
                        cursor: 'pointer',
                      }}
                      title="Eliminar"
                    >
                      <Trash2 size={14} color="#ff6ba9" />
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'reels' && (
        <div className="card" style={{ background: theme.cardBg }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 220px), 1fr))', gap: 14 }}>
            {storiesReels.map((sr) => (
              <div key={sr.id} style={{ borderRadius: 16, overflow: 'hidden', background: '#0d0b14', border: '1px solid rgba(255,255,255,0.1)' }}>
                {sr.media_type === 'video' ? (
                  <video src={sr.media_url} controls style={{ width: '100%', height: 280, objectFit: 'cover' }} />
                ) : (
                  <img src={sr.media_url} alt={sr.caption} style={{ width: '100%', height: 280, objectFit: 'cover' }} />
                )}
                <div style={{ padding: 12 }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, flexWrap: 'wrap' }}>
                    <span className="badge badge-gold">{sr.kind}</span>
                    {sr.visibility === 'friends' && (
                      <span className="badge badge-purple" style={{ fontSize: '0.68rem' }}>
                        <Users size={10} /> Amigos
                      </span>
                    )}
                    {sr.visibility === 'private' && (
                      <span className="badge badge-gold" style={{ fontSize: '0.68rem' }}>
                        <Lock size={10} /> Privado
                      </span>
                    )}
                    {sr.visibility === 'hidden' && (
                      <span className="badge badge-pink" style={{ fontSize: '0.68rem' }}>
                        <EyeOff size={10} /> Oculto
                      </span>
                    )}
                    {isOwner && (
                      <div style={{ display: 'flex', gap: 4 }}>
                        <button
                          type="button"
                          className="btn btn-sm"
                          style={{ padding: '3px 7px' }}
                          title="Editar"
                          onClick={() =>
                            setEditingReel({
                              id: sr.id,
                              kind: sr.kind,
                              caption: sr.caption || '',
                              audio_title: sr.audio_title || '',
                              visibility: sr.visibility || 'public',
                            })
                          }
                        >
                          <Edit3 size={12} color="#00D9F5" />
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm"
                          style={{ padding: '3px 7px' }}
                          title={(sr.visibility || 'public') === 'public' ? 'Ocultar' : 'Hacer público'}
                          onClick={async () => {
                            const nextVis = (sr.visibility || 'public') === 'public' ? 'hidden' : 'public';
                            const data = await api(`/api/posts/stories-reels/${sr.id}`, {
                              method: 'PUT',
                              body: JSON.stringify({ visibility: nextVis }),
                            });
                            setStoriesReels(storiesReels.map((x) => (Number(x.id) === Number(sr.id) ? data.item : x)));
                          }}
                        >
                          {(sr.visibility || 'public') === 'public' ? <EyeOff size={12} color="#FFC400" /> : <Eye size={12} color="#22c55e" />}
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm"
                          style={{ padding: '3px 7px' }}
                          title="Eliminar"
                          onClick={async () => {
                            await api(`/api/posts/stories-reels/${sr.id}`, { method: 'DELETE' });
                            setStoriesReels(storiesReels.filter((x) => Number(x.id) !== Number(sr.id)));
                          }}
                        >
                          <Trash2 size={12} color="#F32991" />
                        </button>
                      </div>
                    )}
                  </div>
                  <div style={{ fontSize: '0.86rem', marginTop: 8 }}>{sr.caption}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'music' && (
        <div className="card" style={{ background: theme.cardBg }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
            <h3 className="font-display" style={{ margin: 0, fontSize: '1.5rem', color: theme.textAccent }}>
              PLAYLIST & BEATS DEL PERFIL
            </h3>
            {isOwner && (
              <button type="button" className="btn btn-gold btn-sm" onClick={() => setShowAddTrackModal(true)}>
                <Plus size={14} /> {t.profile.addTrack}
              </button>
            )}
          </div>

          <div style={{ display: 'grid', gap: 10 }}>
            {tracks.map((tr) => (
              <div
                key={tr.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '12px 14px',
                  borderRadius: 14,
                  background: '#110f1a',
                  border: '1px solid rgba(255,255,255,0.09)',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <button type="button" className="btn btn-gold btn-sm" onClick={() => playTrack(tr, tracks)}>
                    <Play size={14} />
                  </button>
                  <div>
                    <div style={{ fontWeight: 700 }}>{tr.title}</div>
                    <div style={{ fontSize: '0.8rem', color: '#b4b2c7' }}>
                      {tr.artist} • <span className="font-mono-beat" style={{ color: '#00f0ff' }}>{tr.bpm} BPM</span>
                    </div>
                  </div>
                </div>
                {isOwner && (
                  <button type="button" className="btn btn-sm" onClick={() => deleteTrack(tr.id)}>
                    <Trash2 size={14} color="#ff6ba9" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Modal: 1-Click Theme Studio */}
      {isOwner && showThemeModal && (
        <div className="modal-backdrop" onClick={() => setShowThemeModal(false)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()} style={{ display: 'grid', gap: 16 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 className="font-graffiti" style={{ margin: 0, color: '#ffd100', fontSize: '1.3rem' }}>
                ESTILO DEL MURO (1 CLIC)
              </h3>
              <button type="button" className="btn btn-sm" onClick={() => setShowThemeModal(false)}>
                <X size={15} />
              </button>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 10 }}>
              {ONE_CLICK_THEMES.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  className="btn"
                  onClick={() => applyOneClickTheme(preset)}
                  style={{
                    borderColor: theme.id === preset.id ? preset.accent : undefined,
                    background: preset.bgGradient,
                    justifyContent: 'flex-start',
                  }}
                >
                  <span style={{ width: 14, height: 14, borderRadius: '50%', background: preset.accent }} />
                  {preset.name}
                </button>
              ))}
            </div>
            <label style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: '0.9rem' }}>
              Color personalizado:
              <input
                type="color"
                value={customColor}
                onChange={(e) => applyCustomAccent(e.target.value)}
                style={{ width: 42, height: 34, border: 'none', background: 'transparent', cursor: 'pointer' }}
              />
            </label>
          </div>
        </div>
      )}

      {/* Modal: Edit Profile Bio & Account Status */}
      {isOwner && showEditBioModal && (
        <div
          className="modal-backdrop"
          onClick={() => {
            setShowEditBioModal(false);
            setAccountActionMode('');
            setAccountActionSecret('');
            setAccountActionError('');
          }}
        >
          <form onSubmit={saveBio} className="modal-box" onClick={(e) => e.stopPropagation()} style={{ display: 'grid', gap: 12, maxHeight: '90dvh', overflowY: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 className="font-display" style={{ margin: 0, fontSize: '1.6rem', color: '#ffd100' }}>
                EDITAR PERFIL MC
              </h3>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  setShowEditBioModal(false);
                  setAccountActionMode('');
                  setAccountActionSecret('');
                  setAccountActionError('');
                }}
              >
                <X size={15} />
              </button>
            </div>
            <input
              className="input"
              value={bioForm.display_name}
              onChange={(e) => setBioForm({ ...bioForm, display_name: e.target.value })}
              placeholder="Nombre artístico"
            />
            <input
              className="input"
              value={bioForm.mc_alias}
              onChange={(e) => setBioForm({ ...bioForm, mc_alias: e.target.value })}
              placeholder="Alias MC / Crew"
            />
            <input
              className="input"
              value={bioForm.location}
              onChange={(e) => setBioForm({ ...bioForm, location: e.target.value })}
              placeholder="Ciudad / Barrio"
            />
            <textarea
              className="textarea"
              rows={3}
              value={bioForm.bio}
              onChange={(e) => setBioForm({ ...bioForm, bio: e.target.value })}
              placeholder="Acerca de mí..."
            />
            <button type="submit" className="btn btn-gold">
              Guardar Cambios
            </button>

            <div style={{ marginTop: 8, paddingTop: 14, borderTop: '1px solid rgba(255,255,255,0.1)', display: 'grid', gap: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: '#fca5a5', fontSize: '0.82rem', fontWeight: 700 }}>
                <ShieldAlert size={15} color="#f87171" /> ADMINISTRAR CUENTA
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-sm"
                  style={{ borderColor: 'rgba(255,196,0,0.45)', color: '#FFC400' }}
                  onClick={() => {
                    setAccountActionMode(accountActionMode === 'deactivate' ? '' : 'deactivate');
                    setAccountActionSecret('');
                    setAccountActionError('');
                  }}
                >
                  <EyeOff size={13} /> Desactivar cuenta
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  style={{ borderColor: 'rgba(239,68,68,0.55)', color: '#f87171' }}
                  onClick={() => {
                    setAccountActionMode(accountActionMode === 'delete' ? '' : 'delete');
                    setAccountActionSecret('');
                    setAccountActionError('');
                  }}
                >
                  <Trash2 size={13} /> Eliminar cuenta
                </button>
              </div>

              {accountActionMode && (
                <div
                  style={{
                    background: accountActionMode === 'delete' ? 'rgba(239,68,68,0.12)' : 'rgba(255,196,0,0.1)',
                    border: `1px solid ${accountActionMode === 'delete' ? 'rgba(239,68,68,0.45)' : 'rgba(255,196,0,0.4)'}`,
                    borderRadius: 12,
                    padding: 12,
                    display: 'grid',
                    gap: 8,
                  }}
                >
                  <div style={{ fontSize: '0.8rem', color: '#e4e4e7' }}>
                    {accountActionMode === 'delete'
                      ? 'Esta acción es PERMANENTE: borrará tu perfil, muro, mensajes, reels y archivos.'
                      : 'Tu perfil quedará oculto para todos hasta que vuelvas a iniciar sesión y lo reactives.'}
                  </div>
                  {accountActionError && (
                    <div style={{ fontSize: '0.8rem', color: '#fca5a5' }}>{accountActionError}</div>
                  )}
                  <input
                    type={me.has_password ? 'password' : 'text'}
                    className="input"
                    value={accountActionSecret}
                    onChange={(e) => setAccountActionSecret(e.target.value)}
                    placeholder={
                      me.has_password
                        ? 'Ingresa tu contraseña para confirmar'
                        : `Escribe ${accountActionMode === 'delete' ? 'ELIMINAR' : 'DESACTIVAR'} para confirmar`
                    }
                  />
                  <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => {
                        setAccountActionMode('');
                        setAccountActionSecret('');
                        setAccountActionError('');
                      }}
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm"
                      disabled={accountActionBusy || !accountActionSecret.trim()}
                      style={{
                        background: accountActionMode === 'delete' ? '#dc2626' : '#d97706',
                        color: '#ffffff',
                        border: 'none',
                      }}
                      onClick={executeAccountAction}
                    >
                      {accountActionBusy
                        ? 'Procesando...'
                        : accountActionMode === 'delete'
                          ? 'Confirmar Eliminación'
                          : 'Confirmar Desactivación'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </form>
        </div>
      )}

      {/* Modal: Personal Info Form (Optional fields, opt-in public visibility) */}
      {isOwner && showAboutFormModal && (
        <div className="modal-backdrop" onClick={() => setShowAboutFormModal(false)}>
          <form
            onSubmit={saveAboutDetails}
            className="modal-box"
            onClick={(e) => e.stopPropagation()}
            style={{ display: 'grid', gap: 11, maxHeight: '90dvh', overflowY: 'auto' }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 className="font-display" style={{ margin: 0, fontSize: '1.4rem', color: '#00D9F5' }}>
                FICHA PERSONAL DEL MURO
              </h3>
              <button type="button" className="btn btn-sm" onClick={() => setShowAboutFormModal(false)}>
                <X size={15} />
              </button>
            </div>
            <p style={{ margin: 0, fontSize: '0.8rem', color: '#a1a1aa' }}>
              Todos los campos son opcionales. Lo que llenes aparecerá ordenado en tu muro.
            </p>

            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                padding: '10px 12px',
                borderRadius: 10,
                background: aboutForm.is_public ? 'rgba(34,197,94,0.12)' : 'rgba(255,255,255,0.04)',
                border: `1px solid ${aboutForm.is_public ? 'rgba(34,197,94,0.45)' : 'rgba(255,255,255,0.12)'}`,
                cursor: 'pointer',
                fontSize: '0.86rem',
              }}
            >
              <input
                type="checkbox"
                checked={Boolean(aboutForm.is_public)}
                onChange={(e) => setAboutForm({ ...aboutForm, is_public: e.target.checked })}
              />
              <span>
                <strong>Permitir que el público vea mi ficha en el muro</strong>
                <div style={{ fontSize: '0.74rem', color: '#a1a1aa' }}>
                  Si está desmarcada, solo tú podrás ver estos datos.
                </div>
              </span>
            </label>

            {ABOUT_DETAIL_FIELDS.map((field) => (
              <div key={field.key} style={{ display: 'grid', gap: 4 }}>
                <label style={{ fontSize: '0.76rem', color: '#FFC400', fontWeight: 600 }}>{field.label}</label>
                <input
                  className="input"
                  value={aboutForm[field.key] || ''}
                  onChange={(e) => setAboutForm({ ...aboutForm, [field.key]: e.target.value })}
                  placeholder={field.placeholder}
                  maxLength={160}
                />
              </div>
            ))}

            <button type="submit" className="btn btn-gold" style={{ marginTop: 4 }}>
              Guardar Ficha Personal
            </button>
          </form>
        </div>
      )}

      {/* Modal: Upload Track */}
      {isOwner && showAddTrackModal && (
        <div className="modal-backdrop" onClick={() => setShowAddTrackModal(false)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()} style={{ display: 'grid', gap: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 className="font-display" style={{ margin: 0, fontSize: '1.6rem', color: '#ffd100' }}>
                SUBIR BEAT / CANCIÓN AL MURO
              </h3>
              <button type="button" className="btn btn-sm" onClick={() => setShowAddTrackModal(false)}>
                <X size={15} />
              </button>
            </div>
            <input
              className="input"
              value={trackTitle}
              onChange={(e) => setTrackTitle(e.target.value)}
              placeholder="Título del beat o canción..."
            />
            <input
              className="input"
              type="number"
              value={trackBpm}
              onChange={(e) => setTrackBpm(e.target.value)}
              placeholder="BPM (ej: 90)"
            />
            <input ref={trackFileRef} type="file" accept="audio/*" hidden onChange={handleUploadTrack} />
            <button type="button" className="btn btn-gold" onClick={() => trackFileRef.current?.click()}>
              <Plus size={15} /> Elegir archivo de Audio (MP3/WAV/OGG)
            </button>
          </div>
        </div>
      )}

      {/* Modal: Upload Gallery */}
      {isOwner && showAddGalleryModal && (
        <div className="modal-backdrop" onClick={() => setShowAddGalleryModal(false)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()} style={{ display: 'grid', gap: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 className="font-display" style={{ margin: 0, fontSize: '1.6rem', color: '#00f0ff' }}>
                AGREGAR A GALERÍA
              </h3>
              <button type="button" className="btn btn-sm" onClick={() => setShowAddGalleryModal(false)}>
                <X size={15} />
              </button>
            </div>
            <input
              className="input"
              value={galleryCaption}
              onChange={(e) => setGalleryCaption(e.target.value)}
              placeholder="Descripción de la foto o video..."
            />
            <select className="select" value={galleryVisibility} onChange={(e) => setGalleryVisibility(e.target.value)}>
              <option value="public">Pública (Todos)</option>
              <option value="friends">Solo amigos (A quienes sigo)</option>
              <option value="private">Privada (Solo yo)</option>
              <option value="hidden">Oculta</option>
            </select>
            <input ref={galleryFileRef} type="file" accept="image/*,video/*" hidden onChange={handleUploadGallery} />
            <input ref={galleryCamPhotoRef} type="file" accept="image/*" capture="environment" hidden onChange={handleUploadGallery} />
            <input ref={galleryCamVideoRef} type="file" accept="video/*" capture="environment" hidden onChange={handleUploadGallery} />
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button type="button" className="btn btn-cyan btn-sm" onClick={() => galleryFileRef.current?.click()}>
                <Plus size={15} /> Galería
              </button>
              <button type="button" className="btn btn-sm" onClick={() => galleryCamPhotoRef.current?.click()}>
                <Camera size={14} color="#22c55e" /> Tomar Foto
              </button>
              <button type="button" className="btn btn-sm" onClick={() => galleryCamVideoRef.current?.click()}>
                <Video size={14} color="#F32991" /> Grabar Video
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Edit Gallery Item */}
      {isOwner && editingGallery && (
        <div className="modal-backdrop" onClick={() => setEditingGallery(null)}>
          <form onSubmit={saveEditGallery} className="modal-box" onClick={(e) => e.stopPropagation()} style={{ display: 'grid', gap: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 className="font-display" style={{ margin: 0, fontSize: '1.35rem', color: '#00D9F5' }}>EDITAR GALERÍA</h3>
              <button type="button" className="btn btn-sm" onClick={() => setEditingGallery(null)}><X size={15} /></button>
            </div>
            <input
              className="input"
              value={editingGallery.caption}
              onChange={(e) => setEditingGallery({ ...editingGallery, caption: e.target.value })}
              placeholder="Descripción..."
            />
            <select
              className="select"
              value={editingGallery.visibility}
              onChange={(e) => setEditingGallery({ ...editingGallery, visibility: e.target.value })}
            >
              <option value="public">Pública (Todos)</option>
              <option value="friends">Solo amigos (A quienes sigo)</option>
              <option value="private">Privada (Solo yo)</option>
              <option value="hidden">Oculta</option>
            </select>
            <button type="submit" className="btn btn-gold">Guardar Cambios</button>
          </form>
        </div>
      )}

      {/* Modal: Edit Reel/Story from Profile */}
      {isOwner && editingReel && (
        <div className="modal-backdrop" onClick={() => setEditingReel(null)}>
          <form onSubmit={saveEditReel} className="modal-box" onClick={(e) => e.stopPropagation()} style={{ display: 'grid', gap: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 className="font-display" style={{ margin: 0, fontSize: '1.35rem', color: '#00D9F5' }}>EDITAR REEL / HISTORIA</h3>
              <button type="button" className="btn btn-sm" onClick={() => setEditingReel(null)}><X size={15} /></button>
            </div>
            <input
              className="input"
              value={editingReel.caption}
              onChange={(e) => setEditingReel({ ...editingReel, caption: e.target.value })}
              placeholder="Descripción..."
            />
            <input
              className="input"
              value={editingReel.audio_title}
              onChange={(e) => setEditingReel({ ...editingReel, audio_title: e.target.value })}
              placeholder="Beat / canción usada (opcional)"
            />
            <select
              className="select"
              value={editingReel.visibility}
              onChange={(e) => setEditingReel({ ...editingReel, visibility: e.target.value })}
            >
              <option value="public">Público (Todos)</option>
              <option value="friends">Solo amigos (A quienes sigo)</option>
              <option value="private">Privado (Solo yo)</option>
              <option value="hidden">Oculto</option>
            </select>
            <button type="submit" className="btn btn-gold">Guardar Cambios</button>
          </form>
        </div>
      )}
    </div>
  );
}
