import { useState } from 'react';
import { Icon } from '../ui';
import { COMMON_SIZES, nextCount, ownedText, withCount, type ListedKit, type OwnedWeight } from '../lib/weights';

/**
 * Which sizes a place has: one line naming them, opening to the sizes. A tap is one, a second is a
 * pair, a third is none.
 */
export function OwnedSizes({ kit, label, value, onChange }: { kit: ListedKit; label: string; value: OwnedWeight[]; onChange: (v: OwnedWeight[]) => void }) {
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState('');
  const sizes = [...new Set([...COMMON_SIZES[kit], ...value.map((w) => w.kg)])].sort((a, b) => a - b);
  const kg = Math.round(Number(typed.replace(',', '.')) * 100) / 100;
  const canAdd = kg > 0 && kg <= 500 && !value.some((w) => w.kg === kg);
  const add = () => {
    if (!canAdd) return;
    onChange(withCount(value, kg, 1));
    setTyped('');
  };
  return (
    <div className="owned">
      <button type="button" className="owned-line" aria-expanded={open} onClick={() => setOpen(!open)}>
        <b>{label}</b>
        <span className="grow">{ownedText(value) || 'Which sizes?'}</span>
        <span className={`chev${open ? ' open' : ''}`}>{Icon.chevDown}</span>
      </button>
      {open && (
        <>
          <span className="sub">Tap once for one, twice for a pair.</span>
          <div className="chips" role="group" aria-label={`${label}, kg`}>
            {sizes.map((size) => {
              const count = value.find((w) => w.kg === size)?.count ?? 0;
              return (
                <button
                  key={size}
                  type="button"
                  className={`chip${count ? ' on' : ''}`}
                  aria-label={`${size} kg, ${count || 'none'}`}
                  onClick={() => onChange(withCount(value, size, nextCount(count)))}
                >
                  {size}
                  {count > 1 && <small> × {count}</small>}
                </button>
              );
            })}
          </div>
          <div className="owned-add">
            <input
              inputMode="decimal"
              aria-label={`Another size of ${label.toLowerCase()}, kg`}
              placeholder="Other, kg"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && add()}
            />
            <button type="button" className="btn small" disabled={!canAdd} onClick={add}>
              Add
            </button>
          </div>
        </>
      )}
    </div>
  );
}
