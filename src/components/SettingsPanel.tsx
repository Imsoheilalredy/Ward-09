import React from 'react';
import { GameSettings, ProfilePreference } from '../game/settings';

interface SettingsPanelProps {
  settings: GameSettings;
  isMuted: boolean;
  compact?: boolean;
  onUpdateSettings: (patch: Partial<GameSettings>) => void;
  onToggleMute: () => void;
}

const PROFILE_OPTIONS: Array<{ value: ProfilePreference; label: string }> = [
  { value: 'auto', label: 'Auto' },
  { value: 'desktop', label: 'Desktop' },
  { value: 'mobile', label: 'Mobile' },
];

export const SettingsPanel: React.FC<SettingsPanelProps> = ({
  settings,
  isMuted,
  compact = false,
  onUpdateSettings,
  onToggleMute,
}) => {
  return (
    <div
      className={compact ? 'space-y-3' : 'space-y-4'}
      data-testid="settings-panel"
    >
      {/* AUDIO MIXER (Ambience / Effects / Music) */}
      <div className="bg-[#0c110f] border border-[#2a342e] p-3.5 space-y-3">
        <div className="flex items-center justify-between border-b border-[#202924] pb-2">
          <span className="font-document text-xs uppercase tracking-[0.16em] text-[#b9b6a7]">
            Audio Mixer
          </span>
          <button
            type="button"
            data-testid="settings-mute-btn"
            onClick={onToggleMute}
            className={`min-h-[32px] px-3 py-1 border font-mono-tech text-[11px] uppercase cursor-pointer ${
              isMuted
                ? 'bg-[#2a1715] border-[#784236] text-[#e3a392]'
                : 'bg-[#18221e] border-[#3d4d44] text-[#d6d2c1]'
            }`}
          >
            {isMuted ? 'Muted' : 'Sound On'}
          </button>
        </div>

        {/* Ambience Volume */}
        <div>
          <div className="flex items-center justify-between text-xs font-mono-tech text-[#adb5a9] mb-1">
            <label htmlFor="vol-ambience">Ambience</label>
            <span className="tabular-nums text-[#dcd7c4]" data-testid="vol-ambience-val">
              {Math.round(settings.ambienceVolume * 100)}%
            </span>
          </div>
          <input
            id="vol-ambience"
            data-testid="vol-ambience-slider"
            type="range"
            min="0"
            max="1"
            step="0.05"
            value={settings.ambienceVolume}
            onChange={(e) => onUpdateSettings({ ambienceVolume: parseFloat(e.target.value) })}
            className="w-full accent-[#658270] cursor-pointer"
          />
        </div>

        {/* Effects Volume */}
        <div>
          <div className="flex items-center justify-between text-xs font-mono-tech text-[#adb5a9] mb-1">
            <label htmlFor="vol-effects">Sound Effects</label>
            <span className="tabular-nums text-[#dcd7c4]" data-testid="vol-effects-val">
              {Math.round(settings.effectsVolume * 100)}%
            </span>
          </div>
          <input
            id="vol-effects"
            data-testid="vol-effects-slider"
            type="range"
            min="0"
            max="1"
            step="0.05"
            value={settings.effectsVolume}
            onChange={(e) => onUpdateSettings({ effectsVolume: parseFloat(e.target.value) })}
            className="w-full accent-[#658270] cursor-pointer"
          />
        </div>

        {/* Music Volume */}
        <div>
          <div className="flex items-center justify-between text-xs font-mono-tech text-[#adb5a9] mb-1">
            <label htmlFor="vol-music">Music &amp; Tension</label>
            <span className="tabular-nums text-[#dcd7c4]" data-testid="vol-music-val">
              {Math.round(settings.musicVolume * 100)}%
            </span>
          </div>
          <input
            id="vol-music"
            data-testid="vol-music-slider"
            type="range"
            min="0"
            max="1"
            step="0.05"
            value={settings.musicVolume}
            onChange={(e) => onUpdateSettings({ musicVolume: parseFloat(e.target.value) })}
            className="w-full accent-[#658270] cursor-pointer"
          />
        </div>
      </div>

      {/* CONTROLS & INTERFACE PROFILE */}
      <div className="bg-[#0c110f] border border-[#2a342e] p-3.5 space-y-3">
        <div className="font-document text-xs uppercase tracking-[0.16em] text-[#b9b6a7] border-b border-[#202924] pb-2">
          Controls &amp; Presentation
        </div>

        <div>
          <div className="flex items-center justify-between text-xs font-mono-tech text-[#adb5a9] mb-1">
            <label htmlFor="look-sens">Look Sensitivity</label>
            <span className="tabular-nums text-[#dcd7c4]">
              {Math.round((settings.sensitivity / 0.0022) * 100)}%
            </span>
          </div>
          <input
            id="look-sens"
            type="range"
            min="0.0008"
            max="0.005"
            step="0.0002"
            value={settings.sensitivity}
            onChange={(e) => onUpdateSettings({ sensitivity: parseFloat(e.target.value) })}
            className="w-full accent-[#658270] cursor-pointer"
          />
        </div>

        <div className="flex items-center justify-between gap-3">
          <span className="text-xs font-mono-tech text-[#adb5a9]">Interface Profile</span>
          <div className="grid grid-cols-3 gap-1">
            {PROFILE_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                data-testid={`profile-opt-${opt.value}`}
                onClick={() => onUpdateSettings({ profilePreference: opt.value })}
                className={`min-h-[32px] px-2.5 py-1 border font-mono-tech text-[11px] uppercase cursor-pointer ${
                  settings.profilePreference === opt.value
                    ? 'bg-[#3b5044] border-[#c9bd80] text-[#ede9d8]'
                    : 'bg-[#141a18] border-[#2d3832] text-[#9aa397] hover:bg-[#1c2521]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* ACCESSIBILITY & HORROR COMFORT */}
      <div className="bg-[#0c110f] border border-[#2a342e] p-3.5 space-y-2.5">
        <div className="font-document text-xs uppercase tracking-[0.16em] text-[#b9b6a7] border-b border-[#202924] pb-2">
          Comfort &amp; Accessibility
        </div>

        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="text-xs font-mono-tech text-[#dcd7c4]">Reduced Flashing</div>
            <div className="text-[11px] font-mono-tech text-[#879186]">
              Softens fluorescent flicker and light drops
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={settings.reducedFlashing}
            data-testid="toggle-reduced-flashing"
            onClick={() => onUpdateSettings({ reducedFlashing: !settings.reducedFlashing })}
            className={`min-w-[66px] min-h-[34px] px-3 py-1 border font-mono-tech text-[11px] uppercase cursor-pointer shrink-0 ${
              settings.reducedFlashing
                ? 'bg-[#3b5044] border-[#c9bd80] text-[#ede9d8]'
                : 'bg-[#141a18] border-[#2f3b34] text-[#98a296]'
            }`}
          >
            {settings.reducedFlashing ? 'On' : 'Off'}
          </button>
        </div>

        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="text-xs font-mono-tech text-[#dcd7c4]">Reduced Horror Intensity</div>
            <div className="text-[11px] font-mono-tech text-[#879186]">
              Lowers sudden shock volume, tremor, and frequency
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={settings.reducedIntensity}
            data-testid="toggle-reduced-intensity"
            onClick={() => onUpdateSettings({ reducedIntensity: !settings.reducedIntensity })}
            className={`min-w-[66px] min-h-[34px] px-3 py-1 border font-mono-tech text-[11px] uppercase cursor-pointer shrink-0 ${
              settings.reducedIntensity
                ? 'bg-[#3b5044] border-[#c9bd80] text-[#ede9d8]'
                : 'bg-[#141a18] border-[#2f3b34] text-[#98a296]'
            }`}
          >
            {settings.reducedIntensity ? 'On' : 'Off'}
          </button>
        </div>
      </div>
    </div>
  );
};
