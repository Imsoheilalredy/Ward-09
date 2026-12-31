export type DifficultyPresetId = 'easy' | 'medium' | 'hard';
export type MatchModeId = DifficultyPresetId | 'custom';
export type EnvironmentalFrequency = 'low' | 'moderate' | 'high' | 'extreme';
export type HidingForgiveness = 'forgiving' | 'balanced' | 'strict';

export interface CustomMatchConfig {
  patientCount: number;
  enemySpeedMultiplier: number;
  batteryDurationMultiplier: number;
  environmentalFrequency: EnvironmentalFrequency;
}

export interface DifficultyRules {
  mode: MatchModeId;
  isCustom: boolean;
  label: string;
  badgeLabel: string;
  shortTag: string;
  patientCount: number;
  enemySpeedMultiplier: number;
  detectionRangeMultiplier: number;
  fovConeRadians: number;
  closeAwarenessDist: number;
  soundHearingMultiplier: number;
  investigateDurationMultiplier: number;
  loseSightGraceSec: number;
  searchDurationSec: number;
  postEscapeRecoveryPauseSec: number;
  postCatchPauseSec: number;
  hidingForgiveness: HidingForgiveness;
  witnessHideDistance: number;
  lockerFlushDistance: number;
  lockerNoiseMultiplier: number;
  targetSelectionAggression: number;
  batteryDurationMultiplier: number;
  batteryDrainMultiplier: number;
  environmentalFrequency: EnvironmentalFrequency;
  powerEventMinSec: number;
  powerEventSpanSec: number;
  blackoutChance: number;
  blackoutMinDurationSec: number;
  blackoutSpanDurationSec: number;
  ambientEventMinSec: number;
  ambientEventSpanSec: number;
  jumpscareRateMultiplier: number;
}

export interface DifficultyCardMeta {
  id: DifficultyPresetId;
  code: string;
  title: string;
  audience: string;
  description: string;
  threatLevel: 1 | 2 | 3;
  enemyPopulationPreview: string;
  environmentalDangerPreview: string;
  flashlightResourcePreview: string;
  hidingPreview: string;
  accentColor: string;
}

export const DEFAULT_CUSTOM_MATCH_CONFIG: CustomMatchConfig = {
  patientCount: 3,
  enemySpeedMultiplier: 1.0,
  batteryDurationMultiplier: 1.0,
  environmentalFrequency: 'moderate',
};

interface EnvironmentalProfile {
  powerEventMinSec: number;
  powerEventSpanSec: number;
  blackoutChance: number;
  blackoutMinDurationSec: number;
  blackoutSpanDurationSec: number;
  ambientEventMinSec: number;
  ambientEventSpanSec: number;
  jumpscareRateMultiplier: number;
}

const ENVIRONMENTAL_PROFILES: Record<EnvironmentalFrequency, EnvironmentalProfile> = {
  low: {
    powerEventMinSec: 46,
    powerEventSpanSec: 26,
    blackoutChance: 0.3,
    blackoutMinDurationSec: 5.5,
    blackoutSpanDurationSec: 2.5,
    ambientEventMinSec: 22,
    ambientEventSpanSec: 14,
    jumpscareRateMultiplier: 0.72,
  },
  moderate: {
    powerEventMinSec: 26,
    powerEventSpanSec: 18,
    blackoutChance: 0.55,
    blackoutMinDurationSec: 8.5,
    blackoutSpanDurationSec: 3.5,
    ambientEventMinSec: 13,
    ambientEventSpanSec: 12,
    jumpscareRateMultiplier: 1.0,
  },
  high: {
    powerEventMinSec: 15,
    powerEventSpanSec: 11,
    blackoutChance: 0.72,
    blackoutMinDurationSec: 11.0,
    blackoutSpanDurationSec: 4.0,
    ambientEventMinSec: 8,
    ambientEventSpanSec: 8,
    jumpscareRateMultiplier: 1.28,
  },
  extreme: {
    powerEventMinSec: 10,
    powerEventSpanSec: 8,
    blackoutChance: 0.85,
    blackoutMinDurationSec: 13.0,
    blackoutSpanDurationSec: 5.0,
    ambientEventMinSec: 6,
    ambientEventSpanSec: 6,
    jumpscareRateMultiplier: 1.45,
  },
};

