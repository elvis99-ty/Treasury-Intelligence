import React from 'react';

const Logo = ({
  size = 'md',
  variant = 'icon', // 'icon' | 'full' | 'horizontal'
  animated = false,
  className = '',
  isDarkMode = true,
}) => {
  // Size mappings (in pixels for the emblem)
  const sizeMap = {
    xs: 20,
    sm: 26,
    md: 36,
    lg: 48,
    xl: 64,
    hero: 96,
  };

  const dim = typeof size === 'number' ? size : sizeMap[size] || 36;

  const Emblem = (
    <svg
      width={dim}
      height={dim}
      viewBox="0 0 512 512"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`${animated ? 'animate-pulse' : ''} drop-shadow-[0_0_12px_rgba(37,99,235,0.35)] shrink-0 transition-transform duration-300 hover:scale-105`}
    >
      <defs>
        <linearGradient id="ti-logo-primary" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#38bdf8" />
          <stop offset="50%" stop-color="#2563eb" />
          <stop offset="100%" stop-color="#1d4ed8" />
        </linearGradient>
        <linearGradient id="ti-logo-cyan" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#67e8f9" />
          <stop offset="100%" stop-color="#0284c7" />
        </linearGradient>
        <linearGradient id="ti-logo-left" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#1e40af" />
          <stop offset="100%" stop-color="#0f172a" />
        </linearGradient>
        <linearGradient id="ti-logo-right" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#3b82f6" />
          <stop offset="100%" stop-color="#1e3a8a" />
        </linearGradient>
      </defs>

      {/* Hexagonal Isometric Vault Shield */}
      <path
        d="M256 42 L422 138 V330 L256 426 L90 330 V138 Z"
        stroke="url(#ti-logo-primary)"
        strokeWidth="10"
        strokeLinejoin="round"
        opacity="0.5"
      />

      {/* Outer Orbit Nodes */}
      <circle cx="256" cy="42" r="12" fill="#38bdf8" />
      <circle cx="422" cy="138" r="9" fill="#38bdf8" opacity="0.85" />
      <circle cx="422" cy="330" r="9" fill="#2563eb" opacity="0.85" />
      <circle cx="256" cy="426" r="12" fill="#2563eb" />
      <circle cx="90" cy="330" r="9" fill="#2563eb" opacity="0.85" />
      <circle cx="90" cy="138" r="9" fill="#38bdf8" opacity="0.85" />

      {/* 3D Vault Top Facet */}
      <path d="M256 94 L376 164 L256 234 L136 164 Z" fill="url(#ti-logo-cyan)" opacity="0.95" />

      {/* 3D Vault Left Pillar */}
      <path d="M136 164 L256 234 V394 L136 324 Z" fill="url(#ti-logo-left)" />

      {/* 3D Vault Right Pillar */}
      <path d="M256 234 L376 164 V324 L256 394 Z" fill="url(#ti-logo-right)" />

      {/* Stylized 'T' & 'I' Monogram Core in Pure White */}
      <path d="M176 142 L336 142 L316 186 L196 186 Z" fill="#ffffff" opacity="0.95" />
      <path d="M236 186 H276 V350 L256 364 L236 350 Z" fill="#ffffff" />

      {/* Interconnected Intelligence Traces */}
      <path d="M256 234 L326 274 V334" stroke="#67e8f9" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="326" cy="334" r="6" fill="#67e8f9" />

      <path d="M256 234 L186 274 V334" stroke="#38bdf8" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="186" cy="334" r="6" fill="#38bdf8" />

      {/* Apex Diamond Node */}
      <polygon points="256,76 268,94 256,112 244,94" fill="#ffffff" />
    </svg>
  );

  if (variant === 'icon') {
    return <div className={`inline-flex items-center justify-center ${className}`}>{Emblem}</div>;
  }

  return (
    <div className={`inline-flex items-center gap-3 select-none ${className}`}>
      {Emblem}
      <div className="flex flex-col leading-none">
        <span
          className={`font-black tracking-tight text-base md:text-lg ${
            isDarkMode ? 'text-white' : 'text-slate-900'
          }`}
        >
          TREASURY
        </span>
        <span className="font-bold tracking-[0.25em] text-[10px] md:text-[11px] text-blue-500 uppercase">
          INTELLIGENCE
        </span>
      </div>
    </div>
  );
};

export default Logo;
