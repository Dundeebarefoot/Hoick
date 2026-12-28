import { EQUIPMENT_GROUPS, equipmentLabel, type EquipmentKey } from '../lib/equipment';
import { LISTED_KIT, type OwnedWeights } from '../lib/weights';
import { GroupedChoices } from './GroupedChoices';
import { OwnedSizes } from './OwnedSizes';

/**
 * Tick the equipment a place has, a group at a time. Undefined is "not said yet", which is not the
 * same as none. Ticked kettlebells and dumbbells can say which sizes there are.
 */
export function KitField({
  value,
  onChange,
  weights,
  onWeights,
}: {
  value: EquipmentKey[] | undefined;
  onChange: (kit: EquipmentKey[]) => void;
  weights: OwnedWeights;
  onWeights: (w: OwnedWeights) => void;
}) {
  return (
    <div className="field">
      <span>Equipment here</span>
      <div className="card flush kit-field">
        <GroupedChoices<EquipmentKey>
          counts
          groups={EQUIPMENT_GROUPS}
          value={value ?? []}
          label={equipmentLabel}
          onChange={onChange}
          more={(keys) =>
            LISTED_KIT.filter((k) => keys.includes(k) && value?.includes(k)).map((k) => (
              <OwnedSizes key={k} kit={k} label={equipmentLabel(k)} value={weights[k] ?? []} onChange={(v) => onWeights({ ...weights, [k]: v })} />
            ))
          }
        />
      </div>
      {!value?.length && <span className="sub">None ticked: only exercises that need no equipment.</span>}
    </div>
  );
}
