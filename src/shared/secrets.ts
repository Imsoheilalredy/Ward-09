import { ActiveNote, NoteSpec, ZoneId } from '../game/types';

/**
 * Server-authoritative shared secrets rolled once per match (or per solo session).
 * All clients in a multiplayer match receive identical values via RoomStateSnapshot
 * so map geometry (Room 000), wall clocks (03:17), PA intercom anomalies, and
 * patient rosters stay 100% synchronized with zero network or collision desync.
 */
export interface SharedMatchSecrets {
  seed: number;
  /** Rare map configuration: opens sealed Room 000 at the north end of Main Corridor */
  room000Active: boolean;
  /** When '03:17', all wall clocks across the main hospital section freeze identically at 03:17 */
  frozenClockTime: '03:17' | null;
  /** Hospital PA intercom occasionally announces rooms that do not exist in Ward 09 */
  phantomIntercomActive: boolean;
  /** Institutional intake roster lists N+1 patients compared to current players in the match */
  extraPatientActive: boolean;
  /** Deterministic extra patient bed number & tag */
  extraPatientBedTag: string;
}

/**
 * Client-local secrets rolled independently per player so select anomalies occur
 * strictly for one individual without affecting other players or match outcomes.
 */
export interface LocalPlayerSecrets {
  /** Injects the local player's username into a patient file with an impossible decades-old date */
  missingFileNoteId: 'note_p102' | 'note_reception' | null;
  missingFileDate: string;
  /** Observation glass in Treatment Suite 04 briefly reflects THE PATIENT standing behind the player */
  wrongReflectionActive: boolean;
  /** Reception CRT monitor displays a monochrome CCTV feed of a room the player has not visited yet */
  watcherMonitorActive: boolean;
}

export const PHANTOM_INTERCOM_LINES: string[] = [
  'WARD 09 INTERCOM: Orderly required in Isolation Room 409 immediately.',
  'WARD 09 INTERCOM: Patient transfer cleared for Sub-Level B3, Ward 00.',
  'WARD 09 INTERCOM: Dr. Hale, report to Examination Room 218.',
  'WARD 09 INTERCOM: Night attendant needed in Hydrotherapy Wing 05.',
];

const MISSING_FILE_DATES = [
  'March 14, 1954',
  'November 03, 1961',
  'January 29, 1948',
  'October 19, 1967',
];

const EXTRA_PATIENT_BEDS = ['Bed 09', 'Bed 00', 'Observation Bay C', 'Intake Cell 14'];

/** Unvisited CCTV camera vantage points for THE WATCHER security monitor Easter egg */
export interface WatcherCameraVantage {
  zoneId: ZoneId;
  camCode: string;
  label: string;
  pos: [number, number, number];
  lookAt: [number, number, number];
}

export const WATCHER_CAMERA_VANTAGES: WatcherCameraVantage[] = [
  {
    zoneId: 'patient_103',
    camCode: 'CAM-04',
    label: 'ISOLATION 103',
    pos: [16.5, 2.45, -13.2],
    lookAt: [19.8, 0.9, -9.2],
  },
  {
    zoneId: 'basement_boiler',
    camCode: 'CAM-B1',
    label: 'BOILER ROOM',
    pos: [1.4, -1.0, -30.6],
    lookAt: [-3.2, -2.5, -35.8],
  },
  {
    zoneId: 'basement_archive',
    camCode: 'CAM-B2',
    label: 'RECORDS ARCHIVE',
    pos: [12.4, -1.0, -34.6],
    lookAt: [5.2, -2.4, -38.8],
  },
  {
    zoneId: 'storage_b',
    camCode: 'CAM-07',
    label: 'LOCKED STORAGE B',
    pos: [-2.6, 2.45, -21.2],
    lookAt: [-7.5, 0.9, -15.8],
  },
  {
    zoneId: 'treatment_b',
    camCode: 'CAM-03',
    label: 'TREATMENT SUITE 04',
    pos: [11.6, 2.45, -5.6],
    lookAt: [6.8, 0.9, -11.5],
  },
  {
    zoneId: 'patient_102',
    camCode: 'CAM-02',
    label: 'PATIENT ROOM 102',
    pos: [-2.6, 2.45, -7.6],
    lookAt: [-7.2, 0.9, -11.8],
  },
];