const PRESET_RULES: Record<DifficultyPresetId, DifficultyRules> = {
  easy: {
    mode: 'easy',
    isCustom: false,
    label: 'Easy',
    badgeLabel: 'MODE 01 · EASY',
    shortTag: 'EASY',
    patientCount: 2,
    enemySpeedMultiplier: 0.78,
    detectionRangeMultiplier: 0.76,
    fovConeRadians: 1.04,
    closeAwarenessDist: 2.3,
    soundHearingMultiplier: 0.72,
    investigateDurationMultiplier: 0.75,
    loseSightGraceSec: 1.15,
    searchDurationSec: 4.0,
    postEscapeRecoveryPauseSec: 1.85,
    postCatchPauseSec: 2.1,
    hidingForgiveness: 'forgiving',
    witnessHideDistance: 0,
    lockerFlushDistance: 0,
    lockerNoiseMultiplier: 0.55,
    targetSelectionAggression: 0.72,
    batteryDurationMultiplier: 1.55,
    batteryDrainMultiplier: Number((1 / 1.55).toFixed(4)),
    environmentalFrequency: 'low',
    ...ENVIRONMENTAL_PROFILES.low,
  },
  medium: {
    mode: 'medium',
    isCustom: false,
    label: 'Medium',
    badgeLabel: 'MODE 02 · MEDIUM',
    shortTag: 'MEDIUM',
    patientCount: 3,
    enemySpeedMultiplier: 1.0,
    detectionRangeMultiplier: 1.0,
    fovConeRadians: 1.25,
    closeAwarenessDist: 3.2,
    soundHearingMultiplier: 1.0,
    investigateDurationMultiplier: 1.05,
    loseSightGraceSec: 1.85,
    searchDurationSec: 6.5,
    postEscapeRecoveryPauseSec: 0.9,
    postCatchPauseSec: 1.2,
    hidingForgiveness: 'balanced',
    witnessHideDistance: 4.8,
    lockerFlushDistance: 0,
    lockerNoiseMultiplier: 1.0,
    targetSelectionAggression: 1.0,
    batteryDurationMultiplier: 1.0,
    batteryDrainMultiplier: 1.0,
    environmentalFrequency: 'moderate',
    ...ENVIRONMENTAL_PROFILES.moderate,
  },
  hard: {
    mode: 'hard',
    isCustom: false,
    label: 'Hard',
    badgeLabel: 'MODE 03 · HARD',
    shortTag: 'HARD',
    patientCount: 5,
    enemySpeedMultiplier: 1.22,
    detectionRangeMultiplier: 1.26,
    fovConeRadians: 1.48,
    closeAwarenessDist: 4.5,
    soundHearingMultiplier: 1.34,
    investigateDurationMultiplier: 1.38,
    loseSightGraceSec: 2.85,
    searchDurationSec: 9.2,
    postEscapeRecoveryPauseSec: 0.3,
    postCatchPauseSec: 0.75,
    hidingForgiveness: 'strict',
    witnessHideDistance: 8.5,
    lockerFlushDistance: 3.6,
    lockerNoiseMultiplier: 1.45,
    targetSelectionAggression: 1.45,
    batteryDurationMultiplier: 0.65,
    batteryDrainMultiplier: Number((1 / 0.65).toFixed(4)),
    environmentalFrequency: 'high',
    ...ENVIRONMENTAL_PROFILES.high,
  },
};

export const DIFFICULTY_CARDS: DifficultyCardMeta[] = [
  {
    id: 'easy',
    code: 'MODE 01',
    title: 'EASY',
    audience: 'New Players',
    description:
      'Lower ward threat with slower Patients, forgiving lockers, and generous recovery windows after breaking sight.',
    threatLevel: 1,
    enemyPopulationPreview: '2 Instances of The Patient',
    environmentalDangerPreview: 'Low · Rare Blackouts',
    flashlightResourcePreview: 'Extended (+55% Battery)',
    hidingPreview: 'Forgiving Lockers',
    accentColor: '#7fa889',
  },
  {
    id: 'medium',
    code: 'MODE 02',
    title: 'MEDIUM',
    audience: 'Standard',
    description:
      'Balanced hospital dread with active Patient investigations, standard battery drain, and intermittent power failures.',
    threatLevel: 2,
    enemyPopulationPreview: '3 Instances of The Patient',
    environmentalDangerPreview: 'Moderate · Power Surges',
    flashlightResourcePreview: 'Standard (100% Battery)',
    hidingPreview: 'Balanced Lockers',
    accentColor: '#c9bc7b',
  },
  {
    id: 'hard',
    code: 'MODE 03',
    title: 'HARD',
    audience: 'Experienced',
    description:
      'Relentless ward pressure with five faster Patients, sharp detection, rapid blackouts, and unsafe last-second hiding.',
    threatLevel: 3,
    enemyPopulationPreview: '5 Instances of The Patient',
    environmentalDangerPreview: 'High · Frequent Blackouts',
    flashlightResourcePreview: 'Limited (-35% Battery)',
    hidingPreview: 'Strict · Close Hides Flushed',
    accentColor: '#c86c5c',
  },
];

