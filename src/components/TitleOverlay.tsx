import React from 'react';
import { Play, Settings, Users } from 'lucide-react';
import { PlatformProfile } from '../game/settings';

interface TitleOverlayProps {
  onStart: () => void;
  onOpenMultiplayer: () => void;
  onOpenSettings: () => void;
  platformProfile: PlatformProfile;
}

export const TitleOverlay: React.FC<TitleOverlayProps> = ({
  onStart,
  onOpenMultiplayer,
  onOpenSettings,
  platformProfile,
}) => {
  const isMobile = platformProfile === 'mobile';

  // === DEDICATED MOBILE LANDSCAPE TITLE PROFILE ===
  if (isMobile) {
    return (
      <div
        className="fixed inset-0 z-20 flex flex-col justify-between px-5 py-3.5 safe-x safe-top safe-bottom"
        data-testid="title-screen-mobile"
        style={{
          background:
            'linear-gradient(96deg, rgba(6, 9, 8, 0.94) 0%, rgba(7, 11, 10, 0.82) 52%, rgba(7, 10, 9, 0.42) 100%)',
        }}
      >
        <div className="flex items-center justify-between text-[11px] tracking-[0.2em] text-[#9aa397] font-mono-tech uppercase">
          <span>St. Jude Psychiatric Annex · Mobile Landscape</span>
          <span className="text-[#c7b97c]">Wing B-01</span>
        </div>

        <div className="my-auto grid grid-cols-12 gap-5 items-center">
          {/* Left column: Compact institutional plaque */}
          <div className="col-span-7">
            <div className="bg-[#0e1411]/88 border border-[#4c5c52] px-4 py-3 max-w-[360px]">
              <div className="flex items-baseline justify-between gap-2 border-b border-[#344239] pb-1.5">
                <h1 className="font-display text-4xl tracking-[0.14em] uppercase text-[#e3dfd0] leading-none">
                  WARD 09
                </h1>
                <span className="font-mono-tech text-xs px-2 py-0.5 bg-[#222f28] border border-[#4f6157] text-[#d0c282]">
                  B-01
                </span>
              </div>
              <div className="mt-1.5 font-document text-[11px] tracking-[0.12em] uppercase text-[#98a395]">
                Abandoned Psychiatric Facility
              </div>
            </div>

            <p className="mt-2.5 font-document text-xs text-[#b7b6a8] leading-relaxed max-w-[340px]">
              Last Survivor Wins over local Wi-Fi (2–8 players). Hide in dark lockers and outlast The Patient.
            </p>
          </div>

          {/* Right column: Landscape ergonomic icon-led action stack */}
          <div className="col-span-5 flex flex-col gap-2 max-w-[230px] ml-auto w-full">
            <button
              type="button"
              data-testid="open-multiplayer-btn"
              onClick={onOpenMultiplayer}
              className="w-full min-h-[46px] px-4 py-2 inline-flex items-center justify-center gap-2 bg-[#3e5246] hover:bg-[#4b6355] active:bg-[#33443a] text-[#e8e5d5] font-display text-base tracking-[0.1em] uppercase border border-[#6e8577] cursor-pointer whitespace-nowrap"
            >
              <Users className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Multiplayer</span>
            </button>

            <button
              type="button"
              data-start="true"
              onClick={onStart}
              className="w-full min-h-[44px] px-4 py-2 inline-flex items-center justify-center gap-2 bg-[#151c19]/92 hover:bg-[#1f2924] text-[#d5d1be] font-display text-base tracking-[0.12em] uppercase border border-[#44544a] cursor-pointer"
            >
              <Play className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Solo</span>
            </button>

            <button
              type="button"
              data-testid="open-settings-btn"
              aria-label="Audio and settings"
              title="Settings"
              onClick={onOpenSettings}
              className="w-full min-h-[44px] px-4 py-1.5 inline-flex items-center justify-center gap-2 bg-[#101613]/92 hover:bg-[#1a241f] text-[#b4bdb0] font-mono-tech text-xs tracking-[0.14em] uppercase border border-[#35433b] cursor-pointer"
            >
              <Settings className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Settings</span>
            </button>
          </div>
        </div>

        <div className="text-[11px] font-mono-tech text-[#879084] tracking-wide truncate">
          Touch Controls · Landscape Mode
        </div>
      </div>
    );
  }

  // === DEDICATED DESKTOP WIDESCREEN TITLE PROFILE ===
  return (
    <div
      className="fixed inset-0 z-20 flex flex-col justify-between p-8 md:p-14"
      data-testid="title-screen-desktop"
      style={{
        background:
          'linear-gradient(95deg, rgba(6, 9, 8, 0.94) 0%, rgba(7, 11, 10, 0.78) 42%, rgba(7, 10, 9, 0.24) 76%, rgba(6, 9, 8, 0.45) 100%)',
      }}
    >
      {/* Top quiet clinical index */}
      <div className="flex items-center justify-between text-xs tracking-[0.22em] text-[#9aa397] font-mono-tech uppercase">
        <span>St. Jude Psychiatric Annex · Sector B</span>
        <span className="text-[#7d867b]">LAN Survival Horror · 2–8 Players</span>
      </div>

      {/* Main asymmetric left-aligned institutional title lockup */}
      <div className="my-auto max-w-2xl ward-modal-reveal">
        {/* Institutional Brass-Rivet Plaque with Vintage Horror Typography */}
        <div className="relative bg-[#0f1512]/88 border border-[#4c5c52] p-6 max-w-[430px] mb-6">
          <div className="pointer-events-none absolute inset-[6px] border border-[#2d3832]" />
          <span className="absolute top-2.5 left-2.5 w-1.5 h-1.5 rounded-full bg-[#5e6b62]" />
          <span className="absolute top-2.5 right-2.5 w-1.5 h-1.5 rounded-full bg-[#5e6b62]" />
          <span className="absolute bottom-2.5 left-2.5 w-1.5 h-1.5 rounded-full bg-[#5e6b62]" />
          <span className="absolute bottom-2.5 right-2.5 w-1.5 h-1.5 rounded-full bg-[#5e6b62]" />

          <div className="relative flex items-center justify-between gap-4 border-b border-[#405047] pb-4">
            <h1 className="font-display text-6xl tracking-[0.12em] uppercase text-[#dfdacc] leading-none">
              WARD 09
            </h1>
            <div className="bg-[#233029] border border-[#52655a] px-3 py-1.5 text-center shrink-0">
              <div className="font-mono-tech text-[10px] tracking-[0.2em] uppercase text-[#95a398]">
                Wing
              </div>
              <div className="font-mono-tech text-xl font-medium text-[#d1c382] leading-tight">
                B-01
              </div>
            </div>
          </div>

          <div className="relative pt-3 font-document text-xs tracking-[0.18em] uppercase text-[#9aa497]">
            Abandoned Psychiatric Facility
          </div>
        </div>

        <p className="font-document text-sm sm:text-[15px] text-[#c0beb0] leading-relaxed mb-7 max-w-md">
          Last Survivor Wins over local Wi-Fi (2–8 players, 4–8 recommended). Survive sudden electrical blackouts, conceal yourself in dark corridors, and outlast multiple independent instances of The Patient.
        </p>

        <div className="flex flex-wrap sm:flex-nowrap items-center gap-3">
          <button
            type="button"
            data-testid="open-multiplayer-btn"
            onClick={onOpenMultiplayer}
            className="min-h-[48px] px-6 py-3 inline-flex items-center gap-2.5 bg-[#3e5246] hover:bg-[#4b6355] active:bg-[#33443a] text-[#ece8d9] font-display text-xl tracking-[0.12em] uppercase border border-[#6e8577] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c7b97c] whitespace-nowrap"
          >
            <Users className="w-5 h-5 shrink-0" aria-hidden="true" />
            <span>Multiplayer</span>
          </button>

          <button
            type="button"
            data-start="true"
            onClick={onStart}
            className="min-h-[48px] px-5 py-3 inline-flex items-center gap-2 bg-[#151c19]/92 hover:bg-[#1f2924] active:bg-[#111714] text-[#d5d1be] font-display text-lg tracking-[0.12em] uppercase border border-[#44544a] transition-colors cursor-pointer whitespace-nowrap"
          >
            <Play className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Solo</span>
          </button>

          <button
            type="button"
            data-testid="open-settings-btn"
            aria-label="Settings"
            title="Audio, sensitivity & accessibility settings"
            onClick={onOpenSettings}
            className="w-12 h-12 flex items-center justify-center bg-[#101613]/90 hover:bg-[#1c2621] text-[#b4bdb0] border border-[#35433b] transition-colors cursor-pointer shrink-0"
          >
            <Settings className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-3 text-xs font-mono-tech text-[#899286]">
          Local Wi-Fi · [Enter] Solo
        </div>
      </div>

      {/* Dedicated Desktop Keyboard & Mouse Control Reference */}
      <div className="text-xs font-mono-tech text-[#879084] tracking-wide truncate">
        WASD · Mouse · Shift · Ctrl · E · F · Esc
      </div>
    </div>
  );
};
