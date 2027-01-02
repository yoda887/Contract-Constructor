import React from 'react';

export const BrandLogoMark: React.FC<{ className?: string }> = ({ className = 'w-8 h-8' }) => (
  <svg viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg" className={className} aria-hidden="true">
    <rect x="2" y="2" width="28" height="28" rx="7" fill="#2563EB" />
    <rect x="9.5" y="7.5" width="13" height="17" rx="2.5" fill="#FFFFFF" fillOpacity="0.96" />
    <rect x="12.5" y="12" width="7" height="1.8" rx="0.9" fill="#2563EB" />
    <rect x="12.5" y="15.8" width="7" height="1.8" rx="0.9" fill="#93C5FD" />
    <rect x="12.5" y="19.6" width="4.5" height="1.8" rx="0.9" fill="#93C5FD" />
  </svg>
);
