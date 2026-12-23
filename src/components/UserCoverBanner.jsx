import React from 'react';
import { useAuth } from '../context/AuthContext';

/**
 * Compact Editorial Section Header backed by the user's own chosen profile cover (PNG/GIF/Video)
 * and wall theme, unified with Rappers Socials brand identity.
 */
export default function UserCoverBanner({ title, subtitle, badge, rightSlot = null }) {
  const { user } = useAuth();
  const theme = user?.wall_theme || {};
  const accent = theme.accent || '#FFC400';

  return (
    <div
      className="section-banner"
      style={{
        borderColor: `${accent}55`,
        background: theme.bgGradient || 'linear-gradient(135deg, #191525 0%, #15141B 60%, #09090D 100%)',
      }}
    >
      {/* User's Chosen Cover Backdrop (Image, GIF or Looping Video) */}
      {user?.cover_url && user.cover_type === 'video' ? (
        <video
          src={user.cover_url}
          autoPlay
          loop
          muted
          playsInline
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            opacity: 0.3,
            pointerEvents: 'none',
          }}
        />
      ) : user?.cover_url ? (
        <img
          src={user.cover_url}
          alt=""
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            opacity: 0.3,
            pointerEvents: 'none',
          }}
        />
      ) : null}

      {/* Dark street scrim for sharp legibility */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background:
            'linear-gradient(95deg, rgba(9,9,13,0.92) 0%, rgba(21,20,27,0.74) 55%, rgba(9,9,13,0.9) 100%)',
          pointerEvents: 'none',
        }}
      />

      <div
        style={{
          position: 'relative',
          zIndex: 1,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          flexWrap: 'wrap',
        }}
      >
        <div style={{ minWidth: 0 }}>
          {badge && (
            <span
              className="badge"
              style={{
                background: `${accent}22`,
                color: accent,
                border: `1px solid ${accent}60`,
                marginBottom: 4,
              }}
            >
              {badge}
            </span>
          )}
          <h1
            className="font-display"
            style={{
              margin: 0,
              fontSize: 'clamp(1.28rem, 4.2vw, 1.85rem)',
              lineHeight: 1.06,
              color: '#F5F5F5',
              textShadow: '0 2px 10px rgba(0,0,0,0.55)',
            }}
          >
            {title}
          </h1>
          {subtitle && (
            <p style={{ margin: '3px 0 0 0', fontSize: '0.8rem', color: '#C8C5D6' }}>{subtitle}</p>
          )}
        </div>

        {rightSlot && <div className="banner-actions">{rightSlot}</div>}
      </div>
    </div>
  );
}
