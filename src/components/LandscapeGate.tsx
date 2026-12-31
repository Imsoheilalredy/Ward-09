import React, { useState } from 'react';
import { requestLandscapeOrientationLock } from '../game/settings';

interface LandscapeGateProps {
  onDismissFallback: () => void;
}

/**
 * Mobile Landscape Enforcement Overlay:
 * Displayed when the Mobile profile is active while the device is held in portrait.
 * Invokes browser Fullscreen + ScreenOrientation.lock('landscape') on user gesture,
 * with a clean fallback if the mobile browser does not permit programmatic locking.
 */
export const LandscapeGate: React.FC<LandscapeGateProps> = ({ onDismissFallback }) => {
  const [lockAttempted, setLockAttempted] = useState(false);

  const handleLockLandscape = async () => {
    setLockAttempted(true);
    await requestLandscapeOrientationLock();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-[#070a09]/96"
      data-testid="landscape-gate"
      role="dialog"
      aria-modal="true"
      aria-label="Rotate Device to Landscape"
    >
      <div className="w-full max-w-sm bg-[#111614] border border-[#3e4e44] p-6 text-center ward-modal-reveal">
        <div className="font-mono-tech text-[10px] uppercase tracking-[0.22em] text-[#8d968a]">
          Ward 09 · Mobile Landscape Mode
        </div>

        {/* Minimalist rotate-phone institutional diagram */}
        <div className="my-5 flex items-center justify-center">
          <svg
            viewBox="0 0 120 72"
            className="w-28 h-16 text-[#c9bd80]"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            aria-hidden="true"
          >
            <rect x="14" y="10" width="28" height="50" rx="3" stroke="#5b6a61" />
            <circle cx="28" cy="53" r="1.5" fill="#5b6a61" />
            <path d="M48 35h20" strokeDasharray="3 3" stroke="#8d968a" />
            <path d="M63 29l6 6-6 6" stroke="#c9bd80" />
            <rect x="74" y="21" width="38" height="26" rx="3" stroke="#c9bd80" />
            <circle cx="106" cy="34" r="1.5" fill="#c9bd80" />
          </svg>
        </div>

        <h2 className="font-display text-3xl tracking-[0.1em] uppercase text-[#e4e0cd]">
          Rotate to Landscape
        </h2>

        <p className="mt-2.5 font-document text-xs leading-relaxed text-[#a8aba0]">
          WARD 09 is calibrated for horizontal wide-view survival on mobile devices. Turn your screen sideways for the full corridor view and thumb controls.
        </p>

        <div className="mt-5 flex flex-col gap-2.5">
          <button
            type="button"
            data-testid="lock-landscape-btn"
            onClick={handleLockLandscape}
            className="w-full min-h-[46px] px-4 py-2.5 bg-[#3e5246] hover:bg-[#4b6355] text-[#ede9d8] font-display text-lg tracking-[0.12em] uppercase border border-[#6e8577] cursor-pointer"
          >
            Lock Landscape &amp; Fullscreen
          </button>

          <button
            type="button"
            data-testid="dismiss-landscape-btn"
            onClick={onDismissFallback}
            className="w-full min-h-[40px] px-4 py-2 bg-[#161d1a] hover:bg-[#1f2924] text-[#9ea79b] font-mono-tech text-xs uppercase tracking-wider border border-[#323e37] cursor-pointer"
          >
            Continue Anyway
          </button>
        </div>

        {lockAttempted && (
          <div className="mt-3 font-mono-tech text-[11px] text-[#95a093]">
            If automatic rotation is disabled on your device, physically rotate your phone to landscape.
          </div>
        )}
      </div>
    </div>
  );
};
