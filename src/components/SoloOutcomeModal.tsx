import React from 'react';
import { Dices, Home, RotateCcw, Skull, Trophy } from 'lucide-react';
import { HudSnapshot } from '../game/types';

interface SoloOutcomeModalProps {
  outcome: 'escaped' | 'caught';
  stats: NonNullable<HudSnapshot['soloOutcomeStats']>;
  onRetrySameSeed: () => void;
  onNewSeed: () => void;
  onReturnToTitle: () => void;
}

function formatDuration(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

export const SoloOutcomeModal: React.FC<SoloOutcomeModalProps> = ({
  outcome,
  stats,
  onRetrySameSeed,
  onNewSeed,
  onReturnToTitle,
}) => {
  const won = outcome === 'escaped';

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-3 sm:p-6 bg-[#050807]/92">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={won ? 'Solo Escape Victory' : 'Solo Defeat'}
        data-testid="solo-outcome-modal"
        data-outcome={won ? 'victory' : 'defeat'}
        className={`ward-modal-reveal w-full max-w-xl max-h-[92vh] overflow-y-auto modal-scroll bg-[#111614] border p-5 sm:p-7 ${
          won
            ? 'border-[#6d7a5e] border-t-4 border-t-[#c9bd80]'
            : 'border-[#5a3b34] border-t-4 border-t-[#b85a44]'
        }`}
      >
        <div className="border-b border-[#2b352f] pb-4 mb-5">
          <div className="flex flex-wrap items-center justify-between gap-2 font-mono-tech text-[11px] uppercase tracking-[0.14em] text-[#8d968a]">
            <span>{stats.modeLabel}</span>
            <span className="text-[#ded297]">
              {stats.seedCode} · {stats.topologyLabel}
            </span>
          </div>

          <h2
            className={`flex items-center gap-3 font-display text-3xl sm:text-4xl tracking-[0.1em] uppercase mt-2 ${
              won ? 'text-[#ded297]' : 'text-[#d97e68]'
            }`}
          >
            {won ? (
              <Trophy className="w-8 h-8 shrink-0" aria-hidden="true" />
            ) : (
              <Skull className="w-8 h-8 shrink-0" aria-hidden="true" />
            )}
            <span>{won ? 'Escaped Ward 09' : 'Caught by The Patient'}</span>
          </h2>

          <p className="mt-2 font-document text-sm text-[#b9b6a7] leading-relaxed">
            {won
              ? 'You restored the B1 Emergency Breaker and made it back out through the Reception South Exit alive.'
              : 'The Patient tracked you down in the dark corridors of Ward 09.'}
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mb-6 text-center">
          <div className="bg-[#0b100e] border border-[#28322c] py-2.5 px-2">
            <div className="font-mono-tech text-[10px] uppercase tracking-widest text-[#889286]">
              Time
            </div>
            <div className="font-mono-tech text-lg text-[#dcd7c4] tabular-nums mt-0.5">
              {formatDuration(stats.survivalTimeSec)}
            </div>
          </div>
          <div className="bg-[#0b100e] border border-[#28322c] py-2.5 px-2">
            <div className="font-mono-tech text-[10px] uppercase tracking-widest text-[#889286]">
              Patients
            </div>
            <div className="font-mono-tech text-lg text-[#d4c481] tabular-nums mt-0.5">
              {stats.patientCount}
            </div>
          </div>
          <div className="bg-[#0b100e] border border-[#28322c] py-2.5 px-2">
            <div className="font-mono-tech text-[10px] uppercase tracking-widest text-[#889286]">
              Hides / Doors
            </div>
            <div className="font-mono-tech text-lg text-[#c79d7c] tabular-nums mt-0.5">
              {stats.hidesUsed} / {stats.doorsInteracted}
            </div>
          </div>
          <div className="bg-[#0b100e] border border-[#28322c] py-2.5 px-2">
            <div className="font-mono-tech text-[10px] uppercase tracking-widest text-[#889286]">
              Logs Found
            </div>
            <div className="font-mono-tech text-lg text-[#9ac4a4] tabular-nums mt-0.5">
              {stats.notesFound}/{stats.totalNotes}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onRetrySameSeed}
            className="flex-1 min-w-[150px] min-h-[46px] px-4 inline-flex items-center justify-center gap-2 bg-[#3e5246] hover:bg-[#4c6556] text-[#ece8d9] font-display text-lg tracking-[0.1em] uppercase border border-[#728a7b] cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" aria-hidden="true" />
            <span>Retry Seed</span>
          </button>
          <button
            type="button"
            onClick={onNewSeed}
            className="flex-1 min-w-[150px] min-h-[46px] px-4 inline-flex items-center justify-center gap-2 bg-[#1e2723] hover:bg-[#28352f] text-[#dcd7c4] font-display text-lg tracking-[0.1em] uppercase border border-[#425248] cursor-pointer"
          >
            <Dices className="w-4 h-4" aria-hidden="true" />
            <span>New Seed</span>
          </button>
          <button
            type="button"
            onClick={onReturnToTitle}
            className="min-h-[46px] px-4 inline-flex items-center justify-center gap-1.5 bg-[#151c19] hover:bg-[#1f2924] text-[#b4bdb0] font-display text-base tracking-[0.1em] uppercase border border-[#35433b] cursor-pointer"
          >
            <Home className="w-4 h-4" aria-hidden="true" />
            <span>Title</span>
          </button>
        </div>
      </div>
    </div>
  );
};
