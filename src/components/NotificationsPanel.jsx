import React, { useEffect, useState } from 'react';
import { Bell, CheckCheck } from 'lucide-react';
import { api } from '../api';

export default function NotificationsPanel({ onNavigate, onTestChibi }) {
  const [notifications, setNotifications] = useState([]);

  const load = async () => {
    const data = await api('/api/social/notifications');
    setNotifications(data.notifications || []);
  };

  useEffect(() => {
    load();
  }, []);

  const markAllRead = async () => {
    await api('/api/social/notifications/read', { method: 'POST' });
    setNotifications(notifications.map((n) => ({ ...n, is_read: 1 })));
  };

  return (
    <div className="card" style={{ borderTop: '2.5px solid #F32991' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, flexWrap: 'wrap', gap: 8 }}>
        <h2 className="font-display" style={{ margin: 0, fontSize: '1.45rem', color: '#FFC400' }}>
          <Bell size={18} color="#F32991" style={{ verticalAlign: 'middle', marginRight: 6 }} />
          NOTIFICACIONES
        </h2>
        <div style={{ display: 'flex', gap: 8 }}>
          {onTestChibi && (
            <button type="button" className="btn btn-pink btn-sm" onClick={onTestChibi}>
              🎤 Probar Chibi
            </button>
          )}
          <button type="button" className="btn btn-sm" onClick={markAllRead}>
            <CheckCheck size={14} /> Marcar leídas
          </button>
        </div>
      </div>

      {notifications.length === 0 ? (
        <div style={{ color: '#A9A6BA' }}>No tienes notificaciones todavía.</div>
      ) : (
        <div style={{ display: 'grid', gap: 8 }}>
          {notifications.map((n) => (
            <div
              key={n.id}
              onClick={() => onNavigate?.(n.link_tab || 'feed', n.target_id)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                padding: '10px 12px',
                borderRadius: 12,
                cursor: 'pointer',
                background: n.is_read ? '#100F16' : 'rgba(139,32,255,0.16)',
                border: `1px solid ${n.is_read ? 'rgba(255,255,255,0.06)' : 'rgba(255,196,0,0.42)'}`,
                borderLeft: n.is_read ? undefined : '3px solid #F32991',
              }}
            >
              {n.actor_avatar && (
                <img src={n.actor_avatar} alt="" style={{ width: 38, height: 38, borderRadius: 10, objectFit: 'cover' }} />
              )}
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: 700, fontSize: '0.89rem', color: '#F5F5F5' }}>{n.title}</div>
                {n.body && <div style={{ fontSize: '0.81rem', color: '#A9A6BA', marginTop: 2 }}>{n.body}</div>}
                <div style={{ fontSize: '0.7rem', color: '#86829B', marginTop: 3 }}>
                  {new Date(n.created_at).toLocaleString()}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
