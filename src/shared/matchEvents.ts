import { EnvironmentalFrequency } from './difficulty';
import { createSeededRng } from './hospitalGenerator';

export type MatchEventKind =
  | 'power_outage'
  | 'emergency_lights'
  | 'hospital_alarm'
  | 'temp_door_lock'
  | 'intercom_broadcast'
  | 'electrical_surge'
  | 'route_shift';

export interface MatchEventRule {
  kind: MatchEventKind;
  label: string;
  enabled: boolean;
  /** Relative selection weight / probability when scheduler evaluates an event roll (0..1) */
  probability: number;
  /** Minimum seconds before this same event type may trigger again */
  cooldownSec: number;
  minDurationSec: number;
  maxDurationSec: number;
  /** Event kinds that cannot be active at the same time */
  incompatibleWith: MatchEventKind[];
}

export interface ActiveMatchEvent {
  id: number;
  kind: MatchEventKind;
  label: string;
  remainingSec: number;
  durationSec: number;
  notice: string;
  /** Affected door IDs for temp_door_lock or route_shift */
  affectedDoorIds?: string[];
  /** Synchronized intercom message for intercom_broadcast */
  intercomLine?: string;
}

export interface MatchEventTickResult {
  started: ActiveMatchEvent[];
  ended: ActiveMatchEvent[];
  activeEvents: ActiveMatchEvent[];
}

export interface MatchEventSchedulerOptions {
  seed: number;
  frequency?: EnvironmentalFrequency;
  routeShiftDoorIds?: string[];
  /** Limit how many distinct event kinds can occur in a single match for replayability variety */
  maxDistinctKindsPerMatch?: number;
  overrides?: Partial<Record<MatchEventKind, Partial<MatchEventRule>>>;
}

export const MATCH_EVENT_INTERCOM_LINES: readonly string[] = [
  'Attention Ward 09: Unauthorized movement detected in East Wing.',
  'Emergency notice: Containment relays cycling across Ground Floor.',
  'All night personnel report to Reception Desk immediately.',
  'Warning: Sub-Level B1 pressure threshold exceeded.',
  'Patient containment protocol active. Seal non-essential corridors.',
  'Auxiliary generator load unstable. Conserve handheld lighting.',
];

export const DEFAULT_MATCH_EVENT_RULES: Record<MatchEventKind, MatchEventRule> = {
  power_outage: {
    kind: 'power_outage',
    label: 'Power Outage',
    enabled: true,
    probability: 0.72,
    cooldownSec: 58,
    minDurationSec: 12,
    maxDurationSec: 18,
    incompatibleWith: ['emergency_lights', 'electrical_surge'],
  },
  emergency_lights: {
    kind: 'emergency_lights',
    label: 'Emergency Lighting',
    enabled: true,
    probability: 0.76,
    cooldownSec: 52,
    minDurationSec: 16,
    maxDurationSec: 24,
    incompatibleWith: ['power_outage', 'electrical_surge'],
  },
  hospital_alarm: {
    kind: 'hospital_alarm',
    label: 'Ward Alarm',
    enabled: true,
    probability: 0.62,
    cooldownSec: 65,
    minDurationSec: 11,
    maxDurationSec: 16,
    incompatibleWith: ['intercom_broadcast'],
  },
  temp_door_lock: {
    kind: 'temp_door_lock',
    label: 'Temporary Door Lock',
    enabled: true,
    probability: 0.68,
    cooldownSec: 54,
    minDurationSec: 16,
    maxDurationSec: 22,
    incompatibleWith: ['route_shift'],
  },
  intercom_broadcast: {
    kind: 'intercom_broadcast',
    label: 'Intercom Broadcast',
    enabled: true,
    probability: 0.85,
    cooldownSec: 40,
    minDurationSec: 6.5,
    maxDurationSec: 8.5,
    incompatibleWith: ['hospital_alarm'],
  },
  electrical_surge: {
    kind: 'electrical_surge',
    label: 'Electrical Failure',
    enabled: true,
    probability: 0.78,
    cooldownSec: 44,
    minDurationSec: 5.5,
    maxDurationSec: 8.5,
    incompatibleWith: ['power_outage', 'emergency_lights'],
  },
  route_shift: {
    kind: 'route_shift',
    label: 'Corridor Reroute',
    enabled: true,
    probability: 0.64,
    cooldownSec: 60,
    minDurationSec: 18,
    maxDurationSec: 26,
    incompatibleWith: ['temp_door_lock'],
  },
};

const FREQUENCY_INTERVAL_SCALE: Record<EnvironmentalFrequency, number> = {
  low: 1.4,
  moderate: 1.0,
  high: 0.72,
  extreme: 0.55,
};

/**
 * Server-authoritative (and solo-compatible) Random Match Event Scheduler.
 * Enforces configurable probabilities, per-event cooldowns, global cooldown,
 * incompatibility rules, and bounded per-match variety so every match feels distinct.
 */
