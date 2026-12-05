// Rows used by both the Quick Access panel and the Hoard page.

import { ButtonItem, Field, PanelSectionRow, ToggleField } from "@decky/ui";
import { ReactNode, useState } from "react";

import { changeSetting, openGamePage, refresh } from "../actions";
import { rescan } from "../backend";
import { shownState, Switch } from "../settings";
import { formatBytes, RankedGame, relativeTime, totalBytes } from "../sizes";
import { strings } from "../strings";
import { useSettings, useSizes } from "./hooks";

// A value that wraps stays flush right, in line with the shorter values below it.
export function Value({ children }: { children: ReactNode }) {
  return <div style={{ textAlign: "right" }}>{children}</div>;
}

export function EnableToggle() {
  const settings = useSettings();
  return (
    <PanelSectionRow>
      <ToggleField
        label={strings.enable}
        description={settings.enabled ? strings.enableDescription : strings.offNotice}
        checked={settings.enabled}
        onChange={(value) => changeSetting("enabled", value)}
      />
    </PanelSectionRow>
  );
}

export function FeatureToggle({ setting, label, description }: { setting: Switch; label: string; description: string }) {
  const settings = useSettings();
  return (
    <PanelSectionRow>
      <ToggleField
        label={label}
        description={description}
        checked={settings[setting]}
        disabled={!settings.enabled}
        onChange={(value) => changeSetting(setting, value)}
      />
    </PanelSectionRow>
  );
}

export function GameRow({ game, description }: { game: RankedGame; description: string }) {
  return (
    <PanelSectionRow>
      <Field label={game.name} description={description} focusable highlightOnFocus onActivate={() => openGamePage(game.appid)}>
        {formatBytes(game.bytes)}
      </Field>
    </PanelSectionRow>
  );
}

// Non-Steam counts, the last scan and Rescan now.
export function ScanStatus() {
  const state = useSizes();
  const settings = useSettings();
  const [starting, setStarting] = useState(false);
  const shown = shownState(state, settings);
  const counts = shown.counts ?? { shortcut_games: 0, sized_shortcut_games: 0, guessed: 0 };
  const busy = state.scanning || starting;
  // Worked out on each render: the panel renders again each time Quick Access opens.
  const scanned = state.scanned_at ? relativeTime(state.scanned_at, Date.now() / 1000) : strings.notYet;

  return (
    <>
      {settings.scan_shortcuts ? (
        <>
          <PanelSectionRow>
            <Field label={strings.sized}>
              <Value>{strings.sizedOf(counts.sized_shortcut_games, counts.shortcut_games)}</Value>
            </Field>
          </PanelSectionRow>
          <PanelSectionRow>
            <Field label={strings.total}>
              <Value>{formatBytes(totalBytes(shown))}</Value>
            </Field>
          </PanelSectionRow>
        </>
      ) : (
        <PanelSectionRow>
          <Field label={strings.shortcutsOff} />
        </PanelSectionRow>
      )}
      <PanelSectionRow>
        <Field label={strings.lastScan}>
          <Value>{scanned}</Value>
        </Field>
      </PanelSectionRow>
      <PanelSectionRow>
        <ButtonItem
          layout="below"
          disabled={busy}
          onClick={async () => {
            setStarting(true);
            await rescan();
            setStarting(false);
            refresh();
          }}
        >
          {busy ? strings.scanning : strings.rescan}
        </ButtonItem>
      </PanelSectionRow>
    </>
  );
}
