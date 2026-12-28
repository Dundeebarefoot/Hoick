import { useState, type ReactNode } from 'react';
import { Icon, MultiChips } from '../ui';

export interface ChoiceGroup<T extends string> {
  label: string;
  keys: readonly T[];
}

/**
 * Many choices, kept short: a row for each group, one open at a time, with its choices as chips
 * inside in alphabetical order. A closed group names what is picked in it. A group of one is not
 * worth opening, so its row is the choice itself, with a tick when picked. Used by the exercise
 * filters and a place's equipment.
 */
export function GroupedChoices<T extends string>({
  groups,
  value,
  onChange,
  label,
  counts,
  more,
}: {
  groups: readonly ChoiceGroup<T>[];
  value: readonly T[];
  onChange: (v: T[]) => void;
  label: (key: T) => string;
  /** Say how many are picked ("3 of 8") rather than which, and offer a whole group at once. */
  counts?: boolean;
  /** Anything to say about what is picked in the open group, under its choices. */
  more?: (keys: readonly T[]) => ReactNode;
}) {
  const [open, setOpen] = useState<string>();
  const rows = groups
    .filter((g) => g.keys.length)
    .map((g) => ({ name: g.keys.length === 1 ? label(g.keys[0]) : g.label, keys: [...g.keys].sort((a, b) => label(a).localeCompare(label(b))) }));
  return (
    <>
      {rows.map(({ name, keys }) => {
        const picked = keys.filter((k) => value.includes(k));
        const others = value.filter((k) => !keys.includes(k));
        if (keys.length === 1)
          return (
            <button key={name} type="button" className="row choice-row" aria-pressed={!!picked.length} onClick={() => onChange([...others, ...(picked.length ? [] : keys)])}>
              <span className="grow title">{name}</span>
              <span className={`choice-tick${picked.length ? ' on' : ''}`}>{picked.length > 0 && Icon.check}</span>
            </button>
          );
        const isOpen = open === name;
        return (
          <div key={name} className="choice-group">
            <button type="button" className="row choice-row" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? undefined : name)}>
              <span className="title">{name}</span>
              <span className="grow choice-picked">{counts ? `${picked.length} of ${keys.length}` : picked.map(label).join(', ')}</span>
              <span className={`chev${isOpen ? ' open' : ''}`}>{Icon.chevDown}</span>
            </button>
            {isOpen && (
              <div className="choice-body">
                <MultiChips ariaLabel={name} options={keys} value={picked} onChange={(v) => onChange([...others, ...v])} label={label} />
                {counts && (
                  <button type="button" className="btn small ghost" onClick={() => onChange(picked.length === keys.length ? others : [...others, ...keys])}>
                    {picked.length === keys.length ? 'None' : 'All'}
                  </button>
                )}
                {more?.(keys)}
              </div>
            )}
          </div>
        );
      })}
    </>
  );
}