export const ENVIRONMENTAL_FREQUENCY_LABELS: Record<EnvironmentalFrequency, string> = {
  low: 'Low',
  moderate: 'Moderate',
  high: 'High',
  extreme: 'Extreme',
};

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function isValidMatchMode(raw: unknown): raw is MatchModeId {
  return raw === 'easy' || raw === 'medium' || raw === 'hard' || raw === 'custom';
}

export function isValidEnvironmentalFrequency(raw: unknown): raw is EnvironmentalFrequency {
  return raw === 'low' || raw === 'moderate' || raw === 'high' || raw === 'extreme';
}

export function sanitizeCustomConfig(raw?: Partial<CustomMatchConfig>): CustomMatchConfig {
  const patientCount =
    typeof raw?.patientCount === 'number' && Number.isFinite(raw.patientCount)
      ? Math.round(clamp(raw.patientCount, 1, 6))
      : DEFAULT_CUSTOM_MATCH_CONFIG.patientCount;

  const enemySpeedMultiplier =
    typeof raw?.enemySpeedMultiplier === 'number' && Number.isFinite(raw.enemySpeedMultiplier)
      ? Number(clamp(raw.enemySpeedMultiplier, 0.7, 1.35).toFixed(2))
      : DEFAULT_CUSTOM_MATCH_CONFIG.enemySpeedMultiplier;

  const batteryDurationMultiplier =
    typeof raw?.batteryDurationMultiplier === 'number' &&
    Number.isFinite(raw.batteryDurationMultiplier)
      ? Number(clamp(raw.batteryDurationMultiplier, 0.5, 1.8).toFixed(2))
      : DEFAULT_CUSTOM_MATCH_CONFIG.batteryDurationMultiplier;

  const environmentalFrequency = isValidEnvironmentalFrequency(raw?.environmentalFrequency)
    ? raw.environmentalFrequency
    : DEFAULT_CUSTOM_MATCH_CONFIG.environmentalFrequency;

  return {
    patientCount,
    enemySpeedMultiplier,
    batteryDurationMultiplier,
    environmentalFrequency,
  };
}

/**
 * Resolves the complete authoritative gameplay ruleset for any standard preset or Custom Match.
 * Every player in a match receives and simulates against this exact resolved ruleset.
 */
export function resolveDifficultyRules(
  mode: MatchModeId,
  customRaw?: Partial<CustomMatchConfig>,
): DifficultyRules {
  if (mode !== 'custom') {
    return { ...PRESET_RULES[mode] };
  }

  const cfg = sanitizeCustomConfig(customRaw);
  const env = ENVIRONMENTAL_PROFILES[cfg.environmentalFrequency];
  const base = PRESET_RULES.medium;

  return {
    ...base,
    mode: 'custom',
    isCustom: true,
    label: 'Custom Match',
    badgeLabel: 'CUSTOM MATCH',
    shortTag: 'CUSTOM',
    patientCount: cfg.patientCount,
    enemySpeedMultiplier: cfg.enemySpeedMultiplier,
    batteryDurationMultiplier: cfg.batteryDurationMultiplier,
    batteryDrainMultiplier: Number((1 / cfg.batteryDurationMultiplier).toFixed(4)),
    environmentalFrequency: cfg.environmentalFrequency,
    ...env,
  };
}

export function getPresetRules(preset: DifficultyPresetId): DifficultyRules {
  return { ...PRESET_RULES[preset] };
}
