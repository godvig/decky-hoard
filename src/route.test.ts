import { describe, expect, it, vi } from "vitest";

const routerHook = vi.hoisted(() => ({ addRoute: vi.fn(), removeRoute: vi.fn() }));
vi.mock("@decky/api", () => ({ routerHook }));

import { addPageRoute, AREAS, areaPath, PAGE_ROUTE } from "./route";

describe("page route", () => {
  it("adds the route, and the undo given back on unload removes it", () => {
    const page = () => null;
    const remove = addPageRoute(page);
    expect(routerHook.addRoute).toHaveBeenCalledWith(PAGE_ROUTE, page);
    expect(routerHook.removeRoute).not.toHaveBeenCalled();
    remove();
    expect(routerHook.removeRoute).toHaveBeenCalledWith(PAGE_ROUTE);
  });

  it("gives every area a path under the page's route", () => {
    expect(areaPath("not-played")).toBe("/hoard/not-played");
    expect(new Set(AREAS.map(areaPath)).size).toBe(AREAS.length);
  });
});
