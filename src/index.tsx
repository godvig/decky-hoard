// Wires Hoard into Decky: the panel, the page's route, Steam's events and unloading.

import { addEventListener, definePlugin, removeEventListener } from "@decky/api";
import { staticClasses } from "@decky/ui";

import { applySettings, refresh, scheduleApply, stopActions } from "./actions";
import { getSettings } from "./backend";
import { addPageRoute } from "./route";
import { store } from "./sizes";
import { clearSizes } from "./sortOverride";
import { HoardPage } from "./ui/page";
import { Panel } from "./ui/panel";

const icon = (
  <svg width="1em" height="1em" viewBox="0 0 24 24" fill="currentColor">
    <path d="M3 5h18v4H3zm0 5h18v4H3zm0 5h18v4H3zm13-9h2v2h-2zm0 5h2v2h-2zm0 5h2v2h-2z" />
  </svg>
);

export default definePlugin(() => {
  // Typed as void by @decky/ui, but Steam returns a handle to unregister with.
  const overviewChanges = SteamClient.Apps.RegisterForAppOverviewChanges(scheduleApply) as unknown as
    | { unregister?: () => void }
    | undefined;
  const onSizesUpdated = addEventListener("sizes_updated", refresh);
  const removePageRoute = addPageRoute(HoardPage);
  getSettings().then(applySettings);
  refresh();

  return {
    name: "Hoard",
    titleView: <div className={staticClasses.Title}>Hoard</div>,
    icon,
    content: <Panel />,
    onDismount() {
      overviewChanges?.unregister?.();
      removePageRoute();
      stopActions();
      removeEventListener("sizes_updated", onSizesUpdated);
      clearSizes();
      // An open game page keeps its last render until something changes it.
      store.set({ ...store.get(), removed: true });
    },
  };
});
