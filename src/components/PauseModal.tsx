import React from 'react';
import {
  Battery,
  FileText,
  Home,
  KeyRound,
  LogOut,
  Play,
  RotateCcw,
  Shield,
  Users,
} from 'lucide-react';
import { HudSnapshot } from '../game/types';
import { GameSettings } from '../game/settings';
import { SettingsPanel } from './SettingsPanel';

interface PauseModalProps {
  hud: HudSnapshot;
  settings: GameSettings;
  onResume: () => void;
  onRestart: () => void;
  onReturnToTitle: () => void;
  onLeaveMultiplayer?: () => void;
  onUpdateSettings: (patch: Partial<GameSettings>) => void;
  onToggleMute: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  hud,
  settings,
  onResume,
  onRestart,
  onReturnToTitle,
  onLeaveMultiplayer,
  onUpdateSettings,
  onToggleMute,
}) => {
  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-3 sm:p-5 bg-[#050807]/88"
      data-testid="pause-modal"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={hud.isMultiplayer ? 'Match Menu' : 'Game Paused'}
        className="ward-modal-reveal w-full max-w-2xl max-h-[92vh] overflow-y-auto modal-scroll bg-[#121715] border border-[#3d4c43] p-4 sm:p-6 shadow-2xl"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#2b352f] pb-3 mb-4">
          <h2 className="font-display text-2xl sm:text-3xl tracking-[0.12em] uppercase text-[#e0dcc9]">
            {hud.isMultiplayer ? 'Match Menu' : 'Paused'}
          </h2>
          <div className="flex flex-wrap items-center gap-2 font-mono-tech text-[11px] text-[#8d968a] uppercase">
            <span className="truncate">{hud.zoneLabel}</span>
            <span className="text-[#3f4b44]" aria-hidden="true">|</span>
            <span data-testid="pause-map-seed" className="text-[#d4c481]">
              {hud.mapSeedCode}
            </span>
            <span className="hidden sm:inline text-[#a6b4aa]">
              · {hud.layoutTopologyLabel}
            </span>
          </div>
        </div>

        {hud.isMultiplayer && (
          <p className="mb-3.5 text-xs font-document text-[#b0aa94]">
            The LAN match continues live on the host server while this menu is open.
          </p>
        )}

        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
          {/* Left column: Status summary & primary navigation */}
          <div className="md:col-span-5 flex flex-col justify-start gap-3.5">
            <div className="grid grid-cols-3 md:grid-cols-1 gap-2 text-center md:text-left">
              {hud.isMultiplayer ? (
                <>
                  <div className="bg-[#0c110f] border border-[#28322c] py-2 px-3 flex flex-col md:flex-row md:items-center md:justify-between">
                    <div className="inline-flex items-center justify-center md:justify-start gap-1.5 font-mono-tech text-[10px] uppercase tracking-widest text-[#889286]">
                      <Shield className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Mode</span>
                    </div>
                    <div
                      data-testid="pause-mode-value"
                      className={`font-mono-tech text-xs uppercase tracking-wider ${
                        hud.isCustomMatch ? 'text-[#9ec3d9]' : 'text-[#d4c481]'
                      }`}
                    >
                      {hud.isCustomMatch ? 'Custom' : hud.matchModeShortTag}
                    </div>
                  </div>
                  <div className="bg-[#0c110f] border border-[#28322c] py-2 px-3 flex flex-col md:flex-row md:items-center md:justify-between">
                    <div className="inline-flex items-center justify-center md:justify-start gap-1.5 font-mono-tech text-[10px] uppercase tracking-widest text-[#889286]">
                      <Users className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Alive</span>
                    </div>
                    <div className="font-mono-tech text-base text-[#dcd7c4] tabular-nums">
                      {hud.aliveCount}/{hud.totalPlayers}
                    </div>
                  </div>
                  <div className="bg-[#0c110f] border border-[#28322c] py-2 px-3 flex flex-col md:flex-row md:items-center md:justify-between">
                    <div className="font-mono-tech text-[10px] uppercase tracking-widest text-[#889286]">
                      Status
                    </div>
                    <div className="font-mono-tech text-sm text-[#d4c481]">
                      {hud.isGhost ? 'Ghost' : 'Alive'}
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <div className="bg-[#0c110f] border border-[#28322c] py-2 px-3 flex flex-col md:flex-row md:items-center md:justify-between">
                    <div className="inline-flex items-center justify-center md:justify-start gap-1.5 font-mono-tech text-[10px] uppercase tracking-widest text-[#889286]">
                      <Battery className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Cell</span>
                    </div>
                    <div className="font-mono-tech text-base text-[#dcd7c4] tabular-nums">
                      {hud.battery}%
                    </div>
                  </div>
                  <div className="bg-[#0c110f] border border-[#28322c] py-2 px-3 flex flex-col md:flex-row md:items-center md:justify-between">
                    <div className="inline-flex items-center justify-center md:justify-start gap-1.5 font-mono-tech text-[10px] uppercase tracking-widest text-[#889286]">
                      <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Keys</span>
                    </div>
                    <div className="font-mono-tech text-base text-[#d4c481] tabular-nums">
                      {hud.keys.length}/2
                    </div>
                  </div>
                  <div className="bg-[#0c110f] border border-[#28322c] py-2 px-3 flex flex-col md:flex-row md:items-center md:justify-between">
                    <div className="inline-flex items-center justify-center md:justify-start gap-1.5 font-mono-tech text-[10px] uppercase tracking-widest text-[#889286]">
                      <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Logs</span>
                    </div>
                    <div className="font-mono-tech text-base text-[#dcd7c4] tabular-nums">
                      {hud.notesFoundCount}/{hud.totalNotesCount}
                    </div>
                  </div>
                </>
              )}
            </div>

            <div className="flex flex-col gap-2">
              <button
                type="button"
                data-testid="pause-resume-btn"
                onClick={onResume}
                className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 bg-[#3b5044] hover:bg-[#496254] text-[#ebe7d8] font-display text-lg tracking-[0.12em] uppercase border border-[#657d6e] cursor-pointer"
              >
                <Play className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{hud.isMultiplayer ? 'Return' : 'Resume'}</span>
              </button>

              {hud.isMultiplayer ? (
                <button
                  type="button"
                  onClick={onLeaveMultiplayer}
                  className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 bg-[#261715] hover:bg-[#35201d] text-[#e3a392] font-display text-base tracking-[0.12em] uppercase border border-[#693a30] cursor-pointer"
                >
                  <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Leave</span>
                </button>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={onRestart}
                    title="Restart exploration"
                    className="min-h-[42px] inline-flex items-center justify-center gap-1.5 bg-[#1a211e] hover:bg-[#242e2a] text-[#cfcbb8] font-display text-sm tracking-[0.1em] uppercase border border-[#39463e] cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>Restart</span>
                  </button>
                  <button
                    type="button"
                    onClick={onReturnToTitle}
                    title="Return to title screen"
                    className="min-h-[42px] inline-flex items-center justify-center gap-1.5 bg-[#1a211e] hover:bg-[#242e2a] text-[#cfcbb8] font-display text-sm tracking-[0.1em] uppercase border border-[#39463e] cursor-pointer"
                  >
                    <Home className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>Title</span>
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Right column: Full Stage 04 Audio Mixer & Accessibility Settings */}
          <div className="md:col-span-7">
            <SettingsPanel
              settings={settings}
              isMuted={hud.isMuted}
              compact
              onUpdateSettings={onUpdateSettings}
              onToggleMute={onToggleMute}
            />
          </div>
        </div>
      </div>
    </div>
  );
};
