import React from 'react';
import {
  CustomMatchConfig,
  DIFFICULTY_CARDS,
  DifficultyPresetId,
  ENVIRONMENTAL_FREQUENCY_LABELS,
  EnvironmentalFrequency,
  MatchModeId,
} from '../shared/difficulty';

interface DifficultySelectorProps {
  selectedMode: MatchModeId;
  customConfig: CustomMatchConfig;
  isHost: boolean;
  compact?: boolean;
  onSelectMode: (mode: MatchModeId) => void;
  onUpdateCustomConfig: (patch: Partial<CustomMatchConfig>) => void;
}

const ENV_FREQ_OPTIONS: EnvironmentalFrequency[] = ['low', 'moderate', 'high', 'extreme'];

const PRESET_STYLE: Record<
  DifficultyPresetId,
  {
    topBar: string;
    activeBorder: string;
    activeBg: string;
    pipColor: string;
    codeColor: string;
  }
> = {
  easy: {
    topBar: 'border-t-[#7fa889]',
    activeBorder: 'border-[#7fa889]',
    activeBg: 'bg-[#16211b]',
    pipColor: 'bg-[#7fa889]',
    codeColor: 'text-[#8db998]',
  },
  medium: {
    topBar: 'border-t-[#c9bc7b]',
    activeBorder: 'border-[#c9bc7b]',
    activeBg: 'bg-[#201e14]',
    pipColor: 'bg-[#c9bc7b]',
    codeColor: 'text-[#d4c788]',
  },
  hard: {
    topBar: 'border-t-[#c86c5c]',
    activeBorder: 'border-[#c86c5c]',
    activeBg: 'bg-[#241513]',
    pipColor: 'bg-[#c86c5c]',
    codeColor: 'text-[#df8675]',
  },
};

