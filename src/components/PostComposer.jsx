import React, { useRef, useState } from 'react';
import { Camera, FileAudio, Globe, Image, Link2, Lock, Mic, Plus, Send, Users, Video, X } from 'lucide-react';
import { api } from '../api';
import { useAuth } from '../context/AuthContext';
import { useLang } from '../context/LangContext';

export default function PostComposer({ wallUserId = null, groupId = null, pageId = null, placeholder, onCreated }) {
  const { user } = useAuth();
  const { t } = useLang();

  const [openModal, setOpenModal] = useState(false);
  const [content, setContent] = useState('');
  const [file, setFile] = useState(null);
  const [showLinkInput, setShowLinkInput] = useState(false);
  const [linkUrl, setLinkUrl] = useState('');
  const [linkTitle, setLinkTitle] = useState('');
  const [visibility, setVisibility] = useState('public');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const fileRef = useRef(null);
  const cameraPhotoRef = useRef(null);
  const cameraVideoRef = useRef(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!content.trim() && !file && !linkUrl.trim()) return;
    setSubmitting(true);
    setError('');
    try {
      const fd = new FormData();
      fd.append('content', content);
      if (wallUserId) fd.append('wall_user_id', String(wallUserId));
      if (groupId) fd.append('group_id', String(groupId));
      if (pageId) fd.append('page_id', String(pageId));
      fd.append('visibility', visibility);
      if (linkUrl.trim()) {
        fd.append('link_url', linkUrl.trim());
        if (linkTitle.trim()) fd.append('link_title', linkTitle.trim());
      }
      if (file) fd.append('file', file);

      const data = await api('/api/posts', { method: 'POST', body: fd });
      setContent('');
      setFile(null);
      setLinkUrl('');
      setLinkTitle('');
      setVisibility('public');
      setShowLinkInput(false);
      setOpenModal(false);
      onCreated?.(data.post);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      {/* Street-Editorial Composer Trigger Bar */}
      <div className="card composer-trigger" onClick={() => setOpenModal(true)}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 11, flex: 1, minWidth: 0 }}>
          <img
            src={user.avatar_url}
            alt={user.display_name}
            style={{
              width: 42,
              height: 42,
              borderRadius: 12,
              objectFit: 'cover',
              border: '2px solid #FFC400',
              boxShadow: '0 0 10px rgba(139,32,255,0.35)',
              flexShrink: 0,
            }}
          />
          <div style={{ color: '#A9A6BA', fontSize: '0.9rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {placeholder || t.feed.composerPlaceholder}
          </div>
        </div>
        <button type="button" className="btn btn-gold btn-sm">
          <Plus size={14} strokeWidth={2.5} /> Crear Post
        </button>
      </div>

      {/* Dedicated Publish Modal */}
      {openModal && (
        <div className="modal-backdrop" onClick={() => setOpenModal(false)}>
          <form className="modal-box" onSubmit={handleSubmit} onClick={(e) => e.stopPropagation()} style={{ display: 'grid', gap: 14 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 className="font-graffiti" style={{ margin: 0, fontSize: '1.35rem', color: '#FFC400', textShadow: '1.5px 1.5px 0 #8B20FF' }}>
                <Mic size={18} style={{ verticalAlign: 'middle', marginRight: 6 }} />
                NUEVA PUBLICACIÓN
              </h3>
              <button type="button" className="btn btn-sm" onClick={() => setOpenModal(false)}>
                <X size={15} />
              </button>
            </div>

            <textarea
              className="textarea"
              rows={4}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder={placeholder || t.feed.composerPlaceholder}
              autoFocus
            />

            {showLinkInput && (
              <div style={{ display: 'grid', gap: 10 }}>
                <input
                  className="input"
                  placeholder="URL del link (YouTube, Spotify, noticia, etc.)"
                  value={linkUrl}
                  onChange={(e) => setLinkUrl(e.target.value)}
                />
                <input
                  className="input"
                  placeholder="Título del enlace (opcional)"
                  value={linkTitle}
                  onChange={(e) => setLinkTitle(e.target.value)}
                />
              </div>
            )}

            {file && (
              <div
                style={{
                  padding: '9px 12px',
                  borderRadius: 12,
                  background: 'rgba(0, 217, 245, 0.1)',
                  border: '1px solid rgba(0, 217, 245, 0.35)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  fontSize: '0.84rem',
                }}
              >
                <span>📎 {file.name} ({Math.round(file.size / 1024)} KB)</span>
                <button type="button" className="btn btn-sm" onClick={() => setFile(null)}>
                  <X size={13} />
                </button>
              </div>
            )}

            {error && <div style={{ color: '#FF78BE', fontSize: '0.85rem' }}>{error}</div>}

            {!groupId && !pageId && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <span style={{ fontSize: '0.78rem', color: '#A9A6BA', display: 'flex', alignItems: 'center', gap: 4 }}>
                  {visibility === 'public' ? (
                    <Globe size={13} color="#00D9F5" />
                  ) : visibility === 'friends' ? (
                    <Users size={13} color="#A970FF" />
                  ) : (
                    <Lock size={13} color="#FFC400" />
                  )}
                  Visibilidad:
                </span>
                <select
                  className="select"
                  style={{ width: 'auto', padding: '5px 10px', fontSize: '0.8rem' }}
                  value={visibility}
                  onChange={(e) => setVisibility(e.target.value)}
                >
                  <option value="public">Pública (Todos)</option>
                  <option value="friends">Solo amigos (A quienes sigo)</option>
                  <option value="private">Privada (Solo yo)</option>
                  <option value="hidden">Oculta</option>
                </select>
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <input
                  ref={fileRef}
                  type="file"
                  accept="audio/*,image/*,video/*"
                  hidden
                  onChange={(e) => setFile(e.target.files?.[0] || null)}
                />
                <input
                  ref={cameraPhotoRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  hidden
                  onChange={(e) => setFile(e.target.files?.[0] || null)}
                />
                <input
                  ref={cameraVideoRef}
                  type="file"
                  accept="video/*"
                  capture="environment"
                  hidden
                  onChange={(e) => setFile(e.target.files?.[0] || null)}
                />
                <button type="button" className="btn btn-sm" onClick={() => fileRef.current?.click()}>
                  <Image size={14} color="#00D9F5" /> <FileAudio size={14} color="#FFC400" />
                  {t.feed.addMedia}
                </button>
                <button type="button" className="btn btn-sm" onClick={() => cameraPhotoRef.current?.click()} title="Tomar foto">
                  <Camera size={14} color="#22c55e" /> Foto
                </button>
                <button type="button" className="btn btn-sm" onClick={() => cameraVideoRef.current?.click()} title="Grabar video">
                  <Video size={14} color="#F32991" /> Video
                </button>
                <button
                  type="button"
                  className={`btn btn-sm ${showLinkInput ? 'btn-cyan' : ''}`}
                  onClick={() => setShowLinkInput(!showLinkInput)}
                >
                  <Link2 size={14} /> {t.feed.addLink}
                </button>
              </div>

              <button type="submit" className="btn btn-gold" disabled={submitting}>
                <Send size={15} /> {submitting ? '...' : t.feed.publishBtn}
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
