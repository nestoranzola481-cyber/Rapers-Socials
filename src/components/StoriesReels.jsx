import React, { useEffect, useRef, useState } from 'react';
import { Camera, Edit3, Eye, EyeOff, Flame, Lock, Plus, Sparkles, Trash2, Video, X } from 'lucide-react';
import { api } from '../api';
import { useAuth } from '../context/AuthContext';
import UserCoverBanner from './UserCoverBanner';

export default function StoriesReels({ onOpenProfile }) {
  const { user } = useAuth();
  const [items, setItems] = useState([]);
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [kind, setKind] = useState('reel');
  const [caption, setCaption] = useState('');
  const [audioTitle, setAudioTitle] = useState('');
  const [visibility, setVisibility] = useState('public');
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [selectedStory, setSelectedStory] = useState(null);

  const [editingItem, setEditingItem] = useState(null);
  const [editCaption, setEditCaption] = useState('');
  const [editAudioTitle, setEditAudioTitle] = useState('');
  const [editVisibility, setEditVisibility] = useState('public');
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);

  const fileRef = useRef(null);
  const cameraPhotoRef = useRef(null);
  const cameraVideoRef = useRef(null);

  const load = async () => {
    const data = await api('/api/posts/stories-reels');
    setItems(data.items || []);
  };

  useEffect(() => {
    load();
  }, []);

  const handleUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setUploadError('');
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('kind', kind);
      fd.append('caption', caption);
      fd.append('audio_title', audioTitle);
      fd.append('visibility', visibility);
      const data = await api('/api/posts/stories-reels', { method: 'POST', body: fd });
      setItems([data.item, ...items]);
      setCaption('');
      setAudioTitle('');
      setVisibility('public');
      setShowUploadModal(false);
    } catch (err) {
      setUploadError(err.message || 'Error al subir archivo');
    } finally {
      setUploading(false);
    }
  };

  const likeItem = async (id) => {
    const data = await api(`/api/posts/stories-reels/${id}/like`, { method: 'POST' });
    setItems(items.map((it) => (it.id === id ? { ...it, likes_count: data.likes_count } : it)));
  };

  const openEditModal = (it) => {
    setEditingItem(it);
    setEditCaption(it.caption || '');
    setEditAudioTitle(it.audio_title || '');
    setEditVisibility(it.visibility || 'public');
  };

  const saveEdit = async (e) => {
    e.preventDefault();
    if (!editingItem) return;
    const data = await api(`/api/posts/stories-reels/${editingItem.id}`, {
      method: 'PUT',
      body: JSON.stringify({
        caption: editCaption,
        audio_title: editAudioTitle,
        visibility: editVisibility,
      }),
    });
    setItems(items.map((it) => (it.id === editingItem.id ? data.item : it)));
    if (selectedStory?.id === editingItem.id) setSelectedStory(data.item);
    setEditingItem(null);
  };

  const toggleVisibility = async (it) => {
    const nextVis = (it.visibility || 'public') === 'public' ? 'hidden' : 'public';
    const data = await api(`/api/posts/stories-reels/${it.id}`, {
      method: 'PUT',
      body: JSON.stringify({
        caption: it.caption || '',
        audio_title: it.audio_title || '',
        visibility: nextVis,
      }),
    });
    setItems(items.map((x) => (x.id === it.id ? data.item : x)));
    if (selectedStory?.id === it.id) setSelectedStory(data.item);
  };

  const deleteItem = async (id) => {
    await api(`/api/posts/stories-reels/${id}`, { method: 'DELETE' });
    setItems(items.filter((it) => it.id !== id));
    if (selectedStory?.id === id) setSelectedStory(null);
    setConfirmDeleteId(null);
  };

  const stories = items.filter((i) => i.kind === 'story');
  const reels = items.filter((i) => i.kind === 'reel');

  const renderVisBadge = (vis) => {
    if (vis === 'private') {
      return (
        <span className="badge badge-gold" style={{ fontSize: '0.68rem' }}>
          <Lock size={10} /> Privado
        </span>
      );
    }
    if (vis === 'hidden') {
      return (
        <span className="badge badge-pink" style={{ fontSize: '0.68rem' }}>
          <EyeOff size={10} /> Oculto
        </span>
      );
    }
    return null;
  };

  return (
    <div style={{ display: 'grid', gap: 14 }}>
      <UserCoverBanner
        title="HISTORIAS & REELS"
        subtitle="Freestyles y momentos del estudio."
        badge="🎬 REELS & 24H"
        rightSlot={
          <button type="button" className="btn btn-gold btn-sm" onClick={() => setShowUploadModal(true)}>
            <Plus size={15} /> Subir Reel / Historia
          </button>
        }
      />

      {/* Stories Strip */}
      <div className="card">
        <div className="font-label" style={{ fontSize: '0.74rem', color: '#FFC400', marginBottom: 10 }}>
          <Sparkles size={14} style={{ verticalAlign: 'middle', marginRight: 5 }} /> HISTORIAS (24H)
        </div>
        {stories.length === 0 ? (
          <div style={{ fontSize: '0.84rem', color: '#A9A6BA' }}>No hay historias aún. ¡Sube la primera!</div>
        ) : (
          <div style={{ display: 'flex', gap: 12, overflowX: 'auto', paddingBottom: 4 }}>
            {stories.map((st) => (
              <div
                key={st.id}
                onClick={() => setSelectedStory(st)}
                style={{ width: 104, flexShrink: 0, cursor: 'pointer', textAlign: 'center', position: 'relative' }}
              >
                <div
                  style={{
                    padding: 2.5,
                    borderRadius: 17,
                    background:
                      (st.visibility || 'public') === 'public'
                        ? 'linear-gradient(135deg, #FFC400, #8B20FF, #00D9F5)'
                        : 'rgba(243, 41, 145, 0.5)',
                  }}
                >
                  {st.media_type === 'video' ? (
                    <video
                      src={st.media_url}
                      muted
                      style={{ width: '100%', height: 136, objectFit: 'cover', borderRadius: 15, display: 'block' }}
                    />
                  ) : (
                    <img
                      src={st.media_url}
                      alt={st.caption}
                      style={{ width: '100%', height: 136, objectFit: 'cover', borderRadius: 15, display: 'block' }}
                    />
                  )}
                </div>
                <div style={{ fontSize: '0.78rem', fontWeight: 600, marginTop: 5 }}>{st.display_name}</div>
                {renderVisBadge(st.visibility)}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Reels Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 240px), 1fr))', gap: 14 }}>
        {reels.map((rl) => {
          const isMine = rl.user_id === user?.id;
          return (
            <div key={rl.id} className="card" style={{ padding: 0, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
              {rl.media_type === 'video' ? (
                <video src={rl.media_url} controls style={{ width: '100%', height: 310, objectFit: 'cover', background: '#000' }} />
              ) : (
                <img src={rl.media_url} alt={rl.caption} style={{ width: '100%', height: 310, objectFit: 'cover' }} />
              )}
              <div style={{ padding: 12 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, marginBottom: 6 }}>
                  <div
                    style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', minWidth: 0 }}
                    onClick={() => onOpenProfile?.(rl.user_id)}
                  >
                    <img src={rl.avatar_url} alt={rl.display_name} style={{ width: 28, height: 28, borderRadius: 8 }} />
                    <span style={{ fontWeight: 700, fontSize: '0.9rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {rl.display_name}
                    </span>
                  </div>
                  {renderVisBadge(rl.visibility)}
                </div>
                <p style={{ margin: '0 0 8px 0', fontSize: '0.86rem', color: '#e4e4e7' }}>{rl.caption}</p>
                {rl.audio_title && <div style={{ fontSize: '0.75rem', color: '#00D9F5', marginBottom: 8 }}>🎵 {rl.audio_title}</div>}

                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, flexWrap: 'wrap' }}>
                  <button type="button" className="btn btn-sm" onClick={() => likeItem(rl.id)}>
                    <Flame size={14} color="#FFC400" /> {rl.likes_count}
                  </button>

                  {isMine && (
                    <div style={{ display: 'flex', gap: 5 }}>
                      <button type="button" className="btn btn-sm" onClick={() => openEditModal(rl)} title="Editar reel">
                        <Edit3 size={13} color="#00D9F5" />
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => toggleVisibility(rl)}
                        title={(rl.visibility || 'public') === 'public' ? 'Ocultar reel' : 'Hacer público'}
                      >
                        {(rl.visibility || 'public') === 'public' ? <EyeOff size={13} color="#FFC400" /> : <Eye size={13} color="#22c55e" />}
                      </button>
                      {confirmDeleteId === rl.id ? (
                        <>
                          <button type="button" className="btn btn-sm btn-red" onClick={() => deleteItem(rl.id)}>
                            Borrar
                          </button>
                          <button type="button" className="btn btn-sm" onClick={() => setConfirmDeleteId(null)}>
                            No
                          </button>
                        </>
                      ) : (
                        <button type="button" className="btn btn-sm" onClick={() => setConfirmDeleteId(rl.id)} title="Eliminar reel">
                          <Trash2 size={13} color="#F32991" />
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Upload Modal */}
      {showUploadModal && (
        <div className="modal-backdrop" onClick={() => setShowUploadModal(false)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()} style={{ display: 'grid', gap: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 className="font-display" style={{ margin: 0, color: '#F32991', fontSize: '1.35rem' }}>
                SUBIR HISTORIA O REEL
              </h3>
              <button type="button" className="btn btn-sm" onClick={() => setShowUploadModal(false)}>
                <X size={15} />
              </button>
            </div>
            <select className="select" value={kind} onChange={(e) => setKind(e.target.value)}>
              <option value="reel">Reel Vertical</option>
              <option value="story">Historia 24h</option>
            </select>
            <input
              className="input"
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="Título o descripción del freestyle..."
            />
            <input
              className="input"
              value={audioTitle}
              onChange={(e) => setAudioTitle(e.target.value)}
              placeholder="Beat / canción usada (opcional)"
            />
            <select className="select" value={visibility} onChange={(e) => setVisibility(e.target.value)}>
              <option value="public">Público (Todos)</option>
              <option value="private">Privado (Solo yo)</option>
              <option value="hidden">Oculto</option>
            </select>
            {uploadError && (
              <div style={{ color: '#FF78BE', fontSize: '0.82rem' }}>{uploadError}</div>
            )}
            <input ref={fileRef} type="file" accept="image/*,video/*" hidden onChange={handleUpload} />
            <input ref={cameraPhotoRef} type="file" accept="image/*" capture="environment" hidden onChange={handleUpload} />
            <input ref={cameraVideoRef} type="file" accept="video/*" capture="environment" hidden onChange={handleUpload} />
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button type="button" className="btn btn-gold btn-sm" disabled={uploading} onClick={() => fileRef.current?.click()}>
                <Plus size={15} /> {uploading ? 'Subiendo...' : 'Galería'}
              </button>
              <button type="button" className="btn btn-sm" disabled={uploading} onClick={() => cameraPhotoRef.current?.click()}>
                <Camera size={14} color="#22c55e" /> Tomar Foto
              </button>
              <button type="button" className="btn btn-sm" disabled={uploading} onClick={() => cameraVideoRef.current?.click()}>
                <Video size={14} color="#F32991" /> Grabar Video
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Reel / Story Modal */}
      {editingItem && (
        <div className="modal-backdrop" onClick={() => setEditingItem(null)}>
          <form
            className="modal-box"
            onSubmit={saveEdit}
            onClick={(e) => e.stopPropagation()}
            style={{ display: 'grid', gap: 12 }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 className="font-display" style={{ margin: 0, color: '#00D9F5', fontSize: '1.3rem' }}>
                EDITAR {editingItem.kind === 'story' ? 'HISTORIA' : 'REEL'}
              </h3>
              <button type="button" className="btn btn-sm" onClick={() => setEditingItem(null)}>
                <X size={15} />
              </button>
            </div>
            <input
              className="input"
              value={editCaption}
              onChange={(e) => setEditCaption(e.target.value)}
              placeholder="Descripción..."
            />
            <input
              className="input"
              value={editAudioTitle}
              onChange={(e) => setEditAudioTitle(e.target.value)}
              placeholder="Beat / canción usada (opcional)"
            />
            <select className="select" value={editVisibility} onChange={(e) => setEditVisibility(e.target.value)}>
              <option value="public">Público (Todos pueden verlo)</option>
              <option value="private">Privado (Solo yo)</option>
              <option value="hidden">Oculto</option>
            </select>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button type="button" className="btn btn-sm" onClick={() => setEditingItem(null)}>
                Cancelar
              </button>
              <button type="submit" className="btn btn-gold btn-sm">
                Guardar cambios
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Story Viewer Modal */}
      {selectedStory && (
        <div className="modal-backdrop" onClick={() => setSelectedStory(null)}>
          <div className="modal-box" style={{ maxWidth: 420, padding: 14 }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, gap: 8 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <strong>{selectedStory.display_name}</strong>
                {renderVisBadge(selectedStory.visibility)}
              </div>
              <div style={{ display: 'flex', gap: 5 }}>
                {selectedStory.user_id === user?.id && (
                  <>
                    <button type="button" className="btn btn-sm" onClick={() => openEditModal(selectedStory)} title="Editar historia">
                      <Edit3 size={14} color="#00D9F5" />
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => toggleVisibility(selectedStory)}
                      title={(selectedStory.visibility || 'public') === 'public' ? 'Ocultar' : 'Hacer pública'}
                    >
                      {(selectedStory.visibility || 'public') === 'public' ? <EyeOff size={14} color="#FFC400" /> : <Eye size={14} color="#22c55e" />}
                    </button>
                    <button type="button" className="btn btn-sm" onClick={() => deleteItem(selectedStory.id)} title="Eliminar historia">
                      <Trash2 size={14} color="#F32991" />
                    </button>
                  </>
                )}
                <button type="button" className="btn btn-sm" onClick={() => setSelectedStory(null)}>
                  <X size={15} />
                </button>
              </div>
            </div>
            {selectedStory.media_type === 'video' ? (
              <video src={selectedStory.media_url} controls autoPlay style={{ width: '100%', borderRadius: 12 }} />
            ) : (
              <img src={selectedStory.media_url} alt="" style={{ width: '100%', borderRadius: 12 }} />
            )}
            <p style={{ margin: '10px 0 0 0', fontSize: '0.9rem' }}>{selectedStory.caption}</p>
          </div>
        </div>
      )}
    </div>
  );
}
