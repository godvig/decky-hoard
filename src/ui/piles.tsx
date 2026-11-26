import { ConfirmModal, Field, PanelSectionRow, showModal, SliderField, TextField, ToggleField } from "@decky/ui";
import { useState } from "react";

import { breakPiles, changeSetting, pilesBroken, steamCollections } from "../actions";
import { setPileCollection } from "../backend";
import { removePile } from "../piles";
import { Settings } from "../settings";
import { Pile, PileKey } from "../sizes";
import { strings } from "../strings";
import { useStore } from "./hooks";

function PileToggle({ pileKey, pile, disabled }: { pileKey: PileKey; pile: Pile; disabled: boolean }) {
  const turnOff = async () => {
    const collections = steamCollections();
    try {
      if (pile.collection && collections) await removePile(collections, pile.collection);
      await setPileCollection(pileKey, null, "");
    } catch (error) {
      breakPiles(error);
    }
    changeSetting(`pile_${pileKey}`, false);
  };
  return (
    <PanelSectionRow>
      <ToggleField
        label={pile.name}
        description={strings.pileGames(pile.appids.length)}
        checked={pile.on}
        disabled={disabled}
        onChange={(value) => {
          if (value || !pile.collection) {
            changeSetting(`pile_${pileKey}`, value);
            return;
          }
          // Removing a collection reaches every device on the account, so ask first.
          showModal(
            <ConfirmModal
              strTitle={strings.removePileTitle}
              strDescription={strings.removePileDescription(pile.name)}
              strOKButtonText={strings.removePile}
              onOK={turnOff}
            />,
          );
        }}
      />
    </PanelSectionRow>
  );
}

function DeviceName({ value, placeholder }: { value: string; placeholder: string }) {
  const [text, setText] = useState(value);
  return (
    <PanelSectionRow>
      <TextField
        label={strings.deviceName}
        description={strings.deviceNameDescription}
        value={text}
        placeholder={placeholder}
        onChange={(event) => setText(event.target.value)}
        // Each new name replaces every pile's collection, so only a finished name counts.
        onBlur={() => text.trim() !== value && changeSetting("device_name", text.trim())}
      />
    </PanelSectionRow>
  );
}

export function Piles({ piles, device, settings }: { piles: Record<PileKey, Pile>; device: string; settings: Settings }) {
  const broken = useStore(pilesBroken);
  return (
    <>
      <PanelSectionRow>
        <Field description={broken ? strings.pilesBroken : strings.pilesDescription(device)} bottomSeparator="none" />
      </PanelSectionRow>
      <PanelSectionRow>
        <Field description={strings.pilesWhere} bottomSeparator="none" />
      </PanelSectionRow>
      {(Object.entries(piles) as [PileKey, Pile][]).map(([key, pile]) => (
        <PileToggle key={key} pileKey={key} pile={pile} disabled={broken} />
      ))}
      {settings.pile_big && (
        <PanelSectionRow>
          <SliderField
            label={strings.pileThreshold}
            value={settings.pile_big_gib}
            min={10}
            max={500}
            step={10}
            showValue
            valueSuffix=" GB"
            onChange={(value) => changeSetting("pile_big_gib", value)}
          />
        </PanelSectionRow>
      )}
      <DeviceName value={settings.device_name} placeholder={device} />
    </>
  );
}

