import React, { useEffect, useState } from 'react';
import { BadgeCheck, MapPin, MessageSquare, Search, UserCheck, UserPlus } from 'lucide-react';
import { api } from '../api';
import { useAuth } from '../context/AuthContext';
import UserCoverBanner from './UserCoverBanner';

export default function DiscoverMCs({ onOpenProfile, onOpenDirectChat }) {
  const { user: me } = useAuth();
  const [q, setQ] = useState('');
  const [users, setUsers] = useState([]);

  const load = async (query = q) => {
    const data = await api(`/api/users?q=${encodeURIComponent(query)}`);
    setUsers(data.users || []);
  };

  useEffect(() => {
    load(q);
  }, [q]);

  const toggleFollow = async (uid) => {
    const data = await api(`/api/users/${uid}/follow`, { method: 'POST' });
    setUsers(users.map((u) => (u.id === uid ? { ...u, is_following: data.following } : u)));
  };

  return (
    <div style={{ display: 'grid', gap: 14 }}>
      <UserCoverBanner
        title="COMUNIDAD MCs"
        subtitle="Conecta con raperos, beatmakers y amigos."
        badge="🎧 DIRECTORIO"
      />

      <div className="card">
        <div style={{ position: 'relative' }}>
          <Search size={17} style={{ position: 'absolute', left: 13, top: 11, color: '#FFC400' }} />
          <input
            className="input"
            style={{ paddingLeft: 40 }}
            placeholder="Buscar MC por nombre, @usuario, alias o ciudad..."
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 250px), 1fr))', gap: 14 }}>
        {users.map((u) => (
          <div key={u.id} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 11, cursor: 'pointer' }} onClick={() => onOpenProfile(u.id)}>
              <img
                src={u.avatar_url}
                alt={u.display_name}
                style={{ width: 52, height: 52, borderRadius: 14, objectFit: 'cover', border: '2px solid #FFC400', boxShadow: '0 0 12px rgba(139,32,255,0.3)' }}
              />
              <div style={{ minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontWeight: 700, fontSize: '0.95rem' }}>
                  {u.display_name}
                  {u.is_verified === 1 && <BadgeCheck size={15} color="#FFC400" />}
                </div>
                <div style={{ fontSize: '0.79rem', color: '#A9A6BA' }}>@{u.username}</div>
                {u.location && (
                  <div style={{ fontSize: '0.74rem', color: '#00D9F5', display: 'flex', alignItems: 'center', gap: 4 }}>
                    <MapPin size={12} /> {u.location}
                  </div>
                )}
              </div>
            </div>

            <p style={{ margin: 0, fontSize: '0.85rem', color: '#e4e4e7', flex: 1, lineHeight: 1.45 }}>{u.bio}</p>

            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="btn btn-sm" style={{ flex: 1 }} onClick={() => onOpenProfile(u.id)}>
                Ver Muro
              </button>
              {u.id !== me.id && (
                <>
                  <button
                    type="button"
                    className={`btn btn-sm ${u.is_following ? '' : 'btn-gold'}`}
                    onClick={() => toggleFollow(u.id)}
                  >
                    {u.is_following ? <UserCheck size={14} /> : <UserPlus size={14} />}
                  </button>
                  <button
                    type="button"
                    className="btn btn-cyan btn-sm"
                    onClick={() => onOpenDirectChat?.(u.id)}
                  >
                    <MessageSquare size={14} /> Privado
                  </button>
                </>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
