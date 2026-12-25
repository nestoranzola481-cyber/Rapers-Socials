import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Camera,
  Check,
  Download,
  Edit3,
  ExternalLink,
  FileAudio,
  Globe,
  Image as ImageIcon,
  Lock,
  Maximize2,
  MessageSquarePlus,
  Mic,
  Plus,
  Search,
  Send,
  Square,
  Trash2,
  Type,
  Video,
  X,
} from 'lucide-react';
import { api, resolveApiUrl } from '../api';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import { useLang } from '../context/LangContext';
import UserCoverBanner from './UserCoverBanner';

const BUILTIN_FONTS = [
  { name: 'Urban Sans', family: 'Space Grotesk' },
  { name: 'Graffiti Marker', family: 'Permanent Marker' },
  { name: 'Spray Paint', family: 'Rubik Spray Paint' },
  { name: 'Street Display', family: 'Bebas Neue' },
  { name: 'Boombox Mono', family: 'JetBrains Mono' },
  { name: 'Old School Oswald', family: 'Oswald' },
  { name: 'Syne Bold', family: 'Syne' },
];

export default function ChatSystem({ initialConversationId = null, initialChatTab = null }) {
  const { user } = useAuth();
  const { subscribe, connected } = useSocket();
  const { t } = useLang();

  const [chatTab, setChatTab] = useState(initialChatTab || 'private');
  const [mobileView, setMobileView] = useState(initialConversationId ? 'thread' : 'list');
  const [conversations, setConversations] = useState([]);
  const [activeConvId, setActiveConvId] = useState(initialConversationId);
  const [messages, setMessages] = useState([]);
  const [allUsers, setAllUsers] = useState([]);

  const [text, setText] = useState('');
  const [file, setFile] = useState(null);
  const [searchQ, setSearchQ] = useState('');
  const [activeFont, setActiveFont] = useState('Space Grotesk');
  const [fontColor, setFontColor] = useState('#f7f7fb');

  const [customFonts, setCustomFonts] = useState([]);
  const [showFontStudio, setShowFontStudio] = useState(false);
  const [extFontName, setExtFontName] = useState('');
  const [extFontUrl, setExtFontUrl] = useState('');
  const [extFontFamily, setExtFontFamily] = useState('');

  const [recording, setRecording] = useState(false);
  const [mediaNotice, setMediaNotice] = useState('');
  const [viewerMedia, setViewerMedia] = useState(null); // { url, type, sender, created_at }
  const [editingMsgId, setEditingMsgId] = useState(null);
  const [editingMsgText, setEditingMsgText] = useState('');
  const [confirmDeleteMsgId, setConfirmDeleteMsgId] = useState(null);
  const mediaRecorderRef = useRef(null);
  const chunksRef = useRef([]);

  const [showNewGroup, setShowNewGroup] = useState(false);
  const [groupTitle, setGroupTitle] = useState('');
  const [selectedMembers, setSelectedMembers] = useState([]);

  const mediaInputRef = useRef(null);
  const cameraPhotoRef = useRef(null);
  const cameraVideoRef = useRef(null);
  const fontFileInputRef = useRef(null);
  const messagesEndRef = useRef(null);

  const registerFontInBrowser = async (font) => {
    try {
      if (font.source_type === 'file') {
        const face = new FontFace(font.font_family, `url(${font.source_url})`);
        await face.load();
        document.fonts.add(face);
      } else if (font.source_type === 'url') {
        const id = `ext-font-${font.id}`;
        if (!document.getElementById(id)) {
          const link = document.createElement('link');
          link.id = id;
          link.rel = 'stylesheet';
          link.href = font.source_url;
          document.head.appendChild(link);
        }
      }
    } catch {
      // ignore
    }
  };

  const loadConversationsAndFonts = async () => {
    const [convData, fontData, userData] = await Promise.all([
      api('/api/chat/conversations'),
      api('/api/chat/fonts'),
      api('/api/users'),
    ]);
    const list = convData.conversations || [];
    setConversations(list);

    if (initialConversationId) {
      const target = list.find((c) => c.id === initialConversationId);
      if (target) setChatTab(target.type === 'direct' ? 'private' : 'communal');
      setActiveConvId(initialConversationId);
      setMobileView('thread');
    } else if (!activeConvId && list.length > 0) {
      const firstPriv = list.find((c) => c.type === 'direct');
      setActiveConvId((firstPriv || list[0]).id);
      if (!firstPriv) setChatTab('communal');
    }

    const loadedFonts = fontData.fonts || [];
    setCustomFonts(loadedFonts);
    loadedFonts.forEach(registerFontInBrowser);
    setAllUsers((userData.users || []).filter((u) => u.id !== user.id && !u.is_bot));
  };

  useEffect(() => {
    loadConversationsAndFonts();
  }, []);

  useEffect(() => {
    if (initialConversationId) {
      setActiveConvId(initialConversationId);
      setMobileView('thread');
      const found = conversations.find((c) => c.id === initialConversationId);
      if (found) setChatTab(found.type === 'direct' ? 'private' : 'communal');
    }
  }, [initialConversationId]);

  const loadMessages = async (convId, q = '') => {
    if (!convId) return;
    const data = await api(`/api/chat/conversations/${convId}/messages?q=${encodeURIComponent(q)}`);
    setMessages(data.messages || []);
    setTimeout(() => messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 60);
  };

  useEffect(() => {
    loadMessages(activeConvId, searchQ);
  }, [activeConvId, searchQ]);

  useEffect(() => {
    return subscribe((evt) => {
      if (evt.type === 'chat_message') {
        if (Number(evt.conversationId) === Number(activeConvId)) {
          setMessages((prev) => {
            if (prev.some((m) => Number(m.id) === Number(evt.message.id))) return prev;
            return [...prev, evt.message];
          });
          setTimeout(() => messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 40);
        }
        loadConversationsAndFonts();
      } else if (evt.type === 'chat_message_updated') {
        if (Number(evt.conversationId) === Number(activeConvId)) {
          setMessages((prev) => prev.map((m) => (Number(m.id) === Number(evt.message.id) ? evt.message : m)));
        }
        loadConversationsAndFonts();
      } else if (evt.type === 'chat_message_deleted') {
        if (Number(evt.conversationId) === Number(activeConvId)) {
          setMessages((prev) => prev.filter((m) => Number(m.id) !== Number(evt.messageId)));
        }
        loadConversationsAndFonts();
      }
    });
  }, [activeConvId, subscribe]);

  const sendMessage = async (e) => {
    e?.preventDefault();
    if (!activeConvId || (!text.trim() && !file)) return;

    const fd = new FormData();
    fd.append('content', text);
    fd.append('font_family', activeFont);
    fd.append('font_color', fontColor);
    if (file) fd.append('file', file);

    const data = await api(`/api/chat/conversations/${activeConvId}/messages`, {
      method: 'POST',
      body: fd,
    });

    setMessages((prev) => {
      if (prev.some((m) => m.id === data.message.id)) return prev;
      return [...prev, data.message];
    });
    setText('');
    setFile(null);
    setTimeout(() => messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 40);
  };

  const saveEditMessage = async (msgId) => {
    if (!activeConvId) return;
    try {
      const data = await api(`/api/chat/conversations/${activeConvId}/messages/${msgId}`, {
        method: 'PUT',
        body: JSON.stringify({ content: editingMsgText }),
      });
      setMessages((prev) => prev.map((m) => (Number(m.id) === Number(msgId) ? data.message : m)));
      setEditingMsgId(null);
      setEditingMsgText('');
    } catch (err) {
      setMediaNotice(err.message || 'No se pudo editar el mensaje');
    }
  };

  const deleteMessage = async (msgId) => {
    if (!activeConvId) return;
    try {
      await api(`/api/chat/conversations/${activeConvId}/messages/${msgId}`, { method: 'DELETE' });
      setMessages((prev) => prev.filter((m) => Number(m.id) !== Number(msgId)));
      setConfirmDeleteMsgId(null);
    } catch (err) {
      setMediaNotice(err.message || 'No se pudo eliminar el mensaje');
    }
  };

  const downloadMedia = async (url, fallbackName = 'rappers-socials-media') => {
    try {
      const fullUrl = resolveApiUrl(url);
      const resp = await fetch(fullUrl);
      if (!resp.ok) throw new Error('fetch failed');
      const blob = await resp.blob();
      const extFromType = (blob.type.split('/')[1] || '').split(';')[0].replace('mpeg', 'mp3').replace('quicktime', 'mov');
      const hasExt = /\.[a-z0-9]{2,5}$/i.test(fallbackName);
      const fileName = hasExt ? fallbackName : `${fallbackName}${extFromType ? `.${extFromType}` : ''}`;
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(blobUrl), 4000);
    } catch {
      window.open(resolveApiUrl(url), '_blank', 'noopener,noreferrer');
    }
  };

  const toggleVoiceRecording = async () => {
    setMediaNotice('');
    if (recording) {
      mediaRecorderRef.current?.stop();
      setRecording(false);
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setMediaNotice('Tu navegador/WebView actual no habilita grabación directa. Instala la nueva APK con permisos de micrófono o adjunta un audio.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'];
      const chosenType = candidates.find((t) => typeof MediaRecorder.isTypeSupported === 'function' && MediaRecorder.isTypeSupported(t));
      const mr = chosenType ? new MediaRecorder(stream, { mimeType: chosenType }) : new MediaRecorder(stream);
      chunksRef.current = [];
      mr.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      mr.onstop = () => {
        stream.getTracks().forEach((tr) => tr.stop());
        const mime = mr.mimeType || chosenType || 'audio/webm';
        const ext = mime.includes('mp4') ? 'm4a' : mime.includes('ogg') ? 'ogg' : 'webm';
        const blob = new Blob(chunksRef.current, { type: mime });
        const voiceFile = new File([blob], `nota-voz-${Date.now()}.${ext}`, { type: mime });
        setFile(voiceFile);
      };
      mr.start();
      mediaRecorderRef.current = mr;
      setRecording(true);
    } catch (err) {
      const denied = err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError';
      setMediaNotice(
        denied
          ? 'Permiso de micrófono denegado. Actívalo en los ajustes de Android / navegador para grabar audios.'
          : 'No se pudo acceder al micrófono. Verifica los permisos del dispositivo o usa adjuntar audio.'
      );
    }
  };

  const handleUploadFontFile = async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const fd = new FormData();
    fd.append('file', f);
    fd.append('name', f.name.replace(/\.[^.]+$/, ''));
    const data = await api('/api/chat/fonts/upload', { method: 'POST', body: fd });
    await registerFontInBrowser(data.font);
    setCustomFonts([data.font, ...customFonts]);
    setActiveFont(data.font.font_family);
  };

  const handleAddExternalFontUrl = async (e) => {
    e.preventDefault();
    const data = await api('/api/chat/fonts/url', {
      method: 'POST',
      body: JSON.stringify({
        name: extFontName,
        source_url: extFontUrl,
        font_family: extFontFamily || extFontName,
      }),
    });
    await registerFontInBrowser(data.font);
    setCustomFonts([data.font, ...customFonts]);
    setActiveFont(data.font.font_family);
    setExtFontName('');
    setExtFontUrl('');
    setExtFontFamily('');
  };

  const deleteCustomFont = async (fontId) => {
    await api(`/api/chat/fonts/${fontId}`, { method: 'DELETE' });
    setCustomFonts(customFonts.filter((f) => f.id !== fontId));
  };

  const exportHistory = () => {
    if (!activeConvId) return;
    const token = localStorage.getItem('rappers_socials_token') || '';
    window.open(resolveApiUrl(`/api/chat/conversations/${activeConvId}/export?token=${encodeURIComponent(token)}`), '_blank');
  };

  const startDmWith = async (targetUserId) => {
    const data = await api('/api/chat/conversations/direct', {
      method: 'POST',
      body: JSON.stringify({ userId: targetUserId }),
    });
    await loadConversationsAndFonts();
    setChatTab('private');
    setActiveConvId(data.conversationId);
    setMobileView('thread');
  };

  const createGroupChat = async (e) => {
    e.preventDefault();
    if (!groupTitle.trim()) return;
    const data = await api('/api/chat/conversations/group', {
      method: 'POST',
      body: JSON.stringify({ title: groupTitle, memberIds: selectedMembers }),
    });
    setShowNewGroup(false);
    setGroupTitle('');
    setSelectedMembers([]);
    await loadConversationsAndFonts();
    setChatTab('communal');
    setActiveConvId(data.conversationId);
    setMobileView('thread');
  };

  const privateConvs = conversations.filter((c) => c.type === 'direct');
  const communalConvs = conversations.filter((c) => c.type !== 'direct');
  const activeConv = conversations.find((c) => c.id === activeConvId);
  const allFonts = [
    ...BUILTIN_FONTS,
    ...customFonts.map((cf) => ({ id: cf.id, name: `${cf.name} ★`, family: cf.font_family, isCustom: true })),
  ];
  const dmUserIds = new Set(privateConvs.flatMap((c) => (c.members || []).map((m) => m.id)));

  return (
    <div>
      <UserCoverBanner
        title="CHAT PRIVADO & GLOBAL"
        subtitle="Conversaciones largas, fuentes externas, audio, fotos y videos."
        badge={connected ? '● EN VIVO' : 'CONECTANDO...'}
        rightSlot={
          <>
            <button
              type="button"
              className={`btn btn-sm ${chatTab === 'private' ? 'btn-gold' : ''}`}
              onClick={() => {
                setChatTab('private');
                setMobileView('list');
                if (privateConvs[0]) setActiveConvId(privateConvs[0].id);
              }}
            >
              <Lock size={14} /> Privados ({privateConvs.length})
            </button>
            <button
              type="button"
              className={`btn btn-sm ${chatTab === 'communal' ? 'btn-pink' : ''}`}
              onClick={() => {
                setChatTab('communal');
                setMobileView('list');
                if (communalConvs[0]) setActiveConvId(communalConvs[0].id);
              }}
            >
              <Globe size={14} /> Chat Global ({communalConvs.length})
            </button>
          </>
        }
      />

      <div className={`card chat-shell ${mobileView === 'thread' ? 'mobile-show-thread' : 'mobile-show-list'}`}>
        {/* Left List Pane */}
        <div
          className="chat-list-pane"
          style={{
            borderRight: '1px solid rgba(255,255,255,0.08)',
            display: 'flex',
            flexDirection: 'column',
            background: '#111018',
          }}
        >
          <div style={{ padding: 12, borderBottom: '1px solid rgba(255,255,255,0.07)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            {chatTab === 'private' ? (
              <>
                <span className="font-display" style={{ fontSize: '1.12rem', color: '#FFC400' }}>🔒 PRIVADOS (1 A 1)</span>
                <span className="badge badge-gold">{privateConvs.length}</span>
              </>
            ) : (
              <>
                <span className="font-display" style={{ fontSize: '1.12rem', color: '#F32991' }}>🌐 CHAT GLOBAL & GRUPAL</span>
                <button type="button" className="btn btn-pink btn-sm" onClick={() => setShowNewGroup(true)}>
                  <Plus size={13} /> Sala
                </button>
              </>
            )}
          </div>

          <div style={{ overflowY: 'auto', flex: 1 }}>
            {(chatTab === 'private' ? privateConvs : communalConvs).map((c) => {
              const selected = c.id === activeConvId;
              return (
                <div
                  key={c.id}
                  onClick={() => {
                    setActiveConvId(c.id);
                    setMobileView('thread');
                  }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    padding: '12px',
                    cursor: 'pointer',
                    background: selected ? 'rgba(139, 32, 255, 0.2)' : 'transparent',
                    borderLeft: selected ? '3.5px solid #FFC400' : '3.5px solid transparent',
                    borderBottom: '1px solid rgba(255,255,255,0.05)',
                  }}
                >
                  <img src={c.display_avatar} alt={c.display_title} style={{ width: 40, height: 40, borderRadius: 11, objectFit: 'cover', flexShrink: 0 }} />
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ fontWeight: 700, fontSize: '0.92rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {c.display_title}
                    </div>
                    <div style={{ fontSize: '0.76rem', color: '#b4b2c7', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {c.last_message || (c.last_media_type && c.last_media_type !== 'none' ? `📎 ${c.last_media_type}` : `${c.message_count} msgs`)}
                    </div>
                  </div>
                </div>
              );
            })}

            {chatTab === 'private' && (
              <div style={{ padding: 12, borderTop: '1px solid rgba(255,255,255,0.08)' }}>
                <div style={{ fontSize: '0.75rem', fontWeight: 800, color: '#00f0ff', textTransform: 'uppercase', marginBottom: 8 }}>
                  <MessageSquarePlus size={13} style={{ verticalAlign: 'middle', marginRight: 5 }} />
                  Chatear con usuario:
                </div>
                {allUsers.length === 0 ? (
                  <div style={{ fontSize: '0.82rem', color: '#b4b2c7' }}>Aún no hay otros usuarios registrados.</div>
                ) : (
                  <div style={{ display: 'grid', gap: 6 }}>
                    {allUsers.map((u) => (
                      <button
                        key={u.id}
                        type="button"
                        className="btn btn-sm"
                        style={{ justifyContent: 'space-between', width: '100%' }}
                        onClick={() => startDmWith(u.id)}
                      >
                        <span style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                          <img src={u.avatar_url} alt="" style={{ width: 25, height: 25, borderRadius: 7 }} />
                          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{u.display_name}</span>
                        </span>
                        <span style={{ fontSize: '0.72rem', color: dmUserIds.has(u.id) ? '#a3ff12' : '#ffd100' }}>
                          {dmUserIds.has(u.id) ? 'Abrir' : 'Nuevo'}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Right Thread Pane */}
        <div className="chat-thread-pane" style={{ display: 'flex', flexDirection: 'column' }}>
          <div
            style={{
              padding: '10px 12px',
              borderBottom: '1px solid rgba(255,255,255,0.09)',
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
              background: '#171425',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                <button
                  type="button"
                  className="btn btn-sm chat-back-btn"
                  onClick={() => setMobileView('list')}
                  style={{ padding: '5px 8px' }}
                >
                  <ArrowLeft size={15} />
                </button>
                {activeConv?.display_avatar && (
                  <img src={activeConv.display_avatar} alt="" style={{ width: 34, height: 34, borderRadius: 10, flexShrink: 0 }} />
                )}
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 700, fontSize: '0.96rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {activeConv?.display_title || 'Selecciona un chat'}
                  </div>
                  <div style={{ fontSize: '0.73rem', color: '#b4b2c7' }}>
                    {messages.length} msgs • Fuente: <span style={{ fontFamily: activeFont, color: '#ffd100' }}>{activeFont}</span>
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                <button type="button" className="btn btn-gold btn-sm" onClick={() => setShowFontStudio(true)}>
                  <Type size={14} /> Fuentes
                </button>
                <button type="button" className="btn btn-sm" onClick={exportHistory} title={t.chat.exportHistory}>
                  <Download size={14} />
                </button>
              </div>
            </div>

            <div style={{ position: 'relative' }}>
              <Search size={13} style={{ position: 'absolute', left: 10, top: 10, color: '#94a3b8' }} />
              <input
                className="input"
                style={{ padding: '6px 10px 6px 30px', fontSize: '0.82rem' }}
                placeholder={t.chat.searchHistory}
                value={searchQ}
                onChange={(e) => setSearchQ(e.target.value)}
              />
            </div>
          </div>

          <div style={{ flex: 1, overflowY: 'auto', padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
            {messages.map((m) => {
              const mine = Number(m.sender_id) === Number(user.id);
              const isEditingMsg = Number(editingMsgId) === Number(m.id);
              return (
                <div
                  key={m.id}
                  style={{
                    alignSelf: mine ? 'flex-end' : 'flex-start',
                    maxWidth: '84%',
                    display: 'flex',
                    gap: 8,
                    flexDirection: mine ? 'row-reverse' : 'row',
                  }}
                >
                  <img
                    src={m.avatar_url}
                    alt={m.display_name}
                    style={{ width: 30, height: 30, borderRadius: 9, objectFit: 'cover', alignSelf: 'flex-end' }}
                  />
                  <div
                    style={{
                      background: mine
                        ? 'linear-gradient(135deg, rgba(139,32,255,0.28), rgba(255,196,0,0.12))'
                        : '#1C1A26',
                      border: `1px solid ${mine ? 'rgba(255,196,0,0.42)' : 'rgba(255,255,255,0.09)'}`,
                      borderRadius: 14,
                      padding: '9px 12px',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 3 }}>
                      <div style={{ fontSize: '0.72rem', color: '#A9A6BA' }}>
                        <strong style={{ color: mine ? '#FFC400' : '#00D9F5' }}>{m.display_name}</strong> •{' '}
                        {new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        {m.edited_at ? ' • editado' : ''}
                      </div>

                      {mine && !isEditingMsg && (
                        <div style={{ display: 'flex', gap: 4, flexShrink: 0 }}>
                          {m.content && (
                            <button
                              type="button"
                              className="btn btn-sm"
                              style={{ padding: '2px 5px' }}
                              title="Editar mensaje"
                              onClick={() => {
                                setEditingMsgId(m.id);
                                setEditingMsgText(m.content || '');
                                setConfirmDeleteMsgId(null);
                              }}
                            >
                              <Edit3 size={11} color="#00D9F5" />
                            </button>
                          )}
                          {Number(confirmDeleteMsgId) === Number(m.id) ? (
                            <>
                              <button
                                type="button"
                                className="btn btn-sm btn-red"
                                style={{ padding: '2px 6px', fontSize: '0.68rem' }}
                                onClick={() => deleteMessage(m.id)}
                              >
                                Borrar
                              </button>
                              <button
                                type="button"
                                className="btn btn-sm"
                                style={{ padding: '2px 5px', fontSize: '0.68rem' }}
                                onClick={() => setConfirmDeleteMsgId(null)}
                              >
                                No
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              className="btn btn-sm"
                              style={{ padding: '2px 5px' }}
                              title="Eliminar mensaje"
                              onClick={() => setConfirmDeleteMsgId(m.id)}
                            >
                              <Trash2 size={11} color="#F32991" />
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    {isEditingMsg ? (
                      <div style={{ display: 'flex', gap: 6, marginTop: 4, alignItems: 'center' }}>
                        <input
                          className="input"
                          style={{ padding: '6px 9px', fontSize: '0.88rem', minWidth: 140 }}
                          value={editingMsgText}
                          onChange={(e) => setEditingMsgText(e.target.value)}
                        />
                        <button
                          type="button"
                          className="btn btn-gold btn-sm"
                          style={{ padding: '5px 8px' }}
                          onClick={() => saveEditMessage(m.id)}
                        >
                          <Check size={13} />
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm"
                          style={{ padding: '5px 8px' }}
                          onClick={() => setEditingMsgId(null)}
                        >
                          <X size={13} />
                        </button>
                      </div>
                    ) : (
                      m.content && (
                        <div
                          style={{
                            fontFamily: m.font_family || 'Space Grotesk',
                            color: m.font_color || '#f7f7fb',
                            fontSize: '0.96rem',
                            lineHeight: 1.45,
                            whiteSpace: 'pre-wrap',
                          }}
                        >
                          {m.content}
                        </div>
                      )
                    )}
                    {m.media_url && m.media_type === 'image' && (
                      <div style={{ marginTop: 6, position: 'relative' }}>
                        <img
                          src={resolveApiUrl(m.media_url)}
                          alt="Chat media"
                          onClick={() => setViewerMedia({ url: m.media_url, type: 'image', sender: m.display_name, created_at: m.created_at })}
                          style={{ maxWidth: 260, borderRadius: 10, display: 'block', cursor: 'zoom-in' }}
                        />
                        <div style={{ display: 'flex', gap: 6, marginTop: 5 }}>
                          <button
                            type="button"
                            className="btn btn-sm"
                            style={{ padding: '4px 8px', fontSize: '0.72rem' }}
                            onClick={() => setViewerMedia({ url: m.media_url, type: 'image', sender: m.display_name, created_at: m.created_at })}
                          >
                            <Maximize2 size={12} /> Ver
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm btn-cyan"
                            style={{ padding: '4px 8px', fontSize: '0.72rem' }}
                            onClick={() => downloadMedia(m.media_url, `chat-img-${m.id}`)}
                          >
                            <Download size={12} /> Descargar
                          </button>
                        </div>
                      </div>
                    )}
                    {m.media_url && m.media_type === 'video' && (
                      <div style={{ marginTop: 6 }}>
                        <video src={resolveApiUrl(m.media_url)} controls style={{ maxWidth: 270, borderRadius: 10, display: 'block' }} />
                        <div style={{ display: 'flex', gap: 6, marginTop: 5 }}>
                          <button
                            type="button"
                            className="btn btn-sm"
                            style={{ padding: '4px 8px', fontSize: '0.72rem' }}
                            onClick={() => setViewerMedia({ url: m.media_url, type: 'video', sender: m.display_name, created_at: m.created_at })}
                          >
                            <Maximize2 size={12} /> Pantalla completa
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm btn-cyan"
                            style={{ padding: '4px 8px', fontSize: '0.72rem' }}
                            onClick={() => downloadMedia(m.media_url, `chat-video-${m.id}`)}
                          >
                            <Download size={12} /> Descargar
                          </button>
                        </div>
                      </div>
                    )}
                    {m.media_url && m.media_type === 'audio' && (
                      <div style={{ marginTop: 6, display: 'grid', gap: 5 }}>
                        <audio src={resolveApiUrl(m.media_url)} controls style={{ height: 36, maxWidth: 240 }} />
                        <div>
                          <button
                            type="button"
                            className="btn btn-sm btn-cyan"
                            style={{ padding: '4px 8px', fontSize: '0.72rem' }}
                            onClick={() => downloadMedia(m.media_url, `chat-audio-${m.id}`)}
                          >
                            <Download size={12} /> Descargar audio
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
            <div ref={messagesEndRef} />
          </div>

          {mediaNotice && (
            <div
              style={{
                padding: '7px 12px',
                background: 'rgba(239, 68, 68, 0.16)',
                borderTop: '1px solid rgba(239, 68, 68, 0.35)',
                color: '#fecaca',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 8,
                fontSize: '0.78rem',
              }}
            >
              <span>{mediaNotice}</span>
              <button type="button" className="btn btn-sm" onClick={() => setMediaNotice('')}>
                <X size={12} />
              </button>
            </div>
          )}

          {file && (
            <div
              style={{
                padding: '6px 12px',
                background: 'rgba(0, 240, 255, 0.14)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                fontSize: '0.82rem',
              }}
            >
              <span>📎 {file.name}</span>
              <button type="button" className="btn btn-sm" onClick={() => setFile(null)}>
                <X size={13} />
              </button>
            </div>
          )}

          <form
            onSubmit={sendMessage}
            style={{
              padding: 10,
              borderTop: '1px solid rgba(255,255,255,0.08)',
              display: 'flex',
              gap: 6,
              alignItems: 'center',
              background: '#111018',
              flexWrap: 'wrap',
            }}
          >
            <input ref={mediaInputRef} type="file" accept="audio/*,image/*,video/*" hidden onChange={(e) => setFile(e.target.files?.[0] || null)} />
            <input ref={cameraPhotoRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => setFile(e.target.files?.[0] || null)} />
            <input ref={cameraVideoRef} type="file" accept="video/*" capture="environment" hidden onChange={(e) => setFile(e.target.files?.[0] || null)} />

            <button type="button" className="btn btn-sm" onClick={() => mediaInputRef.current?.click()} title={t.chat.attachMedia} style={{ padding: '7px 9px' }}>
              <ImageIcon size={15} color="#00D9F5" />
              <FileAudio size={15} color="#FFC400" />
            </button>

            <button type="button" className="btn btn-sm" onClick={() => cameraPhotoRef.current?.click()} title="Tomar foto con cámara" style={{ padding: '7px 9px' }}>
              <Camera size={15} color="#22c55e" />
            </button>

            <button type="button" className="btn btn-sm" onClick={() => cameraVideoRef.current?.click()} title="Grabar video con cámara" style={{ padding: '7px 9px' }}>
              <Video size={15} color="#F32991" />
            </button>

            <button
              type="button"
              className={`btn btn-sm ${recording ? 'btn-red' : ''}`}
              onClick={toggleVoiceRecording}
              title={recording ? t.chat.stopVoice : t.chat.recordVoice}
              style={{ padding: '7px 9px' }}
            >
              {recording ? <Square size={14} /> : <Mic size={15} />}
            </button>

            <input
              className="input"
              style={{ flex: 1, minWidth: 140, fontFamily: activeFont, color: fontColor }}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={t.chat.sendPlaceholder}
            />

            <button type="submit" className="btn btn-gold btn-sm">
              <Send size={15} />
            </button>
          </form>
        </div>
      </div>

      {/* External Fonts Modal */}
      {showFontStudio && (
        <div className="modal-backdrop" onClick={() => setShowFontStudio(false)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()} style={{ display: 'grid', gap: 14 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 className="font-display" style={{ margin: 0, color: '#ffd100', fontSize: '1.5rem' }}>
                ESTUDIO DE FUENTES DEL CHAT
              </h3>
              <button type="button" className="btn btn-sm" onClick={() => setShowFontStudio(false)}>
                <X size={15} />
              </button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 10, alignItems: 'center' }}>
              <select className="select" value={activeFont} onChange={(e) => setActiveFont(e.target.value)}>
                {allFonts.map((f) => (
                  <option key={f.family} value={f.family} style={{ fontFamily: f.family }}>
                    {f.name}
                  </option>
                ))}
              </select>
              <input
                type="color"
                value={fontColor}
                onChange={(e) => setFontColor(e.target.value)}
                style={{ width: 44, height: 40, border: 'none', background: 'transparent', cursor: 'pointer' }}
              />
            </div>

            <div
              style={{
                padding: 12,
                borderRadius: 12,
                background: '#0d0b14',
                border: '1px solid rgba(255,209,0,0.3)',
                fontFamily: activeFont,
                color: fontColor,
                fontSize: '1.05rem',
              }}
            >
              Vista previa: Rappers Socials Cypher 🎤🔥
            </div>

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <input ref={fontFileInputRef} type="file" accept=".ttf,.otf,.woff,.woff2" hidden onChange={handleUploadFontFile} />
              <button type="button" className="btn btn-gold btn-sm" onClick={() => fontFileInputRef.current?.click()}>
                <Plus size={14} /> Subir (.ttf/.otf/.woff2)
              </button>
              <a href="https://fonts.google.com/?category=Display,Handwriting" target="_blank" rel="noreferrer" className="btn btn-sm">
                <ExternalLink size={13} /> Google Fonts
              </a>
              <a href="https://www.dafont.com/theme.php?cat=606" target="_blank" rel="noreferrer" className="btn btn-sm">
                <ExternalLink size={13} /> DaFont Graffiti
              </a>
            </div>

            <form onSubmit={handleAddExternalFontUrl} style={{ display: 'grid', gap: 8, paddingTop: 8, borderTop: '1px solid rgba(255,255,255,0.08)' }}>
              <input className="input" placeholder="Nombre (ej: Bungee)" value={extFontName} onChange={(e) => setExtFontName(e.target.value)} required />
              <input className="input" placeholder="URL CSS Google Fonts" value={extFontUrl} onChange={(e) => setExtFontUrl(e.target.value)} required />
              <input className="input" placeholder="font-family CSS (ej: Bungee)" value={extFontFamily} onChange={(e) => setExtFontFamily(e.target.value)} />
              <button type="submit" className="btn btn-cyan btn-sm">Agregar URL Externa</button>
            </form>

            {customFonts.length > 0 && (
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {customFonts.map((cf) => (
                  <span key={cf.id} className="badge badge-gold" style={{ fontFamily: cf.font_family, cursor: 'pointer' }} onClick={() => setActiveFont(cf.font_family)}>
                    {cf.name}
                    <Trash2 size={12} style={{ marginLeft: 6 }} onClick={(e) => { e.stopPropagation(); deleteCustomFont(cf.id); }} />
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Fullscreen Media Lightbox Modal */}
      {viewerMedia && (
        <div
          className="modal-backdrop"
          style={{ background: 'rgba(5,5,9,0.92)', zIndex: 180 }}
          onClick={() => setViewerMedia(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: 920,
              maxHeight: '92vh',
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
              background: '#12101a',
              border: '1px solid rgba(255,196,0,0.4)',
              borderRadius: 16,
              padding: 12,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <div>
                <strong style={{ color: '#FFC400', fontSize: '0.95rem' }}>{viewerMedia.sender}</strong>
                <div style={{ fontSize: '0.74rem', color: '#A9A6BA' }}>
                  {new Date(viewerMedia.created_at).toLocaleString()}
                </div>
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  className="btn btn-cyan btn-sm"
                  onClick={() => downloadMedia(viewerMedia.url, `rappers-socials-${viewerMedia.type}`)}
                >
                  <Download size={14} /> Descargar
                </button>
                <a
                  href={resolveApiUrl(viewerMedia.url)}
                  target="_blank"
                  rel="noreferrer"
                  className="btn btn-sm"
                  title="Abrir original"
                >
                  <ExternalLink size={14} />
                </a>
                <button type="button" className="btn btn-sm" onClick={() => setViewerMedia(null)}>
                  <X size={15} />
                </button>
              </div>
            </div>

            <div style={{ overflow: 'auto', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#050509', borderRadius: 12 }}>
              {viewerMedia.type === 'video' ? (
                <video
                  src={resolveApiUrl(viewerMedia.url)}
                  controls
                  autoPlay
                  style={{ maxWidth: '100%', maxHeight: '76vh', display: 'block', borderRadius: 10 }}
                />
              ) : (
                <img
                  src={resolveApiUrl(viewerMedia.url)}
                  alt="Vista completa"
                  style={{ maxWidth: '100%', maxHeight: '76vh', objectFit: 'contain', display: 'block', borderRadius: 10 }}
                />
              )}
            </div>
          </div>
        </div>
      )}

      {/* New Group Room Modal */}
      {showNewGroup && (
        <div className="modal-backdrop" onClick={() => setShowNewGroup(false)}>
          <form onSubmit={createGroupChat} className="modal-box" onClick={(e) => e.stopPropagation()} style={{ display: 'grid', gap: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <strong className="font-display" style={{ fontSize: '1.45rem', color: '#ff6ba9' }}>{t.chat.newGroupChat}</strong>
              <button type="button" className="btn btn-sm" onClick={() => setShowNewGroup(false)}><X size={14} /></button>
            </div>
            <input className="input" placeholder="Nombre de la sala grupal" value={groupTitle} onChange={(e) => setGroupTitle(e.target.value)} required />
            <div style={{ maxHeight: 200, overflowY: 'auto', display: 'grid', gap: 8 }}>
              {allUsers.map((u) => (
                <label key={u.id} style={{ display: 'flex', alignItems: 'center', gap: 9, fontSize: '0.9rem' }}>
                  <input
                    type="checkbox"
                    checked={selectedMembers.includes(u.id)}
                    onChange={(e) =>
                      setSelectedMembers(e.target.checked ? [...selectedMembers, u.id] : selectedMembers.filter((id) => id !== u.id))
                    }
                  />
                  <img src={u.avatar_url} alt="" style={{ width: 26, height: 26, borderRadius: 7 }} />
                  {u.display_name} (@{u.username})
                </label>
              ))}
            </div>
            <button type="submit" className="btn btn-pink">Crear Sala Grupal</button>
          </form>
        </div>
      )}
    </div>
  );
}
