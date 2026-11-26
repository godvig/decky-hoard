// The Quick Access panel: the switch, the scan, a way to the page, and support.

import { ButtonItem, Field, Navigation, PanelSection, PanelSectionRow, useQuickAccessVisible } from "@decky/ui";
import { useEffect, useState } from "react";

import { openPage, refresh } from "../actions";
import { getVersion } from "../backend";
import { KOFI_URL, strings } from "../strings";
import { EnableToggle, ScanStatus } from "./common";
import { useSettings, useSizes } from "./hooks";
import { UpdateNotice } from "./updates";

export function Panel() {
  const state = useSizes();
  const settings = useSettings();
  const [version, setVersion] = useState("");
  // Quick Access can stay mounted while closed. This renders the panel again each time it
  // opens, so relative times are worked out afresh without a timer.
  useQuickAccessVisible();

  useEffect(() => {
    refresh();
    getVersion().then(setVersion);
  }, []);

  return (
    <>
      <PanelSection>
        <EnableToggle />
      </PanelSection>
      {settings.enabled && (
        <PanelSection title={strings.shortcutsTitle}>
          <ScanStatus />
        </PanelSection>
      )}
      {!settings.enabled && Object.values(state.piles ?? {}).some((pile) => pile.collection) && (
        <PanelSection>
          <PanelSectionRow>
            <Field description={strings.pilesWhileOff} />
          </PanelSectionRow>
        </PanelSection>
      )}
      <PanelSection>
        {/* Also with Hoard off: the page holds the feature switches. */}
        <PanelSectionRow>
          <ButtonItem layout="below" description={strings.openHoardDescription} onClick={() => openPage()}>
            {strings.openHoard}
          </ButtonItem>
        </PanelSectionRow>
        {settings.enabled && settings.check_updates && <UpdateNotice />}
      </PanelSection>
      {/* Keep this section last: the Ko-fi button is meant to be the panel's last stop. */}
      <PanelSection>
        <PanelSectionRow>
          <Field description={strings.support} bottomSeparator="none" />
        </PanelSectionRow>
        <PanelSectionRow>
          <ButtonItem
            layout="below"
            onClick={() => {
              Navigation.CloseSideMenus();
              Navigation.NavigateToExternalWeb(KOFI_URL);
            }}
          >
            {strings.supportButton}
          </ButtonItem>
        </PanelSectionRow>
        <PanelSectionRow>
          <Field label={strings.version}>{version}</Field>
        </PanelSectionRow>
      </PanelSection>
    </>
  );
}
