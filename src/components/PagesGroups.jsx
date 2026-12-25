import React, { useEffect, useState } from 'react';
import { Flag, Plus, Users, X } from 'lucide-react';
import { api } from '../api';
import PostComposer from './PostComposer';
import PostCard from './PostCard';
import UserCoverBanner from './UserCoverBanner';

export default function PagesGroups({ onOpenProfile, onOpenDirectChat }) {
  const [tab, setTab] = useState('groups');
  const [groups, setGroups] = useState([]);
  const [pages, setPages] = useState([]);
  const [selectedItem, setSelectedItem] = useState(null);
  const [feedPosts, setFeedPosts] = useState([]);

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [name, setName] = useState('');
  const [meta, setMeta] = useState('');
  const [desc, setDesc] = useState('');

  const loadAll = async () => {
    const [gData, pData] = await Promise.all([api('/api/social/groups'), api('/api/social/pages')]);
    setGroups(gData.groups || []);
    setPages(pData.pages || []);
  };

  useEffect(() => {
    loadAll();
  }, []);

  const openEntityFeed = async (type, item) => {
    setSelectedItem({ type, item });
    const param = type === 'group' ? `scope=group&groupId=${item.id}` : `scope=page&pageId=${item.id}`;
    const data = await api(`/api/posts?${param}`);
    setFeedPosts(data.posts || []);
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    if (tab === 'groups') {
      const data = await api('/api/social/groups', {
        method: 'POST',
        body: JSON.stringify({ name, topic: meta || 'Freestyle & Cypher', description: desc }),
      });
      setGroups([data.group, ...groups]);
    } else {
      const data = await api('/api/social/pages', {
        method: 'POST',
        body: JSON.stringify({ name, category: meta || 'Sello / Colectivo', description: desc }),
      });
      setPages([data.page, ...pages]);
    }
    setName('');
    setMeta('');
    setDesc('');
    setShowCreateModal(false);
  };

  const toggleGroupJoin = async (groupId) => {
    const data = await api(`/api/social/groups/${groupId}/join`, { method: 'POST' });
    setGroups(
      groups.map((g) =>
        g.id === groupId
          ? { ...g, is_member: data.is_member ? 1 : 0, members_count: g.members_count + (data.is_member ? 1 : -1) }
          : g
      )
    );
  };

  const togglePageFollow = async (pageId) => {
    const data = await api(`/api/social/pages/${pageId}/follow`, { method: 'POST' });
    setPages(
      pages.map((p) =>
        p.id === pageId
          ? { ...p, is_following: data.is_following ? 1 : 0, followers_count: p.followers_count + (data.is_following ? 1 : -1) }
          : p
      )
    );
  };

  if (selectedItem) {
    const { type, item } = selectedItem;
    return (
      <div style={{ maxWidth: 900, margin: '0 auto' }}>
        <button type="button" className="btn btn-sm" style={{ marginBottom: 12 }} onClick={() => setSelectedItem(null)}>
          ← Volver a Páginas y Grupos
        </button>
        <div className="card" style={{ marginBottom: 14, padding: 0, overflow: 'hidden' }}>
          <img src={item.cover_url} alt={item.name} style={{ width: '100%', height: 150, objectFit: 'cover' }} />
          <div style={{ padding: 14, display: 'flex', alignItems: 'center', gap: 12 }}>
            <img src={item.avatar_url} alt="" style={{ width: 54, height: 54, borderRadius: 14 }} />
            <div>
              <h2 className="font-display" style={{ margin: 0, fontSize: '1.5rem', color: '#FFC400' }}>{item.name}</h2>
              <div style={{ fontSize: '0.84rem', color: '#A9A6BA', marginTop: 3 }}>{item.description}</div>
            </div>
          </div>
        </div>
        <PostComposer
          groupId={type === 'group' ? item.id : null}
          pageId={type === 'page' ? item.id : null}
          placeholder={`Publicar en ${item.name}...`}
          onCreated={(p) => setFeedPosts([p, ...feedPosts])}
        />
        {feedPosts.map((p) => (
          <PostCard
            key={p.id}
            post={p}
            onOpenProfile={onOpenProfile}
            onOpenDirectChat={onOpenDirectChat}
            onUpdated={(up) => setFeedPosts(feedPosts.map((x) => (x.id === up.id ? up : x)))}
            onDeleted={(id) => setFeedPosts(feedPosts.filter((x) => x.id !== id))}
          />
        ))}
      </div>
    );
  }

  return (
    <div style={{ display: 'grid', gap: 14 }}>
      <UserCoverBanner
        title="PÁGINAS & GRUPOS"
        subtitle="Crews, sellos independientes y comunidades."
        badge="🏴 CREWS & LABELS"
        rightSlot={
          <>
            <button type="button" className={`btn btn-sm ${tab === 'groups' ? 'btn-gold' : ''}`} onClick={() => setTab('groups')}>
              <Users size={14} /> Grupos ({groups.length})
            </button>
            <button type="button" className={`btn btn-sm ${tab === 'pages' ? 'btn-pink' : ''}`} onClick={() => setTab('pages')}>
              <Flag size={14} /> Páginas ({pages.length})
            </button>
            <button type="button" className="btn btn-cyan btn-sm" onClick={() => setShowCreateModal(true)}>
              <Plus size={14} /> Crear
            </button>
          </>
        }
      />

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 250px), 1fr))', gap: 14 }}>
        {(tab === 'groups' ? groups : pages).map((item) => {
          const active = tab === 'groups' ? item.is_member : item.is_following;
          return (
            <div key={item.id} className="card" style={{ padding: 0, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
              <img src={item.cover_url} alt={item.name} style={{ width: '100%', height: 104, objectFit: 'cover' }} />
              <div style={{ padding: 14, flex: 1, display: 'flex', flexDirection: 'column', gap: 9 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <img src={item.avatar_url} alt="" style={{ width: 42, height: 42, borderRadius: 11 }} />
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '0.96rem' }}>{item.name}</div>
                    <div style={{ fontSize: '0.75rem', color: '#FFC400' }}>{item.topic || item.category}</div>
                  </div>
                </div>
                <p style={{ fontSize: '0.84rem', color: '#b4b2c7', margin: 0, flex: 1, lineHeight: 1.45 }}>{item.description}</p>
                <div style={{ fontSize: '0.76rem', color: '#94a3b8' }}>
                  {tab === 'groups' ? `${item.members_count} miembros` : `${item.followers_count} seguidores`}
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    type="button"
                    className={`btn btn-sm ${active ? '' : 'btn-gold'}`}
                    style={{ flex: 1 }}
                    onClick={() => (tab === 'groups' ? toggleGroupJoin(item.id) : togglePageFollow(item.id))}
                  >
                    {active ? (tab === 'groups' ? 'Miembro ✓' : 'Siguiendo ✓') : tab === 'groups' ? 'Unirse' : 'Seguir'}
                  </button>
                  <button type="button" className="btn btn-cyan btn-sm" onClick={() => openEntityFeed(tab === 'groups' ? 'group' : 'page', item)}>
                    Entrar
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {showCreateModal && (
        <div className="modal-backdrop" onClick={() => setShowCreateModal(false)}>
          <form onSubmit={handleCreate} className="modal-box" onClick={(e) => e.stopPropagation()} style={{ display: 'grid', gap: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 className="font-display" style={{ margin: 0, color: '#FFC400', fontSize: '1.35rem' }}>
                CREAR {tab === 'groups' ? 'GRUPO' : 'PÁGINA'}
              </h3>
              <button type="button" className="btn btn-sm" onClick={() => setShowCreateModal(false)}>
                <X size={15} />
              </button>
            </div>
            <input
              className="input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={tab === 'groups' ? 'Nombre del Grupo / Cypher' : 'Nombre de la Página / Sello'}
              required
            />
            <input
              className="input"
              value={meta}
              onChange={(e) => setMeta(e.target.value)}
              placeholder={tab === 'groups' ? 'Temática (ej: Freestyle)' : 'Categoría (ej: Beatmaker / Label)'}
            />
            <textarea
              className="textarea"
              rows={3}
              value={desc}
              onChange={(e) => setDesc(e.target.value)}
              placeholder="Descripción breve..."
            />
            <button type="submit" className="btn btn-gold">
              <Plus size={15} /> Crear ahora
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
