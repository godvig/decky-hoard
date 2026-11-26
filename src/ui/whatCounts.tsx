import { ButtonItem, Field, PanelSectionRow, ToggleField } from "@decky/ui";
import { useState } from "react";

import { countAsGame } from "../actions";
import { Entry, entryGroups } from "../sizes";
import { strings } from "../strings";

function EntryToggle({ entry }: { entry: Entry }) {
  const description = [strings.kinds[entry.kind], entry.guessed ? strings.guessed : null, entry.overridden ? strings.setByYou : null]
    .filter(Boolean)
    .join(" · ");
  return (
    <PanelSectionRow>
      <ToggleField
        label={entry.name}
        description={description}
        checked={entry.kind === "game"}
        onChange={(value) => countAsGame(entry.appid, value)}
      />
    </PanelSectionRow>
  );
}

// Every entry with a "counts as a game" switch: the ones worth a look first, the rest on request.
export function WhatCountsAsAGame({ entries }: { entries: Entry[] }) {
  const [showAll, setShowAll] = useState(false);
  const { shown, rest } = entryGroups(entries);

  return (
    <>
      <PanelSectionRow>
        <Field description={strings.gameOrNotDescription} />
      </PanelSectionRow>
      {shown.map((entry) => (
        <EntryToggle key={entry.appid} entry={entry} />
      ))}
      {!showAll && rest.length > 0 && (
        <PanelSectionRow>
          <ButtonItem layout="below" onClick={() => setShowAll(true)}>
            {strings.showAll(rest.length)}
          </ButtonItem>
        </PanelSectionRow>
      )}
      {showAll && rest.map((entry) => <EntryToggle key={entry.appid} entry={entry} />)}
    </>
  );
}
