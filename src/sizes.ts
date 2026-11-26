// Scan results from the backend, and how they are shown. No Steam or Decky
// globals in here, so it can be unit tested on its own.

import { strings } from "./strings";

export const STEAM_GAME_APP_TYPE = 1;
export const THIRD_PARTY_APP_TYPE = 1073741824;

// Decided by the backend (classify.py). Counts and rankings take only games.
export type Kind = "game" | "app" | "emulator" | "tool";

export interface ModPart {
  // workshop, mod-organizer, openmw, or loose: files beyond what Steam installed.
  where: string;
  // With ~ for the home folder.
  shown: string;
  bytes: number;
}

export interface MeasuredSize {
  name: string;
  base: number;
  mods: number;
  // False when no rule says where this game's mods would be: unknown, not none.
  mods_known?: boolean;
  mod_parts?: ModPart[];
  kind?: Kind;
}

export interface ShortcutSize extends MeasuredSize {
  bytes: number;
  // How the scanner found its files, such as rom, folder or heroic.
  source: string;
  paths: string[];
}

export interface RankedGame {
  appid: string;
  name: string;
  bytes: number;
  mods: number;
  source: string;
  mod_parts?: ModPart[];
}

export interface ModsOverview {
  games: (RankedGame & { share: number })[];
  bytes: number;
}

export interface Entry {
  appid: string;
  name: string;
  kind: Kind;
  // No rule said what it is, so it counts as a game until the user says otherwise.
  guessed: boolean;
  overridden: boolean;
  // Not a game, or only guessed to be one: worth a look from the user.
  review: boolean;
}

export interface NotPlayed {
  months: number;
  games: (RankedGame & { last_played: number })[];
  bytes: number;
  // Steam has no play time for these: never played, or not in this account's library.
  unknown: RankedGame[];
  unknown_bytes: number;
}

export const PILE_KEYS = ["big", "stale", "modded", "on_disk"] as const;
export type PileKey = (typeof PILE_KEYS)[number];

// The Steam collection Hoard made for a pile, by the id Steam gave it.
export interface PileCollection {
  id: string;
  name: string;
}

export interface Pile {
  name: string;
  appids: string[];
  on: boolean;
  collection?: PileCollection | null;
}

// A folder clean-up found. Only shader caches can be removed; prefixes are only listed.
export interface Leftover {
  appid: string;
  path: string;
  shown: string;
  bytes: number;
}

export interface Leftovers {
  // False while a Steam library is missing: then nothing is listed or removed.
  ok: boolean;
  missing: string[];
  shader: Leftover[];
  prefixes: Leftover[];
  shader_bytes: number;
  prefix_bytes: number;
}

export interface RemoveResult {
  removed: string[];
  bytes: number;
  skipped: string[];
  missing: string[];
}

export interface Counts {
  shortcut_games: number;
  sized_shortcut_games: number;
  guessed: number;
}

export interface SizesState {
  sizes: Record<string, ShortcutSize>;
  unsized: Record<string, { name: string; source: string; kind?: Kind }>;
  steam: Record<string, MeasuredSize>;
  scanned_at: number;
  scanning: boolean;
  total_bytes?: number;
  counts?: Counts;
  biggest?: RankedGame[];
  entries?: Entry[];
  not_played?: NotPlayed;
  mods?: ModsOverview;
  piles?: Record<PileKey, Pile>;
  device?: string;
  // Set once the plugin unloads, so an open game page drops the stat.
  removed?: boolean;
}

// The part of Steam's app overview the plugin reads.
export interface OverviewLike {
  appid: number;
  app_type: number;
  size_on_disk?: number | string;
  rt_last_time_played?: number;
  display_name?: string;
}

export const EMPTY_STATE: SizesState = { sizes: {}, unsized: {}, steam: {}, scanned_at: 0, scanning: false };

export function formatBytes(bytes: number): string {
  const gib = bytes / 1024 ** 3;
  if (gib >= 1024) return `${(gib / 1024).toFixed(2)} TB`;
  return gib >= 1 ? `${gib.toFixed(1)} GB` : `${Math.round(bytes / 1024 ** 2)} MB`;
}

export function sizeText(state: SizesState, overview: OverviewLike, compact: boolean): string | null {
  const info = state.sizes[overview.appid] ?? state.steam?.[overview.appid];
  if (info?.base !== undefined) {
    // Without mods, or where Hoard can't tell, the size alone claims nothing about mods.
    if (info.mods <= 0) return formatBytes(info.base);
    return `${formatBytes(info.base)}${compact ? "" : ` ${strings.game}`} + ${formatBytes(info.mods)} ${strings.mods}`;
  }
  // A Steam game installed since the last scan: its mods aren't measured yet.
  const bytes = Number(overview.size_on_disk);
  return overview.app_type !== THIRD_PARTY_APP_TYPE && bytes > 0 ? formatBytes(bytes) : null;
}

const MINUTE = 60;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

// How long ago, in seconds since the epoch for both. Counted in elapsed time, not calendar
// days, so it needs no time zone. A time ahead of now, from a clock that moved, is just now.
export function relativeTime(then: number, now: number): string {
  const elapsed = now - then;
  if (elapsed < MINUTE) return strings.justNow;
  if (elapsed < HOUR) return strings.minutesAgo(Math.floor(elapsed / MINUTE));
  if (elapsed < DAY) return strings.hoursAgo(Math.floor(elapsed / HOUR));
  if (elapsed < 2 * DAY) return strings.yesterday;
  return strings.daysAgo(Math.floor(elapsed / DAY));
}

// For "What counts as a game": guessed by Hoard first, then set by the user, then the other
// entries that aren't games. The rest, all games, wait behind "Show more". The backend sorts
// by name, and filtering keeps that order within each group.
export function entryGroups(entries: Entry[]): { shown: Entry[]; rest: Entry[] } {
  const guessed = entries.filter((entry) => entry.guessed);
  const setByYou = entries.filter((entry) => !entry.guessed && entry.overridden);
  const other = entries.filter((entry) => !entry.guessed && !entry.overridden);
  return {
    shown: [...guessed, ...setByYou, ...other.filter((entry) => entry.review)],
    rest: other.filter((entry) => !entry.review),
  };
}

// Shortcuts can share a folder, so the backend's total counts each folder once.
export function totalBytes(state: SizesState): number {
  return state.total_bytes ?? Object.values(state.sizes).reduce((sum, item) => sum + item.bytes, 0);
}

export function createStore<T>(initial: T) {
  let state = initial;
  const listeners = new Set<(state: T) => void>();
  return {
    get: () => state,
    set(next: T) {
      state = next;
      listeners.forEach((listener) => listener(state));
    },
    subscribe(listener: (state: T) => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

export const store = createStore(EMPTY_STATE);
