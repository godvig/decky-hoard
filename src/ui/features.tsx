import { strings } from "../strings";
import { FeatureToggle } from "./common";

export function Features() {
  return (
    <>
      <FeatureToggle setting="size_label" label={strings.sizeLabel} description={strings.sizeLabelDescription} />
      <FeatureToggle setting="sort_override" label={strings.includeMods} description={strings.includeModsDescription} />
      <FeatureToggle setting="scan_shortcuts" label={strings.scanShortcuts} description={strings.scanShortcutsDescription} />
      <FeatureToggle setting="biggest_games" label={strings.biggestGames} description={strings.biggestGamesDescription} />
      <FeatureToggle setting="not_played" label={strings.notPlayed} description={strings.notPlayedDescription} />
      <FeatureToggle setting="mods_overview" label={strings.modsOverview} description={strings.modsOverviewDescription} />
      <FeatureToggle setting="cleanup" label={strings.cleanupFeature} description={strings.cleanupFeatureDescription} />
      <FeatureToggle setting="remove_prefixes" label={strings.removePrefixes} description={strings.removePrefixesDescription} />
    </>
  );
}
