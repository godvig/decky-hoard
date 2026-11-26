import { addEventListener, removeEventListener } from "@decky/api";
import { ButtonItem, Field, Navigation, PanelSectionRow } from "@decky/ui";
import { useEffect, useState } from "react";

import { openPage } from "../actions";
import { checkUpdatesNow, getUpdate, UpdateInfo } from "../backend";
import { relativeTime } from "../sizes";
import { strings } from "../strings";

// Never says "up to date" without an answer from GitHub to back it.
function updateLabel(info: UpdateInfo): string {
  if (!info.latest) return strings.latestUnknown;
  return info.available ? strings.updateAvailable(info.latest) : strings.upToDate(info.current);
}

// The backend's last answer, loaded again whenever it changes.
function useUpdateInfo() {
  const [info, setInfo] = useState<UpdateInfo | null>(null);
  useEffect(() => {
    const load = () => getUpdate().then(setInfo);
    const listener = addEventListener("updates_changed", load);
    load();
    return () => {
      removeEventListener("updates_changed", listener);
    };
  }, []);
  return [info, setInfo] as const;
}

// Shown only with "Check for updates" on. It only tells: installing stays the user's job.
export function Updates() {
  const [info, setInfo] = useUpdateInfo();
  const [checking, setChecking] = useState(false);

  if (!info) return null;
  const busy = checking || info.checking;
  const checked = info.checked_at ? relativeTime(info.checked_at, Date.now() / 1000) : strings.notChecked;

  return (
    <>
      <PanelSectionRow>
        <Field label={updateLabel(info)} description={info.available ? strings.updateHowTo : undefined} />
      </PanelSectionRow>
      <PanelSectionRow>
        <Field label={strings.lastChecked}>{checked}</Field>
      </PanelSectionRow>
      {info.available && info.url && (
        <PanelSectionRow>
          <ButtonItem
            layout="below"
            onClick={() => {
              Navigation.CloseSideMenus();
              Navigation.NavigateToExternalWeb(info.url as string);
            }}
          >
            {strings.openRelease}
          </ButtonItem>
        </PanelSectionRow>
      )}
      <PanelSectionRow>
        <ButtonItem
          layout="below"
          disabled={busy}
          onClick={async () => {
            setChecking(true);
            setInfo(await checkUpdatesNow());
            setChecking(false);
          }}
        >
          {busy ? strings.checking : strings.checkNow}
        </ButtonItem>
      </PanelSectionRow>
    </>
  );
}

// The panel's one line about updates, only when there is one. A opens the page's Updates.
export function UpdateNotice() {
  const [info] = useUpdateInfo();
  if (!info?.available || !info.latest) return null;
  return (
    <PanelSectionRow>
      <ButtonItem layout="below" description={strings.updateNoticeDescription} onClick={() => openPage("updates")}>
        {strings.updateAvailable(info.latest)}
      </ButtonItem>
    </PanelSectionRow>
  );
}
