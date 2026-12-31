export type PlatformProfile = 'desktop' | 'mobile';
export type ProfilePreference = 'auto' | 'desktop' | 'mobile';

export interface GameSettings {
  ambienceVolume: number;
  effectsVolume: number;
  musicVolume: number;
  sensitivity: number;
  reducedFlashing: boolean;
  reducedIntensity: boolean;
  profilePreference: ProfilePreference;
}

export const DEFAULT_SETTINGS: GameSettings = {
  ambienceVolume: 0.78,
  effectsVolume: 0.85,
  musicVolume: 0.65,
  sensitivity: 0.0022,
  reducedFlashing: false,
  reducedIntensity: false,
  profilePreference: 'auto',
};

const STORAGE_KEY = 'ward09_stage04_settings_v1';

export function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(min, Math.min(max, value));
}

export function sanitizeSettings(raw: Partial<GameSettings> | null | undefined): GameSettings {
  const input = raw ?? {};
  const pref = input.profilePreference;
  const profilePreference: ProfilePreference =
    pref === 'desktop' || pref === 'mobile' || pref === 'auto'
      ? pref
      : DEFAULT_SETTINGS.profilePreference;

  return {
    ambienceVolume: clampNumber(input.ambienceVolume, 0, 1, DEFAULT_SETTINGS.ambienceVolume),
    effectsVolume: clampNumber(input.effectsVolume, 0, 1, DEFAULT_SETTINGS.effectsVolume),
    musicVolume: clampNumber(input.musicVolume, 0, 1, DEFAULT_SETTINGS.musicVolume),
    sensitivity: clampNumber(input.sensitivity, 0.0008, 0.005, DEFAULT_SETTINGS.sensitivity),
    reducedFlashing:
      typeof input.reducedFlashing === 'boolean'
        ? input.reducedFlashing
        : DEFAULT_SETTINGS.reducedFlashing,
    reducedIntensity:
      typeof input.reducedIntensity === 'boolean'
        ? input.reducedIntensity
        : DEFAULT_SETTINGS.reducedIntensity,
    profilePreference,
  };
}

export function loadSettings(): GameSettings {
  if (typeof window === 'undefined') return { ...DEFAULT_SETTINGS };
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<GameSettings>;
    return sanitizeSettings(parsed);
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: GameSettings): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(sanitizeSettings(settings)));
  } catch {
    // Ignore private-browsing storage quota errors
  }
}

export interface PlatformDetectionEnv {
  coarsePointer: boolean;
  maxTouchPoints: number;
  userAgent: string;
  width: number;
  height: number;
  queryOverride?: string | null;
}

/**
 * Resolves whether WARD 09 presents the dedicated Desktop profile or the
 * dedicated Mobile Landscape profile while sharing one engine codebase.
 */
export function resolvePlatformProfile(
  preference: ProfilePreference,
  env: PlatformDetectionEnv,
): PlatformProfile {
  if (env.queryOverride === 'mobile') return 'mobile';
  if (env.queryOverride === 'desktop') return 'desktop';
  if (preference === 'mobile') return 'mobile';
  if (preference === 'desktop') return 'desktop';

  const uaMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile/i.test(
    env.userAgent,
  );
  const shortSide = Math.min(env.width, env.height);
  const narrowTouch = (env.coarsePointer || env.maxTouchPoints > 0) && shortSide <= 900;
  return uaMobile || narrowTouch ? 'mobile' : 'desktop';
}

export function detectBrowserPlatformEnv(): PlatformDetectionEnv {
  if (typeof window === 'undefined') {
    return {
      coarsePointer: false,
      maxTouchPoints: 0,
      userAgent: '',
      width: 1440,
      height: 900,
      queryOverride: null,
    };
  }
  const params = new URLSearchParams(window.location.search);
  const queryOverride = params.get('profile');
  const coarsePointer = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  return {
    coarsePointer,
    maxTouchPoints: typeof navigator !== 'undefined' ? navigator.maxTouchPoints || 0 : 0,
    userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : '',
    width: window.innerWidth,
    height: window.innerHeight,
    queryOverride,
  };
}

export function isPortraitViewport(width: number, height: number): boolean {
  return height > width + 24;
}

/**
 * Attempts to enter fullscreen & lock landscape orientation via supported
 * Android/Chrome browser APIs. Never throws on unsupported browsers.
 */
export async function requestLandscapeOrientationLock(): Promise<boolean> {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  let locked = false;

  try {
    const docEl = document.documentElement as HTMLElement & {
      webkitRequestFullscreen?: () => Promise<void> | void;
    };
    if (!document.fullscreenElement) {
      if (typeof docEl.requestFullscreen === 'function') {
        await docEl.requestFullscreen().catch(() => {});
      } else if (typeof docEl.webkitRequestFullscreen === 'function') {
        await Promise.resolve(docEl.webkitRequestFullscreen()).catch(() => {});
      }
    }
  } catch {
    // Fullscreen optional
  }

  try {
    const orientation = window.screen?.orientation as
      | (ScreenOrientation & { lock?: (mode: string) => Promise<void> })
      | undefined;
    if (orientation && typeof orientation.lock === 'function') {
      await orientation.lock('landscape');
      locked = true;
    }
  } catch {
    locked = false;
  }

  return locked;
}
