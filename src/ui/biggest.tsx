import { Field, PanelSectionRow } from "@decky/ui";

import { formatBytes, RankedGame } from "../sizes";
import { strings } from "../strings";
import { GameRow } from "./common";

export function BiggestGames({ games }: { games: RankedGame[] }) {
  if (games.length === 0) {
    return (
      <PanelSectionRow>
        <Field label={strings.noGames} />
      </PanelSectionRow>
    );
  }
  return (
    <>
      {games.map((game) => (
        <GameRow
          key={game.appid}
          game={game}
          description={[strings.sources[game.source] ?? game.source, game.mods > 0 ? strings.withMods(formatBytes(game.mods)) : null]
            .filter(Boolean)
            .join(" · ")}
        />
      ))}
    </>
  );
}
