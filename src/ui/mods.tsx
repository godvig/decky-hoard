import { ButtonItem, Field, PanelSectionRow } from "@decky/ui";
import { useState } from "react";

import { formatBytes, ModsOverview } from "../sizes";
import { strings } from "../strings";

// A game with mods: press A to see where they are, as Hoard found them.
function ModdedGame({ game }: { game: ModsOverview["games"][number] }) {
  const [open, setOpen] = useState(false);
  const places = [...new Set((game.mod_parts ?? []).map((part) => strings.where[part.where] ?? part.where))].join(", ");
  return (
    <>
      <PanelSectionRow>
        <Field
          label={game.name}
          description={`${strings.modsShare(Math.round(game.share * 100), formatBytes(game.bytes))} · ${places}`}
          focusable
          highlightOnFocus
          onActivate={() => setOpen(!open)}
        >
          {formatBytes(game.mods)}
        </Field>
      </PanelSectionRow>
      {open &&
        (game.mod_parts ?? []).map((part) => (
          <PanelSectionRow key={part.shown}>
            <Field
              indentLevel={1}
              label={strings.where[part.where] ?? part.where}
              description={part.where === "loose" ? `${part.shown} · ${strings.looseNote}` : part.shown}
            >
              {formatBytes(part.bytes)}
            </Field>
          </PanelSectionRow>
        ))}
    </>
  );
}

export function ModsSection({ overview }: { overview: ModsOverview }) {
  const [showAll, setShowAll] = useState(false);
  const shown = showAll ? overview.games : overview.games.slice(0, 10);
  return (
    <>
      <PanelSectionRow>
        <Field
          label={overview.games.length ? strings.modsSummary(overview.games.length, formatBytes(overview.bytes)) : strings.modsNone}
          description={strings.modsHowTo}
        />
      </PanelSectionRow>
      {shown.map((game) => (
        <ModdedGame key={game.appid} game={game} />
      ))}
      {!showAll && overview.games.length > shown.length && (
        <PanelSectionRow>
          <ButtonItem layout="below" onClick={() => setShowAll(true)}>
            {strings.showAll(overview.games.length - shown.length)}
          </ButtonItem>
        </PanelSectionRow>
      )}
    </>
  );
}
