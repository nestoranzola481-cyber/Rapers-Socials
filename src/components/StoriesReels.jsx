import React, { useEffect, useRef, useState } from 'react';
import { Flame, Plus, Sparkles, X } from 'lucide-react';
import { api } from '../api';
import UserCoverBanner from './UserCoverBanner';

export default function StoriesReels({ onOpenProfile }) {
  const [items, setItems] = useState([]);
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [kind, setKind] = useState('reel');
  const [caption, setCaption] = useState('');
  const [audioTitle, setAudioTitle] = useState('');
  const [selectedStory, setSelectedStory] = useState(null);
  const fileRef = useRef(null);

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
    const fd = new FormData();
    fd.append('file', file);
    fd.append('kind', kind);
    fd.append('caption', caption);
    fd.append('audio_title', audioTitle);
    const data = await api('/api/posts/stories-reels', { method: 'POST', body: fd });
    setItems([data.item, ...items]);
    setCaption('');
    setAudioTitle('');
    setShowUploadModal(false);
  };

  const likeItem = async (id) => {
    const data = await api(`/api/posts/stories-reels/${id}/like`, { method: 'POST' });
    setItems(items.map((it) => (it.id === id ? { ...it, likes_count: data.likes_count } : it)));
  };

  const stories = items.filter((i) => i.kind === 'story');
  const reels = items.filter((i) => i.kind === 'reel');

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
                style={{ width: 104, flexShrink: 0, cursor: 'pointer', textAlign: 'center' }}
              >
                <div
                  style={{
                    padding: 2.5,
                    borderRadius: 17,
                    background: 'linear-gradient(135deg, #FFC400, #8B20FF, #00D9F5)',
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
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Reels Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 240px), 1fr))', gap: 14 }}>
        {reels.map((rl) => (
          <div key={rl.id} className="card" style={{ padding: 0, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
            {rl.media_type === 'video' ? (
              <video src={rl.media_url} controls style={{ width: '100%', height: 310, objectFit: 'cover', background: '#000' }} />
            ) : (
              <img src={rl.media_url} alt={rl.caption} style={{ width: '100%', height: 310, objectFit: 'cover' }} />
            )}
            <div style={{ padding: 12 }}>
              <div
                style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', marginBottom: 6 }}
                onClick={() => onOpenProfile?.(rl.user_id)}
              >
                <img src={rl.avatar_url} alt={rl.display_name} style={{ width: 28, height: 28, borderRadius: 8 }} />
                <span style={{ fontWeight: 700, fontSize: '0.9rem' }}>{rl.display_name}</span>
              </div>
              <p style={{ margin: '0 0 8px 0', fontSize: '0.86rem', color: '#e4e4e7' }}>{rl.caption}</p>
              {rl.audio_title && <div style={{ fontSize: '0.75rem', color: '#00D9F5', marginBottom: 8 }}>🎵 {rl.audio_title}</div>}
              <button type="button" className="btn btn-sm" onClick={() => likeItem(rl.id)}>
                <Flame size={14} color="#FFC400" /> {rl.likes_count}
              </button>
            </div>
          </div>
        ))}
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
            <input ref={fileRef} type="file" accept="image/*,video/*" hidden onChange={handleUpload} />
            <button type="button" className="btn btn-gold" onClick={() => fileRef.current?.click()}>
              <Plus size={15} /> Seleccionar Foto o Video
            </button>
          </div>
        </div>
      )}

      {/* Story Viewer Modal */}
      {selectedStory && (
        <div className="modal-backdrop" onClick={() => setSelectedStory(null)}>
          <div className="modal-box" style={{ maxWidth: 420, padding: 14 }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <strong>{selectedStory.display_name}</strong>
              <button type="button" className="btn btn-sm" onClick={() => setSelectedStory(null)}>
                <X size={15} />
              </button>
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
