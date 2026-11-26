import { ButtonItem, Field, PanelSectionRow, SliderField } from "@decky/ui";
import { useState } from "react";

import { changeSetting } from "../actions";
import { formatBytes, NotPlayed } from "../sizes";
import { strings } from "../strings";
import { GameRow } from "./common";

// Read-only: selecting a game opens its page, where Steam's own Uninstall is.
export function NotPlayedGames({ found, months }: { found: NotPlayed; months: number }) {
  const [showAll, setShowAll] = useState(false);
  const [showUnknown, setShowUnknown] = useState(false);
  const shown = showAll ? found.games : found.games.slice(0, 10);

  return (
    <>
      <PanelSectionRow>
        <Field label={strings.notPlayedTitle(months)} description={strings.couldFree(found.games.length, formatBytes(found.bytes))} />
      </PanelSectionRow>
      <PanelSectionRow>
        <SliderField
          label={strings.months}
          value={months}
          min={1}
          max={36}
          step={1}
          showValue
          onChange={(value) => changeSetting("stale_months", value)}
        />
      </PanelSectionRow>
      {shown.map((game) => (
        <GameRow
          key={game.appid}
          game={game}
          description={strings.lastPlayedOn(new Date(game.last_played * 1000).toLocaleDateString())}
        />
      ))}
      {!showAll && found.games.length > shown.length && (
        <PanelSectionRow>
          <ButtonItem layout="below" onClick={() => setShowAll(true)}>
            {strings.showAll(found.games.length - shown.length)}
          </ButtonItem>
        </PanelSectionRow>
      )}
      {found.unknown.length > 0 && (
        <PanelSectionRow>
          <ButtonItem
            layout="below"
            label={strings.noPlayTime(found.unknown.length, formatBytes(found.unknown_bytes))}
            description={strings.noPlayTimeDescription}
            onClick={() => setShowUnknown(!showUnknown)}
          >
            {showUnknown ? strings.hide : strings.showGames(found.unknown.length)}
          </ButtonItem>
        </PanelSectionRow>
      )}
      {showUnknown &&
        found.unknown.map((game) => <GameRow key={game.appid} game={game} description={strings.sources[game.source] ?? game.source} />)}
    </>
  );
}
