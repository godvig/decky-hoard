import { ButtonItem, ConfirmModal, Field, PanelSectionRow, showModal } from "@decky/ui";
import { useState } from "react";

import { findLeftovers, removePrefix, removeShaderCaches } from "../backend";
import { formatBytes, Leftover, Leftovers, RemoveResult } from "../sizes";
import { appOverview } from "../sortOverride";
import { strings } from "../strings";
import { useSettings } from "./hooks";

function leftoverName(leftover: Leftover) {
  return appOverview(Number(leftover.appid))?.display_name || strings.appName(leftover.appid);
}

function LeftoverRow({ leftover, onActivate }: { leftover: Leftover; onActivate?: () => void }) {
  return (
    <PanelSectionRow>
      <Field label={leftoverName(leftover)} description={leftover.shown} focusable indentLevel={1} onActivate={onActivate} onClick={onActivate}>
        {formatBytes(leftover.bytes)}
      </Field>
    </PanelSectionRow>
  );
}

// The one place Hoard removes anything: a dry run first, then exact paths to confirm.
export function CleanUp() {
  const [found, setFound] = useState<Leftovers | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<RemoveResult | null>(null);
  const [showPrefixes, setShowPrefixes] = useState(false);
  const mayRemovePrefixes = useSettings().remove_prefixes;

  const look = async () => {
    setBusy(true);
    setFound(await findLeftovers());
    setBusy(false);
  };
  const remove = async (leftovers: Leftover[]) => {
    setBusy(true);
    setResult(await removeShaderCaches(leftovers.map((leftover) => leftover.path)));
    setFound(await findLeftovers());
    setBusy(false);
  };
  const removeOnePrefix = async (leftover: Leftover) => {
    setBusy(true);
    setResult(await removePrefix(leftover.path));
    setFound(await findLeftovers());
    setBusy(false);
  };
  // A prefix may hold saves, so each one is confirmed on its own.
  const confirmPrefix = (leftover: Leftover) =>
    showModal(
      <ConfirmModal
        strTitle={strings.removePrefixTitle}
        strDescription={
          <>
            <div style={{ fontSize: "0.85em", wordBreak: "break-all" }}>{leftover.shown}</div>
            <p>{strings.removePrefixDescription(leftoverName(leftover), formatBytes(leftover.bytes))}</p>
          </>
        }
        strOKButtonText={strings.remove}
        onOK={() => removeOnePrefix(leftover)}
      />,
    );
  const confirm = (leftovers: Leftover[], bytes: number) =>
    showModal(
      <ConfirmModal
        strTitle={strings.removeTitle}
        strDescription={
          <>
            <div style={{ maxHeight: "40vh", overflowY: "auto", fontSize: "0.85em", wordBreak: "break-all" }}>
              {leftovers.map((leftover) => (
                <div key={leftover.path}>{`${leftover.shown} (${formatBytes(leftover.bytes)})`}</div>
              ))}
            </div>
            <p>{strings.removeTotal(formatBytes(bytes))}</p>
          </>
        }
        strOKButtonText={strings.remove}
        onOK={() => remove(leftovers)}
      />,
    );

  return (
    <>
      <PanelSectionRow>
        <ButtonItem layout="below" description={strings.cleanupDescription} disabled={busy} onClick={look}>
          {busy ? strings.finding : strings.findLeftovers}
        </ButtonItem>
      </PanelSectionRow>
      {result && (
        <PanelSectionRow>
          <Field label={strings.removed(formatBytes(result.bytes), result.skipped.length)} />
        </PanelSectionRow>
      )}
      {found && !found.ok && (
        <PanelSectionRow>
          <Field description={strings.libraryMissing(found.missing.join(", "))} />
        </PanelSectionRow>
      )}
      {found?.ok && (
        <>
          <PanelSectionRow>
            <Field
              label={found.shader.length ? strings.shaderCaches(found.shader.length, formatBytes(found.shader_bytes)) : strings.noShaderCaches}
              description={found.shader.length ? strings.shaderCachesDescription : undefined}
            />
          </PanelSectionRow>
          {found.shader.slice(0, 10).map((leftover) => (
            <LeftoverRow key={leftover.path} leftover={leftover} />
          ))}
          {found.shader.length > 0 && (
            <PanelSectionRow>
              <ButtonItem layout="below" disabled={busy} onClick={() => confirm(found.shader, found.shader_bytes)}>
                {busy ? strings.removing : strings.removeShaderCaches(found.shader.length, formatBytes(found.shader_bytes))}
              </ButtonItem>
            </PanelSectionRow>
          )}
          {found.prefixes.length > 0 && (
            <PanelSectionRow>
              <ButtonItem
                layout="below"
                label={strings.prefixesFound(found.prefixes.length, formatBytes(found.prefix_bytes))}
                description={mayRemovePrefixes ? strings.prefixesDescription : strings.prefixesListedOnly}
                onClick={() => setShowPrefixes(!showPrefixes)}
              >
                {showPrefixes ? strings.hide : strings.showGames(found.prefixes.length)}
              </ButtonItem>
            </PanelSectionRow>
          )}
          {showPrefixes &&
            found.prefixes.map((leftover) => (
              <LeftoverRow key={leftover.path} leftover={leftover} onActivate={busy || !mayRemovePrefixes ? undefined : () => confirmPrefix(leftover)} />
            ))}
        </>
      )}
    </>
  );
}

