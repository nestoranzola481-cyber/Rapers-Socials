import React, { useState } from 'react';
import {
  BadgeCheck,
  Crown,
  ExternalLink,
  Flame,
  Languages,
  MessageCircle,
  MessageSquare,
  Mic,
  Newspaper,
  Play,
  Repeat2,
  Send,
  Trash2,
} from 'lucide-react';
import { api } from '../api';
import { useAuth } from '../context/AuthContext';
import { usePlayer } from '../context/PlayerContext';
import { useLang } from '../context/LangContext';

function formatTime(ts) {
  const diff = Math.floor((Date.now() - ts) / 1000);
  if (diff < 60) return 'ahora';
  if (diff < 3600) return `${Math.floor(diff / 60)}m`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h`;
  return new Date(ts).toLocaleDateString();
}

export default function PostCard({ post, onOpenProfile, onOpenDirectChat, onDeleted }) {
  const { user } = useAuth();
  const { playTrack } = usePlayer();
  const { t, lang } = useLang();

  const [likesCount, setLikesCount] = useState(post.likes_count || 0);
  const [viewerReaction, setViewerReaction] = useState(post.viewer_reaction);
  const [repostsCount, setRepostsCount] = useState(post.reposts_count || 0);
  const [comments, setComments] = useState(post.comments || []);
  const [showComments, setShowComments] = useState(false);
  const [commentText, setCommentText] = useState('');

  // Translation state for news/foreign posts
  const [translatedText, setTranslatedText] = useState(null);
  const [translating, setTranslating] = useState(false);
  const [showOriginal, setShowOriginal] = useState(false);

  const react = async (reaction) => {
    try {
      const data = await api(`/api/posts/${post.id}/like`, {
        method: 'POST',
        body: JSON.stringify({ reaction }),
      });
      setLikesCount(data.likes_count);
      setViewerReaction(data.viewer_reaction);
    } catch {
      // ignore
    }
  };

  const repost = async () => {
    try {
      const data = await api(`/api/posts/${post.id}/repost`, { method: 'POST' });
      setRepostsCount(data.reposts_count);
    } catch {
      // ignore
    }
  };

  const submitComment = async (e) => {
    e.preventDefault();
    if (!commentText.trim()) return;
    try {
      const data = await api(`/api/posts/${post.id}/comments`, {
        method: 'POST',
        body: JSON.stringify({ content: commentText }),
      });
      setComments([...comments, data.comment]);
      setCommentText('');
    } catch {
      // ignore
    }
  };

  const handleDelete = async () => {
    try {
      await api(`/api/posts/${post.id}`, { method: 'DELETE' });
      onDeleted?.(post.id);
    } catch {
      // ignore
    }
  };

  const handleTranslate = async () => {
    if (translatedText) {
      setShowOriginal(!showOriginal);
      return;
    }
    setTranslating(true);
    try {
      const data = await api('/api/news/translate', {
        method: 'POST',
        body: JSON.stringify({ text: post.content, targetLang: lang }),
      });
      setTranslatedText(data.translatedText);
      setShowOriginal(false);
    } catch {
      // ignore
    } finally {
      setTranslating(false);
    }
  };

  const startPrivateChat = async () => {
    if (onOpenDirectChat) {
      onOpenDirectChat(post.user_id);
    }
  };

  const displayedContent = translatedText && !showOriginal ? translatedText : post.content;

  const isNews = post.is_news === 1;
  const hasGroupOrPage = Boolean(post.group_name || post.page_name);

  return (
    <article
      className={`card post-card ${isNews ? 'post-card--news' : hasGroupOrPage ? 'post-card--group' : ''}`}
    >
      {/* Header */}
      <div className="post-header">
        <div
          className="post-author-link"
          onClick={() => onOpenProfile?.(post.user_id)}
        >
          <img
            src={post.avatar_url}
            alt={post.display_name}
            className="post-avatar"
          />
          <div style={{ minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              <span
                className={post.is_verified === 1 && !isNews ? 'font-artist' : ''}
                style={{
                  fontWeight: 700,
                  fontSize: post.is_verified === 1 && !isNews ? '1.02rem' : '0.94rem',
                  color: isNews ? '#00D9F5' : '#F5F5F5',
                  lineHeight: 1.2,
                }}
              >
                {post.display_name}
              </span>
              {post.is_verified === 1 && <BadgeCheck size={15} color={isNews ? '#00D9F5' : '#FFC400'} />}
              <span style={{ fontSize: '0.78rem', color: '#A9A6BA' }}>@{post.username}</span>
              {isNews && (
                <span className="badge badge-cyan">
                  <Newspaper size={11} /> {post.news_source || 'Auto News'}
                </span>
              )}
              {post.group_name && <span className="badge badge-purple">{post.group_name}</span>}
              {post.page_name && <span className="badge badge-gold">{post.page_name}</span>}
            </div>
            <div style={{ fontSize: '0.73rem', color: '#9A96AE', marginTop: 2 }}>
              {post.mc_alias ? `${post.mc_alias} • ` : ''}
              {formatTime(post.created_at)}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', flexShrink: 0 }}>
          {isNews && (
            <button type="button" className="btn btn-sm btn-cyan" onClick={handleTranslate} disabled={translating}>
              <Languages size={13} />
              {translating ? '...' : translatedText && !showOriginal ? 'Ver original' : `Traducir (${lang.toUpperCase()})`}
            </button>
          )}
          {post.user_id !== user.id && post.is_bot !== 1 && onOpenDirectChat && (
            <button type="button" className="btn btn-sm" onClick={startPrivateChat} title="Enviar mensaje privado">
              <MessageSquare size={14} color="#00D9F5" />
            </button>
          )}
          {post.user_id === user.id && (
            <button type="button" className="btn btn-sm" onClick={handleDelete} title="Eliminar">
              <Trash2 size={14} color="#F32991" />
            </button>
          )}
        </div>
      </div>

      {/* Text Content */}
      {displayedContent && (
        <p
          style={{
            whiteSpace: 'pre-wrap',
            lineHeight: 1.62,
            margin: '12px 0 10px',
            fontSize: isNews ? '0.93rem' : '0.94rem',
            color: '#F0EEF7',
          }}
        >
          {displayedContent}
        </p>
      )}

      {/* Media Content */}
      {post.media_url && (post.media_type === 'image' || post.media_type === 'gif') && (
        <div className="post-media-frame">
          <img src={post.media_url} alt="Post media" />
        </div>
      )}

      {post.media_url && post.media_type === 'video' && (
        <div className="post-media-frame">
          <video src={post.media_url} controls />
        </div>
      )}

      {post.media_url && post.media_type === 'audio' && (
        <div className="post-audio-deck">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
            <span className="font-label" style={{ fontSize: '0.72rem', color: '#FFC400' }}>
              🎧 Beat / Audio de {post.display_name}
            </span>
            <button
              type="button"
              className="btn btn-gold btn-sm"
              onClick={() =>
                playTrack({
                  id: `post-${post.id}`,
                  title: post.content?.slice(0, 36) || `Beat by ${post.display_name}`,
                  artist: post.display_name,
                  audio_url: post.media_url,
                  bpm: 90,
                })
              }
            >
              <Play size={13} /> Sonar en Boombox
            </button>
          </div>
          <audio src={post.media_url} controls style={{ width: '100%', height: 36 }} />
        </div>
      )}

      {/* Link Preview Card */}
      {post.link_url && (
        <a
          href={post.link_url}
          target="_blank"
          rel="noreferrer"
          className="post-link-preview"
        >
          <div style={{ minWidth: 0 }}>
            <div className="font-label" style={{ fontSize: '0.66rem', color: '#00D9F5' }}>
              {post.link_domain || 'LINK EXTERNO'}
            </div>
            <div
              style={{
                fontWeight: 600,
                fontSize: '0.88rem',
                color: '#F5F5F5',
                marginTop: 2,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {post.link_title || post.link_url}
            </div>
          </div>
          <ExternalLink size={16} color="#FFC400" style={{ flexShrink: 0 }} />
        </a>
      )}

      {/* Action Bar */}
      <div className="post-actions">
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <button
            type="button"
            className={`btn btn-sm ${viewerReaction === 'fire' ? 'btn-gold' : ''}`}
            onClick={() => react('fire')}
          >
            <Flame size={14} color={viewerReaction === 'fire' ? '#09090D' : '#FFC400'} /> {likesCount}
          </button>
          <button
            type="button"
            className={`btn btn-sm ${viewerReaction === 'mic' ? 'btn-pink' : ''}`}
            onClick={() => react('mic')}
            title="Barras!"
          >
            <Mic size={14} color={viewerReaction === 'mic' ? '#FFFFFF' : '#F32991'} />
          </button>
          <button
            type="button"
            className={`btn btn-sm ${viewerReaction === 'crown' ? 'btn-cyan' : ''}`}
            onClick={() => react('crown')}
            title="Respect!"
          >
            <Crown size={14} color={viewerReaction === 'crown' ? '#09090D' : '#00D9F5'} />
          </button>
          <button type="button" className="btn btn-sm" onClick={() => setShowComments(!showComments)}>
            <MessageCircle size={14} color="#A970FF" /> {comments.length} {t.feed.comments}
          </button>
        </div>

        <button type="button" className="btn btn-sm" onClick={repost}>
          <Repeat2 size={14} color="#00D9F5" /> {t.feed.repost} ({repostsCount})
        </button>
      </div>

      {/* Comments Drawer */}
      {showComments && (
        <div style={{ marginTop: 12, paddingTop: 11, borderTop: '1px solid rgba(255,255,255,0.07)', display: 'grid', gap: 9 }}>
          {comments.map((c) => (
            <div
              key={c.id}
              style={{
                display: 'flex',
                gap: 9,
                alignItems: 'flex-start',
                background: '#0F0E15',
                border: '1px solid rgba(255,255,255,0.06)',
                padding: '9px 11px',
                borderRadius: 11,
              }}
            >
              <img
                src={c.avatar_url}
                alt={c.display_name}
                style={{ width: 28, height: 28, borderRadius: 8, objectFit: 'cover', flexShrink: 0 }}
              />
              <div style={{ fontSize: '0.84rem', lineHeight: 1.42 }}>
                <span style={{ fontWeight: 700, color: '#FFC400' }}>{c.display_name} </span>
                <span style={{ color: '#F0EEF7' }}>{c.content}</span>
              </div>
            </div>
          ))}

          <form onSubmit={submitComment} style={{ display: 'flex', gap: 7 }}>
            <input
              className="input"
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              placeholder={t.feed.writeComment}
            />
            <button type="submit" className="btn btn-gold btn-sm">
              <Send size={14} />
            </button>
          </form>
        </div>
      )}
    </article>
  );
}
