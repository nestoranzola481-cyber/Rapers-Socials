import React from 'react';

/**
 * Animated Hip-Hop Music Equalizer Bars (reacts to isPlaying state)
 */
export function EqualizerBars({ playing = false, color = '#FFC400', height = 22 }) {
  const bars = [0.45, 0.9, 0.6, 1, 0.55, 0.85, 0.4];
  return (
    <div
      style={{
        display: 'inline-flex',
        alignItems: 'flex-end',
        gap: 2.5,
        height,
        padding: '0 3px',
      }}
      aria-hidden="true"
    >
      {bars.map((amp, idx) => (
        <span
          key={idx}
          className={playing ? 'eq-bar-active' : ''}
          style={{
            width: 3,
            height: playing ? `${Math.round(amp * 100)}%` : '28%',
            borderRadius: 99,
            background: idx % 3 === 0 ? color : idx % 3 === 1 ? '#8B20FF' : '#00D9F5',
            animationDelay: `${idx * 0.11}s`,
            transition: 'height 0.25s ease',
          }}
        />
      ))}
    </div>
  );
}

/**
 * Vibrant Graffiti Street Banner for dedicated section headers
 */
export function GraffitiSectionBanner({
  title,
  subtitle,
  badge,
  accent = '#FFC400',
  secondary = '#8B20FF',
  tertiary = '#00D9F5',
  rightSlot = null,
}) {
  return (
    <div
      className="graffiti-banner"
      style={{
        position: 'relative',
        overflow: 'hidden',
        borderRadius: 22,
        padding: '22px 24px',
        marginBottom: 20,
        border: `1px solid ${accent}55`,
        background: `radial-gradient(circle at 8% 20%, ${secondary}33, transparent 45%), radial-gradient(circle at 92% 80%, ${tertiary}2c, transparent 48%), linear-gradient(135deg, #13131b 0%, #1d1429 55%, #111117 100%)`,
        boxShadow: `0 12px 38px rgba(0,0,0,0.45), inset 0 1px 0 rgba(255,255,255,0.08)`,
      }}
    >
      {/* Decorative Graffiti Spray Drips & Brick/Tag SVG Overlay */}
      <svg
        viewBox="0 0 800 180"
        preserveAspectRatio="none"
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          opacity: 0.22,
          pointerEvents: 'none',
        }}
      >
        <defs>
          <pattern id="brickPattern" width="64" height="32" patternUnits="userSpaceOnUse">
            <path d="M 0 16 L 64 16 M 32 0 L 32 16 M 0 16 L 0 32 M 64 16 L 64 32" stroke="#ffffff" strokeWidth="0.6" opacity="0.22" fill="none" />
          </pattern>
        </defs>
        <rect width="800" height="180" fill="url(#brickPattern)" />
        {/* Spray paint drips */}
        <path
          d="M 40 0 L 40 48 Q 40 56 44 56 Q 48 56 48 48 L 48 0 Z M 64 0 L 64 26 Q 64 32 68 32 Q 72 32 72 26 L 72 0 Z M 720 0 L 720 62 Q 720 70 725 70 Q 730 70 730 62 L 730 0 Z"
          fill={secondary}
        />
        <circle cx="695" cy="95" r="78" fill="none" stroke={accent} strokeWidth="6" strokeDasharray="18 10" />
        <circle cx="695" cy="95" r="46" fill="none" stroke={tertiary} strokeWidth="3" />
      </svg>

      <div
        style={{
          position: 'relative',
          zIndex: 1,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 16,
          flexWrap: 'wrap',
        }}
      >
        <div>
          {badge && (
            <div
              className="badge"
              style={{
                background: `${accent}26`,
                color: accent,
                border: `1px solid ${accent}66`,
                marginBottom: 8,
              }}
            >
              {badge}
            </div>
          )}
          <h1
            className="font-graffiti"
            style={{
              margin: 0,
              fontSize: 'clamp(1.65rem, 3.2vw, 2.35rem)',
              lineHeight: 1.1,
              color: '#ffffff',
              textShadow: `3px 3px 0 ${secondary}, -1px -1px 0 ${tertiary}66`,
              letterSpacing: '0.02em',
            }}
          >
            {title}
          </h1>
          {subtitle && (
            <p style={{ margin: '8px 0 0 0', fontSize: '0.92rem', color: '#d4d4d8', maxWidth: 680 }}>
              {subtitle}
            </p>
          )}
        </div>

        {rightSlot && <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>{rightSlot}</div>}
      </div>
    </div>
  );
}
