import React, { useEffect, useState } from 'react';
import { Flame, Newspaper, Users } from 'lucide-react';
import { api } from '../api';
import { useLang } from '../context/LangContext';
import { useSocket } from '../context/SocketContext';
import PostComposer from './PostComposer';
import PostCard from './PostCard';
import UserCoverBanner from './UserCoverBanner';

export default function GlobalFeed({ onOpenProfile, onOpenDirectChat }) {
  const { t } = useLang();
  const { subscribe } = useSocket();
  const [scope, setScope] = useState('global');
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadPosts = async (activeScope = scope) => {
    setLoading(true);
    try {
      const data = await api(`/api/posts?scope=${activeScope}`);
      setPosts(data.posts || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPosts(scope);
  }, [scope]);

  useEffect(() => {
    return subscribe((evt) => {
      if (evt.type === 'news_published') {
        loadPosts(scope);
      }
    });
  }, [scope, subscribe]);

  return (
    <div>
      <UserCoverBanner
        title="ENTORNO GLOBAL"
        subtitle="Posts de amigos, comunidad y noticias Hip-Hop."
        badge="🎤 BLOQUE EN VIVO"
        rightSlot={
          <>
            <button
              type="button"
              className={`btn btn-sm ${scope === 'global' ? 'btn-gold' : ''}`}
              onClick={() => setScope('global')}
            >
              <Flame size={14} /> {t.feed.allPosts}
            </button>
            <button
              type="button"
              className={`btn btn-sm ${scope === 'following' ? 'btn-pink' : ''}`}
              onClick={() => setScope('following')}
            >
              <Users size={14} /> {t.feed.following}
            </button>
            <button
              type="button"
              className={`btn btn-sm ${scope === 'news' ? 'btn-cyan' : ''}`}
              onClick={() => setScope('news')}
            >
              <Newspaper size={14} /> {t.feed.newsOnly}
            </button>
          </>
        }
      />

      <PostComposer onCreated={(newPost) => setPosts([newPost, ...posts])} />

      {loading ? (
        <div className="card">Cargando el bloque...</div>
      ) : posts.length === 0 ? (
        <div className="card" style={{ color: '#b4b2c7' }}>
          No hay publicaciones todavía. ¡Sé el primero en soltar barras!
        </div>
      ) : (
        posts.map((post) => (
          <PostCard
            key={post.id}
            post={post}
            onOpenProfile={onOpenProfile}
            onOpenDirectChat={onOpenDirectChat}
            onUpdated={(up) => setPosts(posts.map((p) => (p.id === up.id ? up : p)))}
            onDeleted={(id) => setPosts(posts.filter((p) => p.id !== id))}
          />
        ))
      )}
    </div>
  );
}
