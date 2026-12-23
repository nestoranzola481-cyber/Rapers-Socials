import React from 'react';

export function ChibiRapperSvg({ size = 76 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 120 120"
      className="chibi-bob"
      style={{ filter: 'drop-shadow(0 6px 14px rgba(0,0,0,0.65))', flexShrink: 0 }}
    >
      {/* Snapback Cap */}
      <path d="M28 42 C28 18, 90 18, 92 42 Z" fill="#8B20FF" stroke="#09090D" strokeWidth="3" />
      <path d="M84 36 L112 38 C114 44, 108 46, 86 44 Z" fill="#FFC400" stroke="#09090D" strokeWidth="2.5" />
      {/* Chibi Head */}
      <circle cx="60" cy="54" r="24" fill="#F2B880" stroke="#09090D" strokeWidth="3" />
      {/* Sunglasses */}
      <rect x="38" y="46" width="19" height="12" rx="4" fill="#09090D" stroke="#00D9F5" strokeWidth="2" />
      <rect x="63" y="46" width="19" height="12" rx="4" fill="#09090D" stroke="#00D9F5" strokeWidth="2" />
      <line x1="57" y1="51" x2="63" y2="51" stroke="#00D9F5" strokeWidth="2" />
      {/* Smile */}
      <path d="M52 65 Q60 72 68 65" fill="none" stroke="#09090D" strokeWidth="2.8" strokeLinecap="round" />
      {/* Oversized Hoodie */}
      <path d="M28 112 C28 80, 92 80, 92 112 Z" fill="#15141B" stroke="#8B20FF" strokeWidth="3" />
      {/* Gold Chain */}
      <path d="M44 82 Q60 98 76 82" fill="none" stroke="#FFC400" strokeWidth="4" strokeLinecap="round" />
      <circle cx="60" cy="96" r="7" fill="#FFC400" stroke="#09090D" strokeWidth="2" />
      <text x="60" y="99" textAnchor="middle" fontSize="9" fontWeight="900" fill="#09090D">$</text>
      {/* Microphone in Hand */}
      <line x1="94" y1="88" x2="103" y2="66" stroke="#F5F5F5" strokeWidth="4.5" strokeLinecap="round" />
      <circle cx="105" cy="61" r="7" fill="#27272a" stroke="#FFC400" strokeWidth="2" />
    </svg>
  );
}

export default function ChibiNotifier({ alert, onClick }) {
  if (!alert) return null;

  return (
    <div className="chibi-toast" onClick={onClick} role="status" aria-live="polite">
      <div
        style={{
          background: 'linear-gradient(135deg, #15141B, #231438)',
          border: '2px solid #FFC400',
          borderRadius: '16px 16px 4px 16px',
          padding: '10px 13px',
          boxShadow: '0 10px 28px rgba(0,0,0,0.7), 0 0 14px rgba(139,32,255,0.28)',
          maxWidth: 230,
        }}
      >
        <div className="font-label" style={{ fontSize: '0.68rem', color: '#FFC400' }}>
          🎤 {alert.title}
        </div>
        {alert.body && (
          <div style={{ fontSize: '0.8rem', color: '#F5F5F5', marginTop: 3, lineHeight: 1.38 }}>
            {alert.body}
          </div>
        )}
      </div>
      <ChibiRapperSvg size={72} />
    </div>
  );
}