export class MatchEventScheduler {
  private rng: () => number;
  private rules: Record<MatchEventKind, MatchEventRule>;
  private allowedKinds: Set<MatchEventKind>;
  private frequencyScale: number;
  private routeShiftDoorIds: string[];

  private activeEvents: ActiveMatchEvent[] = [];
  private perKindCooldown = new Map<MatchEventKind, number>();
  private globalCooldownSec: number;
  private nextEventId = 1;
  private historyCount = 0;

  constructor(options: MatchEventSchedulerOptions) {
    this.rng = createSeededRng((options.seed ^ 0x51a706) >>> 0);
    this.frequencyScale = FREQUENCY_INTERVAL_SCALE[options.frequency ?? 'moderate'] ?? 1.0;
    this.routeShiftDoorIds = [...(options.routeShiftDoorIds ?? ['door_treatment_north'])];

    // Deep clone rules with optional overrides
    this.rules = {} as Record<MatchEventKind, MatchEventRule>;
    const allKinds = Object.keys(DEFAULT_MATCH_EVENT_RULES) as MatchEventKind[];
    for (const kind of allKinds) {
      const base = DEFAULT_MATCH_EVENT_RULES[kind];
      const patch = options.overrides?.[kind];
      this.rules[kind] = {
        ...base,
        ...patch,
        incompatibleWith: [...(patch?.incompatibleWith ?? base.incompatibleWith)],
      };
    }

    // Select a bounded subset of event types for this match so NOT every match plays every event,
    // while keeping at least one electrical disruption eligible so the B1 Emergency Breaker stays relevant.
    const enabledKinds = allKinds.filter((k) => this.rules[k].enabled);
    const budget = Math.max(
      1,
      Math.min(enabledKinds.length, options.maxDistinctKindsPerMatch ?? 4),
    );
    const shuffled = [...enabledKinds];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(this.rng() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    const picked = shuffled.slice(0, budget);
    const powerKinds: MatchEventKind[] = ['power_outage', 'electrical_surge'].filter((k) =>
      enabledKinds.includes(k as MatchEventKind),
    ) as MatchEventKind[];
    if (
      powerKinds.length > 0 &&
      !picked.some((k) => k === 'power_outage' || k === 'electrical_surge')
    ) {
      picked[picked.length - 1] = powerKinds[Math.floor(this.rng() * powerKinds.length)];
    }
    this.allowedKinds = new Set(picked);

    // Initial calm grace window after match start
    this.globalCooldownSec = (14 + this.rng() * 10) * this.frequencyScale;
  }

  public getAllowedKinds(): MatchEventKind[] {
    return Array.from(this.allowedKinds);
  }

  public getActiveEvents(): ActiveMatchEvent[] {
    return this.activeEvents.map((e) => ({
      ...e,
      affectedDoorIds: e.affectedDoorIds ? [...e.affectedDoorIds] : undefined,
    }));
  }

  public getTriggeredCount(): number {
    return this.historyCount;
  }

  public getTemporarilyLockedDoors(): string[] {
    const out = new Set<string>();
    for (const ev of this.activeEvents) {
      if ((ev.kind === 'temp_door_lock' || ev.kind === 'route_shift') && ev.affectedDoorIds) {
        for (const id of ev.affectedDoorIds) out.add(id);
      }
    }
    return Array.from(out);
  }

  public isKindCompatible(kind: MatchEventKind): boolean {
    const rule = this.rules[kind];
    if (!rule || !rule.enabled) return false;
    for (const active of this.activeEvents) {
      if (active.kind === kind) return false;
      if (rule.incompatibleWith.includes(active.kind)) return false;
      if (this.rules[active.kind]?.incompatibleWith.includes(kind)) return false;
    }
    return true;
  }

  /**
   * Forces a specific event if compatible (useful for breaker triggers or deterministic testing).
   */
  public triggerEvent(kind: MatchEventKind): ActiveMatchEvent | null {
    if (!this.isKindCompatible(kind)) return null;
    const rule = this.rules[kind];
    const duration =
      rule.minDurationSec + this.rng() * Math.max(0, rule.maxDurationSec - rule.minDurationSec);
    const ev = this.buildEventInstance(kind, Number(duration.toFixed(2)));
    this.activeEvents.push(ev);
    this.perKindCooldown.set(kind, rule.cooldownSec * this.frequencyScale);
    this.globalCooldownSec = (16 + this.rng() * 12) * this.frequencyScale;
    this.historyCount += 1;
    return { ...ev };
  }

  /**
   * Clears lighting/electrical disruptions when a survivor resets the B1 Emergency Breaker.
   */
  public stabilizePowerEvents(): ActiveMatchEvent[] {
    const ended: ActiveMatchEvent[] = [];
    this.activeEvents = this.activeEvents.filter((ev) => {
      if (
        ev.kind === 'power_outage' ||
        ev.kind === 'electrical_surge' ||
        ev.kind === 'emergency_lights'
      ) {
        ended.push(ev);
        return false;
      }
      return true;
    });
    return ended;
  }

  public update(dt: number): MatchEventTickResult {
    const started: ActiveMatchEvent[] = [];
    const ended: ActiveMatchEvent[] = [];

    // 1. Tick down active events & expire completed ones
    const remaining: ActiveMatchEvent[] = [];
    for (const ev of this.activeEvents) {
      ev.remainingSec -= dt;
      if (ev.remainingSec <= 0) {
        ended.push({ ...ev, remainingSec: 0 });
      } else {
        remaining.push(ev);
      }
    }
    this.activeEvents = remaining;

    // 2. Tick down per-kind & global cooldowns
    for (const [k, cd] of this.perKindCooldown.entries()) {
      const next = cd - dt;
      if (next <= 0) this.perKindCooldown.delete(k);
      else this.perKindCooldown.set(k, next);
    }

    this.globalCooldownSec -= dt;
    if (this.globalCooldownSec <= 0) {
      // Collect eligible kinds respecting allowed budget, cooldowns, and mutual exclusion
      const candidates: MatchEventRule[] = [];
      for (const kind of this.allowedKinds) {
        if ((this.perKindCooldown.get(kind) ?? 0) > 0) continue;
        if (!this.isKindCompatible(kind)) continue;
        const rule = this.rules[kind];
        if (
          (kind === 'temp_door_lock' || kind === 'route_shift') &&
          this.routeShiftDoorIds.length === 0
        ) {
          continue;
        }
        candidates.push(rule);
      }

      if (candidates.length > 0) {
        const totalWeight = candidates.reduce((acc, r) => acc + Math.max(0.05, r.probability), 0);
        let roll = this.rng() * totalWeight;
        let chosen = candidates[candidates.length - 1];
        for (const c of candidates) {
          roll -= Math.max(0.05, c.probability);
          if (roll <= 0) {
            chosen = c;
            break;
          }
        }
        // Apply per-event probability gate so quiet stretches stay genuinely tense
        if (this.rng() <= chosen.probability) {
          const ev = this.triggerEvent(chosen.kind);
          if (ev) started.push(ev);
        } else {
          this.globalCooldownSec = (8 + this.rng() * 6) * this.frequencyScale;
        }
      } else {
        this.globalCooldownSec = 8 * this.frequencyScale;
      }
    }

    return {
      started,
      ended,
      activeEvents: this.getActiveEvents(),
    };
  }

  private buildEventInstance(kind: MatchEventKind, durationSec: number): ActiveMatchEvent {
    const id = this.nextEventId++;
    const rule = this.rules[kind];

    if (kind === 'power_outage') {
      return {
        id,
        kind,
        label: rule.label,
        durationSec,
        remainingSec: durationSec,
        notice: 'Hospital Power Outage — Corridor lighting offline.',
      };
    }

    if (kind === 'emergency_lights') {
      return {
        id,
        kind,
        label: rule.label,
        durationSec,
        remainingSec: durationSec,
        notice: 'Emergency Lighting Active — Backup crimson lamps engaged.',
      };
    }

    if (kind === 'hospital_alarm') {
      return {
        id,
        kind,
        label: rule.label,
        durationSec,
        remainingSec: durationSec,
        notice: 'Containment Alarm Triggered — Ward siren echoing through corridors.',
      };
    }

    if (kind === 'electrical_surge') {
      return {
        id,
        kind,
        label: rule.label,
        durationSec,
        remainingSec: durationSec,
        notice: 'Electrical Failure — Unstable voltage surging across Ward 09.',
      };
    }

    if (kind === 'intercom_broadcast') {
      const line =
        MATCH_EVENT_INTERCOM_LINES[Math.floor(this.rng() * MATCH_EVENT_INTERCOM_LINES.length)];
      return {
        id,
        kind,
        label: rule.label,
        durationSec,
        remainingSec: durationSec,
        notice: `Intercom: "${line}"`,
        intercomLine: line,
      };
    }

    if (kind === 'temp_door_lock') {
      const picked =
        this.routeShiftDoorIds[Math.floor(this.rng() * this.routeShiftDoorIds.length)];
      return {
        id,
        kind,
        label: rule.label,
        durationSec,
        remainingSec: durationSec,
        notice: 'Security Relay Engaged — An interior corridor door temporarily sealed.',
        affectedDoorIds: picked ? [picked] : [],
      };
    }

    // route_shift: seals up to 2 secondary shortcut doors temporarily to alter loop paths
    const pool = [...this.routeShiftDoorIds];
    const selected: string[] = [];
    const targetCount = Math.min(2, pool.length);
    for (let i = 0; i < targetCount; i++) {
      const idx = Math.floor(this.rng() * pool.length);
      selected.push(pool.splice(idx, 1)[0]);
    }
    return {
      id,
      kind,
      label: rule.label,
      durationSec,
      remainingSec: durationSec,
      notice: 'Containment Reroute — Secondary wing passages temporarily sealed.',
      affectedDoorIds: selected,
    };
  }
}
