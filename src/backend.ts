// The backend's callables, in one place so every section calls the same ones.

import { callable } from "@decky/api";

import { Settings } from "./settings";
import { Leftovers, PileKey, RemoveResult, SizesState } from "./sizes";

export interface UpdateInfo {
  current: string;
  latest: string | null;
  checked_at: number;
  checking: boolean;
  available: boolean;
  // Built by the backend from the checked version, never taken from GitHub's reply.
  url: string | null;
}

export const getSizes = callable<[], SizesState>("get_sizes");
export const rescan = callable<[], boolean>("rescan");
export const getSettings = callable<[], Settings>("get_settings");
export const setSetting = callable<[key: keyof Settings, value: boolean | number | string], Settings>("set_setting");
export const getVersion = callable<[], string>("get_version");
export const getUpdate = callable<[], UpdateInfo>("get_update");
export const checkUpdatesNow = callable<[], UpdateInfo>("check_updates_now");
export const setAppTypes = callable<[types: Record<string, number>], boolean>("set_app_types");
export const setLastPlayed = callable<[times: Record<string, number>], boolean>("set_last_played");
export const setCountsAsGame = callable<[appid: string, counts: boolean], SizesState>("set_counts_as_game");
export const findLeftovers = callable<[], Leftovers>("find_leftovers");
export const removeShaderCaches = callable<[paths: string[]], RemoveResult>("remove_shader_caches");
export const removePrefix = callable<[path: string], RemoveResult>("remove_prefix");
export const setPileCollection = callable<[key: PileKey, id: string | null, name: string], unknown>("set_pile_collection");