function createSeededRng(seed: number): () => number {
  let s = Math.abs(Math.floor(seed)) % 2147483647;
  if (s <= 0) s = 123457;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export function createInactiveSharedSecrets(seed = 1): SharedMatchSecrets {
  return {
    seed,
    room000Active: false,
    frozenClockTime: null,
    phantomIntercomActive: false,
    extraPatientActive: false,
    extraPatientBedTag: EXTRA_PATIENT_BEDS[0],
  };
}

export function createInactiveLocalSecrets(): LocalPlayerSecrets {
  return {
    missingFileNoteId: null,
    missingFileDate: MISSING_FILE_DATES[0],
    wrongReflectionActive: false,
    watcherMonitorActive: false,
  };
}

/**
 * Rolls rare server-authoritative shared match secrets.
 * Each shared Easter egg occurs only rarely (~18-22%) and at most 2 activate per normal match
 * so anomalies remain subtle and unexpected.
 */
export function rollSharedMatchSecrets(
  seed: number,
  forceAll = false,
): SharedMatchSecrets {
  const rng = createSeededRng(seed);
  const bedTag = EXTRA_PATIENT_BEDS[Math.floor(rng() * EXTRA_PATIENT_BEDS.length)];

  if (forceAll) {
    return {
      seed,
      room000Active: true,
      frozenClockTime: '03:17',
      phantomIntercomActive: true,
      extraPatientActive: true,
      extraPatientBedTag: bedTag,
    };
  }

  const candidates: Array<{ key: 'room000' | 'clock' | 'intercom' | 'extra'; chance: number }> = [
    { key: 'room000', chance: 0.18 },
    { key: 'clock', chance: 0.22 },
    { key: 'intercom', chance: 0.22 },
    { key: 'extra', chance: 0.22 },
  ];

  // Shuffle order before capping active shared anomalies to at most 2 per match
  for (let i = candidates.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = candidates[i];
    candidates[i] = candidates[j];
    candidates[j] = tmp;
  }

  const active = new Set<string>();
  for (const c of candidates) {
    if (active.size >= 2) break;
    if (rng() < c.chance) {
      active.add(c.key);
    }
  }

  return {
    seed,
    room000Active: active.has('room000'),
    frozenClockTime: active.has('clock') ? '03:17' : null,
    phantomIntercomActive: active.has('intercom'),
    extraPatientActive: active.has('extra'),
    extraPatientBedTag: bedTag,
  };
}

/**
 * Rolls rare client-local secrets independently for a single player.
 * At most 1-2 activate in normal play so each discovery feels uncanny.
 */
export function rollLocalPlayerSecrets(
  seed: number,
  forceAll = false,
): LocalPlayerSecrets {
  const rng = createSeededRng(seed);
  const dateStr = MISSING_FILE_DATES[Math.floor(rng() * MISSING_FILE_DATES.length)];
  const noteChoice: 'note_p102' | 'note_reception' = rng() < 0.65 ? 'note_p102' : 'note_reception';

  if (forceAll) {
    return {
      missingFileNoteId: 'note_p102',
      missingFileDate: dateStr,
      wrongReflectionActive: true,
      watcherMonitorActive: true,
    };
  }

  const missingRoll = rng() < 0.22;
  const reflectionRoll = rng() < 0.22;
  const watcherRoll = rng() < 0.24;

  return {
    missingFileNoteId: missingRoll ? noteChoice : null,
    missingFileDate: dateStr,
    wrongReflectionActive: reflectionRoll,
    watcherMonitorActive: watcherRoll,
  };
}

/**
 * Selects an unvisited hospital room CCTV vantage for THE WATCHER monitor Easter egg.
 * Strictly prioritizes rooms the local player has NOT visited yet.
 */
export function selectUnvisitedWatcherVantage(
  visitedZones: Set<ZoneId>,
  seed: number,
): WatcherCameraVantage | null {
  const unvisited = WATCHER_CAMERA_VANTAGES.filter((v) => !visitedZones.has(v.zoneId));
  if (unvisited.length === 0) return null;
  const idx = Math.abs(Math.floor(seed)) % unvisited.length;
  return unvisited[idx];
}

/**
 * Applies active institutional note Easter eggs (THE MISSING FILE & THE EXTRA PATIENT)
 * without mutating the base static NoteSpec.
 */
export function buildNoteWithSecrets(
  note: NoteSpec,
  localPlayerName: string,
  matchPlayerNames: string[],
  shared: SharedMatchSecrets,
  local: LocalPlayerSecrets,
): ActiveNote {
  const safeName = localPlayerName.trim() || 'Survivor';
  const body = [...note.body];
  let subtitle = note.subtitle;
  let date = note.date;

  // Easter Egg #1: THE MISSING FILE (Client-Local)
  if (local.missingFileNoteId === note.id) {
    body.push(
      `ARCHIVE ADDENDUM — Admitted: ${local.missingFileDate}. Subject "${safeName}" transferred to Ward 09 for indefinite observation. Discharge record: NONE.`,
    );
    if (note.id === 'note_p102') {
      subtitle = `Patient File · Subject: ${safeName}`;
      date = local.missingFileDate;
    }
  }

  // Easter Egg #7: THE EXTRA PATIENT (Shared — lists N + 1 patients compared to players in match)
  if (shared.extraPatientActive && note.id === 'note_reception') {
    const names = matchPlayerNames.length > 0 ? matchPlayerNames : [safeName];
    const totalListed = names.length + 1;
    const rosterLines = names.map(
      (n, idx) => `${String(idx + 1).padStart(2, '0')}. ${n} — Status: Checked In`,
    );
    rosterLines.push(
      `${String(totalListed).padStart(2, '0')}. [UNLISTED] — ${shared.extraPatientBedTag} — Status: PRESENT`,
    );
    body.push(
      `NIGHT WARD CENSUS (${totalListed} PATIENTS ACCOUNTED FOR): ${rosterLines.join(' | ')}`,
    );
  }

  return {
    id: note.id,
    title: note.title,
    subtitle,
    date,
    body,
  };
}
