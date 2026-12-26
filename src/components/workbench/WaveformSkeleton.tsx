/**
 * Custom Light-Curve Waveform Shimmer Skeleton
 * Replaces generic gray boxes with a calibrated photometric trace shimmer during target streaming.
 */

import React from 'react';

interface WaveformSkeletonProps {
  label?: string;
  heightClass?: string;
}

export const WaveformSkeleton: React.FC<WaveformSkeletonProps> = ({
  label = 'Streaming photometric telemetry...',
  heightClass = 'h-56',
}) => {
  return (
    <div
      className={`w-full ${heightClass} rounded-lg bg-[#060911] border border-[rgba(148,163,184,0.12)] waveform-shimmer flex flex-col items-center justify-center p-6`}
    >
      <svg
        viewBox="0 0 420 72"
        className="w-full max-w-md h-16 opacity-60"
        fill="none"
        aria-hidden="true"
      >
        <line x1="0" y1="22" x2="420" y2="22" stroke="rgba(148,163,184,0.16)" strokeDasharray="3 4" />
        <path
          d="M 0 22 L 58 22 C 66 22 72 56 82 56 L 98 56 C 108 56 114 22 122 22 L 238 22 C 246 22 252 56 262 56 L 278 56 C 288 56 294 22 302 22 L 420 22"
          stroke="#38BDF8"
          strokeOpacity="0.45"
          strokeWidth="1.75"
        />
        <circle cx="90" cy="56" r="2.5" fill="#F59E0B" fillOpacity="0.6" />
        <circle cx="270" cy="56" r="2.5" fill="#F59E0B" fillOpacity="0.6" />
      </svg>
      <div className="mt-2 text-[11px] font-mono text-[#64748B]">{label}</div>
    </div>
  );
};
