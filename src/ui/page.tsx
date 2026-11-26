// The full-screen Hoard page: every list and setting, one sidebar entry per area.

import { DialogControlsSectionHeader, SidebarNavigation } from "@decky/ui";
import { ReactNode } from "react";

import { areaPath, Area } from "../route";
import { shownState } from "../settings";
import { strings } from "../strings";
import { BiggestGames } from "./biggest";
import { CleanUp } from "./cleanup";
import { EnableToggle, ScanStatus } from "./common";
import { Features } from "./features";
import { useSettings, useSizes } from "./hooks";
import { ModsSection } from "./mods";
import { NotPlayedGames } from "./notPlayed";
import { Piles } from "./piles";
import { Updates } from "./updates";
import { WhatCountsAsAGame } from "./whatCounts";

interface PageArea {
  area: Area;
  title: string;
  content: ReactNode;
  // Settings start a group of their own, below a separator.
  settings?: boolean;
}

let warnedNoSidebar = false;

// Clear of Steam's header at the top, scrolled by the focused row.
function Column({ children }: { children: ReactNode }) {
  return <div style={{ height: "100%", overflowY: "auto", padding: "56px 24px 24px", boxSizing: "border-box" }}>{children}</div>;
}

export function HoardPage() {
  const state = useSizes();
  const settings = useSettings();
  const shown = shownState(state, settings);

  // Off, the page holds what the panel used to: the switch, its notice and the greyed features.
  if (!settings.enabled) {
    return (
      <Column>
        <EnableToggle />
        <DialogControlsSectionHeader>{strings.features}</DialogControlsSectionHeader>
        <Features />
      </Column>
    );
  }

  const areas: PageArea[] = [
    { area: "overview", title: strings.overviewTitle, content: <ScanStatus /> },
    settings.biggest_games && { area: "biggest", title: strings.biggestTitle, content: <BiggestGames games={shown.biggest ?? []} /> },
    settings.not_played &&
      shown.not_played && {
        area: "not-played",
        title: strings.notPlayed,
        content: <NotPlayedGames found={shown.not_played} months={settings.stale_months} />,
      },
    settings.mods_overview && shown.mods && { area: "mods", title: strings.modsTitle, content: <ModsSection overview={shown.mods} /> },
    settings.cleanup && { area: "cleanup", title: strings.cleanupTitle, content: <CleanUp /> },
    shown.piles && {
      area: "piles",
      title: strings.pilesTitle,
      content: <Piles piles={shown.piles} device={shown.device ?? ""} settings={settings} />,
    },
    { area: "what-counts", title: strings.gameOrNot, content: <WhatCountsAsAGame entries={shown.entries ?? []} />, settings: true },
    { area: "features", title: strings.features, content: <Features />, settings: true },
    settings.check_updates && { area: "updates", title: strings.updatesTitle, content: <Updates />, settings: true },
  ].filter(Boolean) as PageArea[];

  // Found in Steam's code at runtime. Without it, one long column still holds everything.
  if (!SidebarNavigation) {
    if (!warnedNoSidebar) {
      warnedNoSidebar = true;
      console.warn("[Hoard] Steam's sidebar navigation not found, the Hoard page shows one column");
    }
    return (
      <Column>
        {areas.map(({ area, title, content }) => (
          <div key={area}>
            <DialogControlsSectionHeader>{title}</DialogControlsSectionHeader>
            {content}
          </div>
        ))}
      </Column>
    );
  }

  const firstSetting = areas.findIndex((entry) => entry.settings);
  const pages = areas.map(({ area, title, content }) => ({ title, content, route: areaPath(area), identifier: area }));
  return (
    <SidebarNavigation
      title={strings.pageTitle}
      showTitle
      pages={firstSetting > 0 ? [...pages.slice(0, firstSetting), "separator" as const, ...pages.slice(firstSetting)] : pages}
    />
  );
}
