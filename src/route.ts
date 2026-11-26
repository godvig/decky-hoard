// The full-screen Hoard page: where it lives, and adding and removing its route.

import { routerHook } from "@decky/api";
import { ComponentType } from "react";

export const PAGE_ROUTE = "/hoard";

// One per area in the page's sidebar, in the order they are shown.
export const AREAS = [
  "overview",
  "biggest",
  "not-played",
  "mods",
  "cleanup",
  "piles",
  "what-counts",
  "features",
  "updates",
] as const;
export type Area = (typeof AREAS)[number];

export function areaPath(area: Area): string {
  return `${PAGE_ROUTE}/${area}`;
}

// The route matches its sub-paths too, so each area has a link of its own. Returns the undo.
export function addPageRoute(page: ComponentType): () => void {
  routerHook.addRoute(PAGE_ROUTE, page);
  return () => routerHook.removeRoute(PAGE_ROUTE);
}