export const DifficultySelector: React.FC<DifficultySelectorProps> = ({
  selectedMode,
  customConfig,
  isHost,
  compact = false,
  onSelectMode,
  onUpdateCustomConfig,
}) => {
  const isCustom = selectedMode === 'custom';

  return (
    <section
      aria-label="Match Difficulty Selection"
      data-testid="difficulty-selector"
      data-selected-mode={selectedMode}
      className="space-y-2.5"
    >
      {/* Header Row with Host Authority Indicator */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-baseline gap-2.5">
          <h3 className="font-display text-lg sm:text-xl tracking-[0.1em] uppercase text-[#e0dcc9]">
            Difficulty Mode
          </h3>
          <span className="font-mono-tech text-[10px] uppercase tracking-[0.16em] text-[#8d978c]">
            Ward 09 Survival Protocol
          </span>
        </div>

        <div className="flex items-center gap-2">
          {!isHost && (
            <span
              data-testid="host-only-lock-badge"
              className="px-2.5 py-1 bg-[#141a18] border border-[#3a4740] font-mono-tech text-[10px] uppercase tracking-[0.14em] text-[#b4bdb1]"
            >
              Host Controlled · Synchronized
            </span>
          )}

          {isHost ? (
            <button
              type="button"
              data-testid="toggle-custom-mode-btn"
              onClick={() => onSelectMode(isCustom ? 'medium' : 'custom')}
              className={`min-h-[32px] px-3 py-1 font-mono-tech text-[11px] uppercase tracking-[0.12em] border cursor-pointer ${
                isCustom
                  ? 'bg-[#17242c] border-[#7d9cb0] text-[#d2e4ef]'
                  : 'bg-[#141a18] hover:bg-[#1c2521] border-[#39473f] text-[#b2bbb0]'
              }`}
            >
              {isCustom ? 'Custom Match Active' : 'Custom Match'}
            </button>
          ) : isCustom ? (
            <span
              data-testid="custom-mode-active-badge"
              className="px-2.5 py-1 bg-[#17242c] border border-[#7d9cb0] font-mono-tech text-[10px] uppercase tracking-[0.14em] text-[#cde1ed]"
            >
              Custom Match Active
            </span>
          ) : null}
        </div>
      </div>

      {/* Three Visually Distinct Standard Difficulty Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
        {DIFFICULTY_CARDS.map((card) => {
          const style = PRESET_STYLE[card.id];
          const isSelected = selectedMode === card.id;

          return (
            <button
              key={card.id}
              type="button"
              disabled={!isHost}
              data-testid={`difficulty-card-${card.id}`}
              aria-pressed={isSelected}
              onClick={() => {
                if (isHost) onSelectMode(card.id);
              }}
              className={`text-left border border-t-4 transition-colors flex flex-col justify-between ${
                compact ? 'p-2.5 sm:p-3' : 'p-3.5'
              } ${style.topBar} ${
                isSelected
                  ? `${style.activeBg} ${style.activeBorder}`
                  : isCustom
                    ? 'bg-[#0b100e] border-[#252f2a] opacity-60'
                    : 'bg-[#0c110f] border-[#2c3831]'
              } ${
                isHost
                  ? 'cursor-pointer hover:bg-[#141c18]'
                  : 'cursor-default disabled:opacity-100'
              }`}
            >
              <div>
                {/* Card Header + Threat Indicator Bars */}
                <div className="flex items-start justify-between gap-2 mb-1">
                  <div className="min-w-0">
                    <div
                      className={`font-mono-tech text-[10px] uppercase tracking-[0.14em] whitespace-nowrap ${style.codeColor}`}
                    >
                      {card.code} · {card.audience}
                    </div>
                    <div className="font-display text-xl tracking-[0.1em] uppercase text-[#e6e2cf] leading-tight mt-0.5">
                      {card.title}
                    </div>
                  </div>

                  {/* Difficulty Threat Meter (1/3, 2/3, 3/3 bars) */}
                  <div
                    className="flex flex-col items-end gap-1 shrink-0 pt-0.5"
                    aria-label={`Difficulty level ${card.threatLevel} of 3`}
                  >
                    <div className="flex items-center gap-1">
                      {[1, 2, 3].map((pip) => (
                        <span
                          key={pip}
                          className={`w-2.5 h-2 ${
                            pip <= card.threatLevel ? style.pipColor : 'bg-[#212a25]'
                          }`}
                        />
                      ))}
                    </div>
                    {isSelected && (
                      <span className="font-mono-tech text-[9px] uppercase tracking-[0.14em] text-[#e5e1ce]">
                        Selected
                      </span>
                    )}
                  </div>
                </div>

                {/* Short English Description */}
                <p className="font-document text-[11px] leading-snug text-[#b2b6a8] mb-2">
                  {card.description}
                </p>
              </div>

              {/* Structured Previews: Enemy Population, Environmental Danger, Flashlight Resource */}
              <div className="pt-2 border-t border-[#222c26] space-y-0.5 font-mono-tech text-[10px]">
                <div className="flex items-center justify-between gap-2">
                  <span className="uppercase tracking-wider text-[#848f83]">Enemies</span>
                  <span className="text-[#dad6c4] text-right">{card.enemyPopulationPreview}</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="uppercase tracking-wider text-[#848f83]">Hazard</span>
                  <span className="text-[#dad6c4] text-right">{card.environmentalDangerPreview}</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="uppercase tracking-wider text-[#848f83]">Battery</span>
                  <span className="text-[#dad6c4] text-right">{card.flashlightResourcePreview}</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="uppercase tracking-wider text-[#848f83]">Hiding</span>
                  <span className="text-[#dad6c4] text-right">{card.hidingPreview}</span>
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Clearly Distinguished Custom Match Configuration Panel */}
      {isCustom && (
        <div
          data-testid="custom-match-panel"
          className="bg-[#0d1418] border border-[#4c697a] border-l-4 border-l-[#7d9cb0] p-3.5 sm:p-4 space-y-3.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#253640] pb-2.5">
            <div>
              <div className="font-mono-tech text-[10px] uppercase tracking-[0.18em] text-[#8db2c7]">
                Private LAN Override · Non-Standard Ruleset
              </div>
              <div className="font-display text-lg tracking-[0.1em] uppercase text-[#dde9f0]">
                Custom Match Configuration
              </div>
            </div>
            {isHost && (
              <button
                type="button"
                data-testid="custom-reset-standard-btn"
                onClick={() => onSelectMode('medium')}
                className="min-h-[30px] px-2.5 py-1 bg-[#162127] hover:bg-[#1e2d36] border border-[#435d6c] font-mono-tech text-[10px] uppercase tracking-wider text-[#c5d8e3] cursor-pointer"
              >
                Use Standard Mode
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {/* 1. Enemy Population */}
            <div>
              <div className="flex items-center justify-between font-mono-tech text-[11px] uppercase tracking-[0.12em] text-[#a5bcc9] mb-1.5">
                <span>Enemy Population</span>
                <span data-testid="custom-patients-value" className="text-[#e2edf2] tabular-nums">
                  {customConfig.patientCount} {customConfig.patientCount === 1 ? 'Patient' : 'Patients'}
                </span>
              </div>
              <div className="grid grid-cols-6 gap-1">
                {[1, 2, 3, 4, 5, 6].map((count) => (
                  <button
                    key={count}
                    type="button"
                    disabled={!isHost}
                    data-testid={`custom-patients-${count}`}
                    onClick={() => onUpdateCustomConfig({ patientCount: count })}
                    className={`min-h-[34px] font-mono-tech text-xs border ${
                      customConfig.patientCount === count
                        ? 'bg-[#223946] border-[#8cb4cc] text-[#eef5f8]'
                        : 'bg-[#10181d] border-[#2b3c46] text-[#8fa4b0]'
                    } ${isHost ? 'cursor-pointer hover:bg-[#192831]' : 'cursor-default'}`}
                  >
                    {count}
                  </button>
                ))}
              </div>
            </div>

            {/* 2. Environmental Event Frequency */}
            <div>
              <div className="flex items-center justify-between font-mono-tech text-[11px] uppercase tracking-[0.12em] text-[#a5bcc9] mb-1.5">
                <span>Environmental Events</span>
                <span data-testid="custom-env-value" className="text-[#e2edf2] uppercase">
                  {ENVIRONMENTAL_FREQUENCY_LABELS[customConfig.environmentalFrequency]}
                </span>
              </div>
              <div className="grid grid-cols-4 gap-1">
                {ENV_FREQ_OPTIONS.map((freq) => (
                  <button
                    key={freq}
                    type="button"
                    disabled={!isHost}
                    data-testid={`custom-env-${freq}`}
                    onClick={() => onUpdateCustomConfig({ environmentalFrequency: freq })}
                    className={`min-h-[34px] font-mono-tech text-[10px] uppercase border ${
                      customConfig.environmentalFrequency === freq
                        ? 'bg-[#223946] border-[#8cb4cc] text-[#eef5f8]'
                        : 'bg-[#10181d] border-[#2b3c46] text-[#8fa4b0]'
                    } ${isHost ? 'cursor-pointer hover:bg-[#192831]' : 'cursor-default'}`}
                  >
                    {ENVIRONMENTAL_FREQUENCY_LABELS[freq]}
                  </button>
                ))}
              </div>
            </div>

            {/* 3. Enemy Movement Speed */}
            <div>
              <div className="flex items-center justify-between font-mono-tech text-[11px] uppercase tracking-[0.12em] text-[#a5bcc9] mb-1.5">
                <label htmlFor="custom-speed-slider">Enemy Speed</label>
                <span data-testid="custom-speed-value" className="text-[#e2edf2] tabular-nums">
                  {customConfig.enemySpeedMultiplier.toFixed(2)}x
                </span>
              </div>
              <input
                id="custom-speed-slider"
                data-testid="custom-speed-slider"
                type="range"
                min={0.7}
                max={1.35}
                step={0.05}
                disabled={!isHost}
                value={customConfig.enemySpeedMultiplier}
                onChange={(e) =>
                  onUpdateCustomConfig({ enemySpeedMultiplier: Number(e.target.value) })
                }
                className="w-full accent-[#7d9cb0] disabled:opacity-65 cursor-pointer disabled:cursor-default"
              />
              <div className="flex justify-between font-mono-tech text-[9px] text-[#778e9c] mt-0.5">
                <span>0.70x Slow</span>
                <span>1.00x Standard</span>
                <span>1.35x Relentless</span>
              </div>
            </div>

            {/* 4. Flashlight Battery Duration */}
            <div>
              <div className="flex items-center justify-between font-mono-tech text-[11px] uppercase tracking-[0.12em] text-[#a5bcc9] mb-1.5">
                <label htmlFor="custom-battery-slider">Flashlight Battery</label>
                <span data-testid="custom-battery-value" className="text-[#e2edf2] tabular-nums">
                  {Math.round(customConfig.batteryDurationMultiplier * 100)}%
                </span>
              </div>
              <input
                id="custom-battery-slider"
                data-testid="custom-battery-slider"
                type="range"
                min={0.5}
                max={1.8}
                step={0.05}
                disabled={!isHost}
                value={customConfig.batteryDurationMultiplier}
                onChange={(e) =>
                  onUpdateCustomConfig({ batteryDurationMultiplier: Number(e.target.value) })
                }
                className="w-full accent-[#7d9cb0] disabled:opacity-65 cursor-pointer disabled:cursor-default"
              />
              <div className="flex justify-between font-mono-tech text-[9px] text-[#778e9c] mt-0.5">
                <span>50% Short</span>
                <span>100% Standard</span>
                <span>180% Extended</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
