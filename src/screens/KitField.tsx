import { EQUIPMENT, equipmentLabel, type EquipmentKey } from '../lib/equipment';
import { MultiChips } from '../ui';

const KIT = EQUIPMENT.map((e) => e.key);

/** Tick the kit there is, for a space or for you. Undefined is "not said yet", which is not the same as none. */
export function KitField({
  label,
  value,
  onChange,
  unset,
  some,
}: {
  label: string;
  value: EquipmentKey[] | undefined;
  onChange: (kit: EquipmentKey[] | undefined) => void;
  /** What it means when nothing has been said, and when some kit is ticked. */
  unset: string;
  some: string;
}) {
  return (
    <div className="field">
      <span>{label}</span>
      {/* Above the long list, since for many people one of these is the whole answer. */}
      <div className="inline">
        <button type="button" className="btn small" onClick={() => onChange([...KIT])}>
          All of it
        </button>
        {(value === undefined || value.length > 0) && (
          <button type="button" className="btn small" onClick={() => onChange([])}>
            Bodyweight only
          </button>
        )}
        {value !== undefined && (
          <button type="button" className="btn small ghost" onClick={() => onChange(undefined)}>
            Don't filter
          </button>
        )}
      </div>
      <MultiChips ariaLabel={label} options={KIT} value={value ?? []} onChange={onChange} label={equipmentLabel} />
      <span className="sub" style={{ fontWeight: 400 }}>
        {value === undefined ? unset : value.length ? some : 'Bodyweight only: exercises that need kit are filtered out.'}
      </span>
    </div>
  );
}
