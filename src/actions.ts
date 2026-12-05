// What the panel and the page do: fetch the scan results, apply them to Steam, change
// settings and keep piles in step. Shared by every section, so they all see the same state.

import { Navigation } from "@decky/ui";

import { getSizes, setAppTypes, setCountsAsGame, setLastPlayed, setPileCollection, setSetting } from "./backend";
import { patchGamePage } from "./gamePage";
import { collectionStoreOf, syncPile } from "./piles";
import { Area, areaPath } from "./route";
import { Settings, settingsStore, shownState, sortOverrideOn } from "./settings";
import { createStore, Pile, PileKey, store } from "./sizes";
import { applySizes, appOverview, appTypes, lastPlayed, setSortOverrideEnabled } from "./sortOverride";

const REAPPLY_DELAY_MS = 1000;
// Steam syncs collections to the cloud, so a slider being dragged must not write on every step.
const PILE_SYNC_DELAY_MS = 3000;

let reapplyTimer: ReturnType<typeof setTimeout> | undefined;
let unpatchGamePage: (() => void) | undefined;
let reported = "";
let pileTimer: ReturnType<typeof setTimeout> | undefined;
let syncingPiles = false;
// Set once Steam's collections fail Hoard's checks: Piles stay paused until Hoard reloads.
export const pilesBroken = createStore<boolean>(false);

export function steamCollections() {
  return collectionStoreOf((globalThis as { collectionStore?: unknown }).collectionStore);
}

export function breakPiles(reason: unknown) {
  if (!pilesBroken.get()) console.warn("[Hoard] Piles paused:", reason);
  pilesBroken.set(true);
}

async function syncPiles() {
  const state = store.get();
  const on = Object.entries(state.piles ?? {}).filter(([, pile]) => pile.on) as [PileKey, Pile][];
  if (!settingsStore.get().enabled || pilesBroken.get() || syncingPiles || on.length === 0) return;
  const collections = steamCollections();
  if (!collections) return breakPiles("Steam's collection store is missing or changed");
  syncingPiles = true;
  let changed = false;
  try {
    for (const [key, pile] of on) {
      const result = await syncPile(collections, pile, appOverview);
      if (result.kind === "made" || result.kind === "renamed") await setPileCollection(key, result.collection.id, result.collection.name);
      if (result.kind === "gone") {
        await setPileCollection(key, null, "");
        await setSetting(`pile_${key}`, false);
      }
      changed ||= result.kind !== "kept";
    }
  } catch (error) {
    breakPiles(error);
  } finally {
    syncingPiles = false;
  }
  if (changed) refresh();
}

function schedulePileSync() {
  clearTimeout(pileTimer);
  pileTimer = setTimeout(syncPiles, PILE_SYNC_DELAY_MS);
}

export function apply() {
  applySizes(shownState(store.get(), settingsStore.get()));
}

export function scheduleApply() {
  clearTimeout(reapplyTimer);
  reapplyTimer = setTimeout(apply, REAPPLY_DELAY_MS);
}

export async function refresh() {
  let next = await getSizes();
  // Only the frontend can ask Steam what an app is and when it was last played. What that
  // means is the backend's call.
  const types = appTypes(Object.keys(next.steam ?? {}));
  const times = lastPlayed([...Object.keys(next.steam ?? {}), ...Object.keys(next.sizes ?? {})]);
  if (JSON.stringify([types, times]) !== reported) {
    reported = JSON.stringify([types, times]);
    await Promise.all([setAppTypes(types), setLastPlayed(times)]);
    next = await getSizes();
  }
  store.set(next);
  apply();
  schedulePileSync();
}

export function openGamePage(appid: string) {
  Navigation.CloseSideMenus();
  Navigation.Navigate(`/library/app/${appid}`);
}

export function openPage(area: Area = "overview") {
  Navigation.CloseSideMenus();
  Navigation.Navigate(areaPath(area));
}

// Brings every feature in line with the settings. With Hoard off, Steam is left as stock:
// its own sizes, and no patch on the game page.
export function applySettings(next: Settings) {
  settingsStore.set(next);
  setSortOverrideEnabled(sortOverrideOn(next), shownState(store.get(), next));
  if (next.enabled && !unpatchGamePage) unpatchGamePage = patchGamePage();
  if (!next.enabled && unpatchGamePage) {
    unpatchGamePage();
    unpatchGamePage = undefined;
  }
}

export async function changeSetting(key: keyof Settings, value: boolean | number | string) {
  applySettings({ ...settingsStore.get(), [key]: value });
  applySettings(await setSetting(key, value));
  // Turning something on can start a scan.
  refresh();
}

export async function countAsGame(appid: string, counts: boolean) {
  store.set(await setCountsAsGame(appid, counts));
  apply();
}

// On unload: no timer may fire into a Steam that Hoard no longer patches.
export function stopActions() {
  unpatchGamePage?.();
  unpatchGamePage = undefined;
  clearTimeout(reapplyTimer);
  clearTimeout(pileTimer);
}
