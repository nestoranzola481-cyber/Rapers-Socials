import React, { useEffect, useRef, useState } from 'react';
import {
  Bell,
  Compass,
  Disc3,
  Film,
  Flame,
  Globe,
  LogOut,
  MessageCircle,
  Newspaper,
  Radio,
  User,
  Users,
} from 'lucide-react';
import { api } from './api';
import { AuthProvider, useAuth } from './context/AuthContext';
import { LangProvider, useLang } from './context/LangContext';
import { PlayerProvider } from './context/PlayerContext';
import { SocketProvider, useSocket } from './context/SocketContext';
import AuthScreen from './components/AuthScreen';
import MusicPlayer from './components/MusicPlayer';
import GlobalFeed from './components/GlobalFeed';
import ProfileWall from './components/ProfileWall';
import StoriesReels from './components/StoriesReels';
import ChatSystem from './components/ChatSystem';
import PagesGroups from './components/PagesGroups';
import NewsCenter from './components/NewsCenter';
import DiscoverMCs from './components/DiscoverMCs';
import NotificationsPanel from './components/NotificationsPanel';
import ChibiNotifier from './components/ChibiNotifier';
import CypherLive from './components/CypherLive';

function MainApp() {
  const { user, loading, logout } = useAuth();
  const { lang, setLang, t } = useLang();
  const { subscribe } = useSocket();

  const [tab, setTab] = useState('feed');
  const [profileUserId, setProfileUserId] = useState(null);
  const [chatConvId, setChatConvId] = useState(null);
  const [chatInitialTab, setChatInitialTab] = useState(null);
  const [unreadNotifs, setUnreadNotifs] = useState(0);
  const [liveRoomsCount, setLiveRoomsCount] = useState(0);
  const [latestNews, setLatestNews] = useState([]);
  const [quickGroups, setQuickGroups] = useState([]);

  // Chibi Rapper notification popup + screen vibration
  const [chibiAlert, setChibiAlert] = useState(null);
  const [vibrating, setVibrating] = useState(false);
  const lastTopNotifIdRef = useRef(null);
  const chibiTimerRef = useRef(null);

  const triggerChibiAlert = (alertObj) => {
    setChibiAlert(alertObj);
    setVibrating(true);
    try {
      navigator.vibrate?.([140, 60, 140]);
    } catch {
      // ignore on desktop
    }
    setTimeout(() => setVibrating(false), 400);
    clearTimeout(chibiTimerRef.current);
    chibiTimerRef.current = setTimeout(() => {
      setChibiAlert(null);
    }, 4500);
  };

  const loadRailData = async () => {
    if (!user) return;
    try {
      const [notifData, newsData, grpData, cypherData] = await Promise.all([
        api('/api/social/notifications'),
        api('/api/news?region=all'),
        api('/api/social/groups'),
        api('/api/cypher/rooms').catch(() => ({ rooms: [] })),
      ]);
      setLiveRoomsCount((cypherData.rooms || []).length);
      setUnreadNotifs(notifData.unreadCount || 0);
      const topNotif = (notifData.notifications || [])[0];
      if (topNotif && lastTopNotifIdRef.current && topNotif.id !== lastTopNotifIdRef.current && topNotif.is_read === 0) {
        triggerChibiAlert({
          title: topNotif.title,
          body: topNotif.body,
          tab: topNotif.link_tab || 'notifications',
          targetId: topNotif.target_id,
        });
      }
      if (topNotif) lastTopNotifIdRef.current = topNotif.id;

      setLatestNews((newsData.articles || []).slice(0, 4));
      setQuickGroups((grpData.groups || []).slice(0, 4));
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadRailData();
    const poll = setInterval(loadRailData, 15000);
    return () => clearInterval(poll);
  }, [user?.id]);

  useEffect(() => {
    if (!user) return;
    return subscribe((evt) => {
      if (evt.type === 'chat_message' && evt.message?.sender_id !== user.id) {
        triggerChibiAlert({
          title: `Mensaje de ${evt.message.display_name}`,
          body: evt.message.content?.slice(0, 70) || 'Envió un archivo multimedia',
          tab: 'chat',
          targetId: evt.conversationId,
        });
        loadRailData();
      } else if (evt.type === 'news_published') {
        triggerChibiAlert({
          title: `Hip-Hop Wire (${evt.article?.source_name || 'News'})`,
          body: evt.article?.title?.slice(0, 75),
          tab: 'news',
        });
        loadRailData();
      } else if (evt.type === 'cypher_room_started') {
        triggerChibiAlert({
          title: `🔴 Cypher Social EN VIVO`,
          body: `${evt.room?.hostName}: ${evt.room?.title}`,
          tab: 'cypher',
        });
        loadRailData();
      } else if (evt.type === 'cypher_room_ended') {
        loadRailData();
      }
    });
  }, [user?.id, subscribe]);

  if (loading) {
    return (
      <div style={{ minHeight: '100dvh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 14 }}>
        <div
          className="logo-pulse"
          style={{
            width: 84,
            height: 84,
            borderRadius: 20,
            overflow: 'hidden',
            border: '2px solid #FFC400',
          }}
        >
          <img
            src="/assets/rappers-socials-logo.jpg"
            alt="Rappers Socials"
            style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
          />
        </div>
        <span className="font-display" style={{ fontSize: '0.9rem', color: '#FFC400', letterSpacing: '0.14em' }}>
          CARGANDO EL BLOQUE...
        </span>
      </div>
    );
  }

  if (!user) {
    return <AuthScreen />;
  }

  const openProfile = (uid) => {
    setProfileUserId(uid || user.id);
    setTab('wall');
  };

  const openChat = (convId = null) => {
    if (convId) setChatConvId(convId);
    setChatInitialTab(null);
    setTab('chat');
  };

  const openDirectChatWithUser = async (targetUserId) => {
    try {
      const data = await api('/api/chat/conversations/direct', {
        method: 'POST',
        body: JSON.stringify({ userId: targetUserId }),
      });
      setChatConvId(data.conversationId);
      setChatInitialTab('private');
      setTab('chat');
    } catch {
      setChatInitialTab('private');
      setTab('chat');
    }
  };

  const navItems = [
    { id: 'feed', label: t.nav.feed, icon: Flame, color: '#FFC400' },
    { id: 'wall', label: t.nav.wall, icon: User, color: '#F32991' },
    { id: 'reels', label: t.nav.reels, icon: Film, color: '#A970FF' },
    { id: 'cypher', label: t.nav.cypher || 'Cypher Social', icon: Radio, badge: liveRoomsCount, color: '#ef4444' },
    { id: 'chat', label: t.nav.chat, icon: MessageCircle, color: '#00D9F5' },
    { id: 'groups', label: t.nav.groups, icon: Users, color: '#C084FC' },
    { id: 'news', label: t.nav.news, icon: Newspaper, color: '#00D9F5' },
    { id: 'discover', label: t.nav.discover, icon: Compass, color: '#FFC400' },
    { id: 'notifications', label: t.nav.notifications, icon: Bell, badge: unreadNotifs, color: '#F32991' },
  ];

  return (
    <div className={`app-shell ${vibrating ? 'screen-vibrate' : ''}`}>
      {/* Sticky Brand Header + Icon Navigation Bar */}
      <header className="topbar">
        <div className="topbar-inner">
          <div className="brand-trigger" onClick={() => setTab('feed')}>
            <div className="brand-logo-frame">
              <img src="/assets/rappers-socials-logo.jpg" alt="Rappers Socials" />
            </div>
            <div className="brand-wordmark">
              <span className="brand-wordmark-text">{t.appName}</span>
              <span className="brand-wordmark-sub">HIP-HOP NETWORK</span>
            </div>
          </div>

          <div className="topbar-controls">
            <div className="lang-pill">
              <Globe size={13} color="#00D9F5" />
              <select
                className="select"
                value={lang}
                onChange={(e) => setLang(e.target.value)}
                aria-label="Idioma"
              >
                <option value="es">ES</option>
                <option value="en">EN</option>
                <option value="pt">PT</option>
                <option value="fr">FR</option>
              </select>
            </div>

            <div className="profile-chip" onClick={() => openProfile(user.id)}>
              <img src={user.avatar_url} alt={user.display_name} />
              <span className="hide-on-mobile" style={{ fontSize: '0.8rem', fontWeight: 700, paddingRight: 4 }}>
                {user.display_name}
              </span>
            </div>

            <button
              type="button"
              className="btn btn-sm"
              onClick={logout}
              title="Salir"
              aria-label="Salir"
              style={{ padding: '6px 8px' }}
            >
              <LogOut size={14} color="#F32991" />
            </button>
          </div>
        </div>

        {/* All 8 Section Icons Visible Simultaneously Across the Top */}
        <nav className="top-icon-nav" aria-label="Navegación principal">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                title={item.label}
                aria-label={item.label}
                aria-current={active ? 'page' : undefined}
                className={`icon-nav-btn ${active ? 'active' : ''}`}
                onClick={() => {
                  if (item.id === 'wall') setProfileUserId(user.id);
                  setTab(item.id);
                }}
              >
                <Icon size={18} strokeWidth={active ? 2.4 : 2} color={active ? '#09090D' : item.color} />
                {item.badge > 0 && <span className="icon-nav-badge">{item.badge}</span>}
              </button>
            );
          })}
        </nav>
      </header>

      {/* Dedicated Full-Space Section Area */}
      <main className="workspace-wrap">
        {tab === 'feed' && (
          <div className="feed-split">
            <GlobalFeed onOpenProfile={openProfile} onOpenDirectChat={openDirectChatWithUser} />

            <aside className="right-rail" style={{ position: 'sticky', top: 108, display: 'grid', gap: 14 }}>
              <div className="card rail-card" style={{ borderColor: 'rgba(0, 217, 245, 0.28)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                  <span className="font-display" style={{ fontSize: '1.05rem', color: '#00D9F5' }}>🔥 HIP-HOP WIRE</span>
                  <button type="button" className="btn btn-cyan btn-sm" onClick={() => setTab('news')}>Ver todo</button>
                </div>
                <div style={{ display: 'grid', gap: 10 }}>
                  {latestNews.map((art) => (
                    <a
                      key={art.id}
                      href={art.url}
                      target="_blank"
                      rel="noreferrer"
                      className="rail-news-item"
                    >
                      <div className="font-label" style={{ fontSize: '0.64rem', color: '#FFC400' }}>
                        {art.region.toUpperCase()} • {art.source_name}
                      </div>
                      <div style={{ fontSize: '0.82rem', fontWeight: 600, lineHeight: 1.38, marginTop: 3, color: '#F5F5F5' }}>
                        {art.title}
                      </div>
                    </a>
                  ))}
                </div>
              </div>

              <div className="card rail-card--groups" style={{ borderColor: 'rgba(243, 41, 145, 0.28)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                  <span className="font-display" style={{ fontSize: '1.05rem', color: '#F32991' }}>🎤 GRUPOS</span>
                  <button type="button" className="btn btn-pink btn-sm" onClick={() => setTab('groups')}>Explorar</button>
                </div>
                <div style={{ display: 'grid', gap: 8 }}>
                  {quickGroups.map((g) => (
                    <div
                      key={g.id}
                      onClick={() => setTab('groups')}
                      className="rail-group-item"
                    >
                      <img src={g.avatar_url} alt="" style={{ width: 34, height: 34, borderRadius: 9, objectFit: 'cover', border: '1px solid rgba(139,32,255,0.45)' }} />
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: '0.83rem', fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{g.name}</div>
                        <div style={{ fontSize: '0.71rem', color: '#A9A6BA' }}>{g.members_count} miembros</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </aside>
          </div>
        )}

        {tab === 'wall' && (
          <ProfileWall
            userId={profileUserId || user.id}
            onOpenProfile={openProfile}
            onOpenDirectChat={openDirectChatWithUser}
          />
        )}
        {tab === 'reels' && <StoriesReels onOpenProfile={openProfile} />}
        {tab === 'cypher' && <CypherLive />}
        {tab === 'chat' && <ChatSystem initialConversationId={chatConvId} initialChatTab={chatInitialTab} />}
        {tab === 'groups' && <PagesGroups onOpenProfile={openProfile} onOpenDirectChat={openDirectChatWithUser} />}
        {tab === 'news' && <NewsCenter />}
        {tab === 'discover' && <DiscoverMCs onOpenProfile={openProfile} onOpenDirectChat={openDirectChatWithUser} />}
        {tab === 'notifications' && (
          <NotificationsPanel
            onTestChibi={() =>
              triggerChibiAlert({
                title: '¡Alerta del Bloque!',
                body: 'Así te avisará tu raperito Chibi con vibración cuando llegue un mensaje o noticia 🎤🔥',
                tab: 'notifications',
              })
            }
            onNavigate={(destTab, targetId) => {
              if (destTab === 'profile' && targetId) openProfile(targetId);
              else if (destTab === 'chat') openChat(targetId);
              else setTab(destTab);
            }}
          />
        )}
      </main>

      {/* Chibi Rapper Notification Pop-up */}
      <ChibiNotifier
        alert={chibiAlert}
        onClick={() => {
          if (chibiAlert?.tab === 'chat') openChat(chibiAlert.targetId);
          else if (chibiAlert?.tab) setTab(chibiAlert.tab);
          setChibiAlert(null);
        }}
      />

      <MusicPlayer />
    </div>
  );
}

export default function App() {
  return (
    <LangProvider>
      <AuthProvider>
        <PlayerProvider>
          <SocketProvider>
            <MainApp />
          </SocketProvider>
        </PlayerProvider>
      </AuthProvider>
    </LangProvider>
  );
}
