import React, { useState } from 'react';
import { ArrowLeft, Dices, Play } from 'lucide-react';
import {
  CustomMatchConfig,
  DEFAULT_CUSTOM_MATCH_CONFIG,
  MatchModeId,
  resolveDifficultyRules,
} from '../shared/difficulty';
import { formatSeedCode, normalizeMapSeed } from '../shared/hospitalGenerator';
import { DifficultySelector } from './DifficultySelector';

interface SoloSetupModalProps {
  initialSeed: number;
  onStartSolo: (opts: {
    matchMode: MatchModeId;
    customConfig: CustomMatchConfig;
    seed: number;
  }) => void;
  onClose: () => void;
}

export const SoloSetupModal: React.FC<SoloSetupModalProps> = ({
  initialSeed,
  onStartSolo,
  onClose,
}) => {
  const [matchMode, setMatchMode] = useState<MatchModeId>('medium');
  const [customConfig, setCustomConfig] = useState<CustomMatchConfig>({
    ...DEFAULT_CUSTOM_MATCH_CONFIG,
  });
  const [seedInput, setSeedInput] = useState<string>(String(normalizeMapSeed(initialSeed)));

  const parsedNum = Number.parseInt(seedInput.replace(/[^0-9]/g, ''), 10);
  const resolvedSeed = Number.isFinite(parsedNum) && parsedNum > 0
    ? normalizeMapSeed(parsedNum)
    : normalizeMapSeed(initialSeed);
  const previewRules = resolveDifficultyRules(matchMode, customConfig);

  const handleRandomizeSeed = () => {
    const next = normalizeMapSeed(Math.floor(Math.random() * 899999) + 100000);
    setSeedInput(String(next));
  };

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-3 sm:p-5 bg-[#050807]/90">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Solo Survival Setup"
        data-testid="solo-setup-modal"
        className="ward-modal-reveal w-full max-w-4xl max-h-[92vh] overflow-y-auto modal-scroll bg-[#111614] border border-[#3d4c43] p-4 sm:p-6"
      >
        <div className="flex items-baseline justify-between gap-4 border-b border-[#2a342e] pb-3 mb-4">
          <div>
            <div className="font-document text-xs tracking-[0.16em] uppercase text-[#8f998d]">
              100% Offline · Procedural Wing · Escape Protocol
            </div>
            <h2 className="font-display text-2xl sm:text-3xl tracking-[0.1em] uppercase text-[#e2decb] mt-0.5">
              Solo Survival Setup
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Back to title"
            className="min-h-[42px] px-3.5 py-1.5 inline-flex items-center gap-1.5 bg-[#19201d] hover:bg-[#232d28] border border-[#36443c] font-mono-tech text-xs uppercase text-[#b8bfb4] cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Back</span>
          </button>
        </div>

        {/* Map Seed & Objective Card */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5 mb-4">
          <div className="md:col-span-6 bg-[#0c110f] border border-[#2c3831] p-3.5">
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <label
                htmlFor="ward09-solo-seed"
                className="font-mono-tech text-[11px] uppercase tracking-[0.16em] text-[#98a296]"
              >
                Hospital Map Seed
              </label>
              <span className="font-mono-tech text-[11px] text-[#d6c785] tabular-nums">
                {formatSeedCode(resolvedSeed)}
              </span>
            </div>
            <div className="flex items-stretch gap-2">
              <input
                id="ward09-solo-seed"
                data-testid="solo-seed-input"
                type="text"
                maxLength={12}
                value={seedInput}
                onChange={(e) => setSeedInput(e.target.value)}
                placeholder="Enter seed number"
                className="flex-1 min-w-0 min-h-[40px] px-3 py-1.5 bg-[#090d0c] border border-[#38473e] focus:border-[#c9bd80] focus:outline-none text-[#e4e0cd] font-mono-tech text-sm tabular-nums"
              />
              <button
                type="button"
                data-testid="solo-roll-seed-btn"
                onClick={handleRandomizeSeed}
                className="min-h-[40px] px-3 inline-flex items-center gap-1.5 bg-[#19231e] hover:bg-[#23312a] border border-[#3d4d44] font-mono-tech text-xs uppercase text-[#d8d4c2] cursor-pointer shrink-0"
              >
                <Dices className="w-4 h-4 text-[#d6c785]" aria-hidden="true" />
                <span>Random</span>
              </button>
            </div>
          </div>

          <div className="md:col-span-6 bg-[#0c110f] border border-[#2c3831] p-3.5 flex flex-col justify-center">
            <div className="font-mono-tech text-[10px] uppercase tracking-[0.16em] text-[#98a296] mb-1">
              Escape Objective
            </div>
            <p className="font-document text-xs text-[#c2bfb0] leading-relaxed">
              Locate the Basement Key (if locked), descend to Sub-Level B1 Boiler Room to reset the Emergency Breaker, then escape back through the Reception South Exit without getting caught by The Patient.
            </p>
          </div>
        </div>

        {/* Difficulty & Optional Custom Match Selector */}
        <div className="bg-[#0b100e] border border-[#2b3730] p-3.5 sm:p-4">
          <DifficultySelector
            selectedMode={matchMode}
            customConfig={customConfig}
            isHost={true}
            compact
            onSelectMode={(mode) => setMatchMode(mode)}
            onUpdateCustomConfig={(patch) => {
              setMatchMode('custom');
              setCustomConfig((prev) => ({ ...prev, ...patch }));
            }}
          />

          <div className="mt-4 pt-3.5 border-t border-[#212b25] flex flex-wrap items-center justify-between gap-3">
            <div className="font-mono-tech text-[11px] text-[#9da79b]">
              Active:{' '}
              <span
                className={
                  previewRules.isCustom
                    ? 'text-[#9ec3d9] font-semibold'
                    : 'text-[#ded297] font-semibold'
                }
              >
                {previewRules.badgeLabel}
              </span>{' '}
              · {previewRules.patientCount}{' '}
              {previewRules.patientCount === 1 ? 'Patient' : 'Patients'} ·{' '}
              {Math.round(previewRules.batteryDurationMultiplier * 100)}% Battery
            </div>
            <button
              type="button"
              data-testid="solo-enter-ward-btn"
              onClick={() =>
                onStartSolo({
                  matchMode,
                  customConfig,
                  seed: resolvedSeed,
                })
              }
              className="min-h-[46px] px-6 inline-flex items-center gap-2 bg-[#3b5044] hover:bg-[#496254] text-[#ece8d9] font-display text-lg tracking-[0.12em] uppercase border border-[#657d6e] cursor-pointer"
            >
              <Play className="w-4 h-4" aria-hidden="true" />
              <span>Enter Ward 09</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
