import { EQUIPMENT_GROUPS, equipmentLabel, type EquipmentKey } from '../lib/equipment';
import { GroupedChoices } from './GroupedChoices';

/** Tick the equipment a place has, a group at a time. Undefined is "not said yet", which is not the same as none. */
export function KitField({ value, onChange }: { value: EquipmentKey[] | undefined; onChange: (kit: EquipmentKey[]) => void }) {
  return (
    <div className="field">
      <span>Equipment here</span>
      <div className="card flush kit-field">
        <GroupedChoices<EquipmentKey> counts groups={EQUIPMENT_GROUPS} value={value ?? []} label={equipmentLabel} onChange={onChange} />
      </div>
      {!value?.length && <span className="sub">None ticked: only exercises that need no equipment.</span>}
    </div>
  );
}
