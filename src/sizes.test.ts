import { describe, expect, it, vi } from "vitest";

import { createStore, EMPTY_STATE, Entry, entryGroups, formatBytes, relativeTime, sizeText, SizesState, STEAM_GAME_APP_TYPE, THIRD_PARTY_APP_TYPE, totalBytes } from "./sizes";

const GB = 1024 ** 3;
const MB = 1024 ** 2;

function state(overrides: Partial<SizesState>): SizesState {
  return { ...EMPTY_STATE, ...overrides };
}

describe("formatBytes", () => {
  it("uses MB below one GB", () => {
    expect(formatBytes(512 * MB)).toBe("512 MB");
    expect(formatBytes(0)).toBe("0 MB");
  });

  it("uses one decimal for GB", () => {
    expect(formatBytes(GB)).toBe("1.0 GB");
    expect(formatBytes(87.44 * GB)).toBe("87.4 GB");
  });

  it("uses two decimals for TB", () => {
    expect(formatBytes(1536 * GB)).toBe("1.50 TB");
  });
});

describe("sizeText", () => {
  const shortcut = { appid: 3000000001, app_type: THIRD_PARTY_APP_TYPE };
  const steamGame = { appid: 10, app_type: STEAM_GAME_APP_TYPE, size_on_disk: String(20 * GB) };

  it("shows base and mods for a sized shortcut", () => {
    const s = state({ sizes: { 3000000001: { name: "A", bytes: 15 * GB, base: 10 * GB, mods: 5 * GB, source: "folder", paths: [] } } });
    expect(sizeText(s, shortcut, false)).toBe("10.0 GB game + 5.0 GB mods");
    expect(sizeText(s, shortcut, true)).toBe("10.0 GB + 5.0 GB mods");
  });

  it("shows only the size when there are no mods", () => {
    const s = state({ steam: { 10: { name: "B", base: 2 * GB, mods: 0 } } });
    expect(sizeText(s, steamGame, false)).toBe("2.0 GB");
    expect(sizeText(s, steamGame, true)).toBe("2.0 GB");
  });

  it("shows only the size when no rule covers the game, claiming nothing about mods", () => {
    const s = state({ sizes: { 3000000001: { name: "A", bytes: GB, base: GB, mods: 0, mods_known: false, source: "rom", paths: [] } } });
    expect(sizeText(s, shortcut, false)).toBe("1.0 GB");
    expect(sizeText(s, shortcut, true)).toBe("1.0 GB");
  });

  it("falls back to Steam's size for a Steam game not scanned yet", () => {
    expect(sizeText(EMPTY_STATE, steamGame, false)).toBe("20.0 GB");
  });

  it("shows nothing for an unsized shortcut or an uninstalled game", () => {
    expect(sizeText(EMPTY_STATE, shortcut, false)).toBeNull();
    expect(sizeText(EMPTY_STATE, { ...steamGame, size_on_disk: "0" }, false)).toBeNull();
  });
});

describe("relativeTime", () => {
  const now = 1_800_000_000;
  const ago = (seconds: number) => relativeTime(now - seconds, now);

  it("says just now under a minute, and for a time ahead of now", () => {
    expect(ago(0)).toBe("just now");
    expect(ago(59)).toBe("just now");
    expect(ago(-3600)).toBe("just now");
  });

  it("counts whole minutes under an hour", () => {
    expect(ago(60)).toBe("1 minute ago");
    expect(ago(119)).toBe("1 minute ago");
    expect(ago(120)).toBe("2 minutes ago");
    expect(ago(59 * 60 + 59)).toBe("59 minutes ago");
  });

  it("counts whole hours under a day", () => {
    expect(ago(3600)).toBe("1 hour ago");
    expect(ago(2 * 3600)).toBe("2 hours ago");
    expect(ago(24 * 3600 - 1)).toBe("23 hours ago");
  });

  it("says 1 day ago from one day up to two, never yesterday", () => {
    expect(ago(24 * 3600)).toBe("1 day ago");
    expect(ago(48 * 3600 - 1)).toBe("1 day ago");
  });

  it("counts whole days from two days on", () => {
    expect(ago(48 * 3600)).toBe("2 days ago");
    expect(ago(3 * 24 * 3600 + 5)).toBe("3 days ago");
    expect(ago(40 * 24 * 3600)).toBe("40 days ago");
  });
});

describe("entryGroups", () => {
  const entry = (name: string, kind: Entry["kind"], guessed: boolean, overridden: boolean): Entry => ({
    appid: name,
    name,
    kind,
    guessed,
    overridden,
    review: kind !== "game" || guessed,
  });

  it("lists guessed entries first, then the ones set by the user, then other non-games", () => {
    const entries = [
      entry("Chrome", "app", false, false),
      entry("Doom", "game", false, true),
      entry("Mystery", "game", true, false),
      entry("Proton", "tool", false, false),
      entry("Quake", "game", false, false),
      entry("RetroArch", "emulator", false, true),
      entry("Zork", "game", true, false),
    ];
    const { shown, rest } = entryGroups(entries);
    expect(shown.map((e) => e.name)).toEqual(["Mystery", "Zork", "Doom", "RetroArch", "Chrome", "Proton"]);
    expect(rest.map((e) => e.name)).toEqual(["Quake"]);
  });

  it("keeps every entry exactly once", () => {
    const entries = [entry("A", "game", false, false), entry("B", "app", false, true), entry("C", "game", true, false)];
    const { shown, rest } = entryGroups(entries);
    expect([...shown, ...rest].map((e) => e.name).sort()).toEqual(["A", "B", "C"]);
  });
});

describe("totalBytes", () => {
  it("prefers the backend's deduplicated total", () => {
    expect(totalBytes(state({ total_bytes: 7 }))).toBe(7);
  });

  it("sums shortcuts when no total was sent", () => {
    const item = { name: "", base: 0, mods: 0, source: "folder", paths: [] };
    expect(totalBytes(state({ sizes: { 1: { ...item, bytes: 2 }, 2: { ...item, bytes: 3 } } }))).toBe(5);
  });
});

describe("createStore", () => {
  it("notifies subscribers until they unsubscribe", () => {
    const store = createStore(EMPTY_STATE);
    const listener = vi.fn();
    const unsubscribe = store.subscribe(listener);
    const next = state({ scanning: true });
    store.set(next);
    expect(listener).toHaveBeenCalledWith(next);
    expect(store.get()).toBe(next);
    unsubscribe();
    store.set(EMPTY_STATE);
    expect(listener).toHaveBeenCalledTimes(1);
  });
});
