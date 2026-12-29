/** The numbers to log: one large, the rest as small lines. Used by the exercise screen and for correcting a set. */
import { fmtDuration, type Column } from '../lib/logging';
import { Icon, NumInput, parseDuration, parseSigned } from '../ui';

/**
 * "Reps hero" (design review, question 3): the value that changes most from set to set is the one
 * large number. Reps (or rounds) when the exercise has them, else the time or the distance; the
 * weight is never the large one.
 */
export const heroColumn = (cols: Column[]): Column => cols.find((c) => c.key !== 'weight') ?? cols[0];

/** Commit anything still being typed before stepping from it. */
export const commitTyping = () => (document.activeElement as HTMLElement | null)?.blur?.();

/** The large number, with large − and + either side and its word ("reps") under it. */
export function HeroStepper({
  col,
  name,
  value,
  caption,
  onType,
  onBump,
}: {
  col: Column;
  name: string;
  value: number | undefined;
  /** The word under the number, when the column's own would not say enough. */
  caption?: string;
  onType: (v: number | undefined) => void;
  onBump: (by: number) => void;
}) {
  const time = col.key === 'seconds';
  const word = col.label.toLowerCase();
  const under = time ? 'time' : col.key === 'metres' ? 'metres' : word;
  const bump = (by: number) => {
    commitTyping();
    onBump(by);
  };
  return (
    <div className="hero-stepper">
      <button type="button" className="hero-pm" aria-label={`Less ${word}`} onClick={() => bump(-col.step)}>
        {Icon.minus}
      </button>
      <div className="hero-value">
        <NumInput
          className="bignum"
          ariaLabel={`${name} ${col.label}`}
          value={value}
          placeholder="0"
          parse={time ? parseDuration : undefined}
          format={time ? fmtDuration : undefined}
          onCommit={onType}
        />
        <span className="hero-word">{caption ?? under}</span>
      </div>
      <button type="button" className="hero-pm" aria-label={`More ${word}`} onClick={() => bump(col.step)}>
        {Icon.plus}
      </button>
    </div>
  );
}

/**
 * A smaller value on one line, "− 12 kg +": the weight, usually. For a body weight exercise it is
 * what is added, "Body weight + 10 kg", with the total under it when the body weight is known.
 */
export function LineStepper({
  col,
  name,
  value,
  body,
  hand,
  times,
  onType,
  onBump,
}: {
  col: Column;
  name: string;
  value: number | undefined;
  /** A body weight exercise: the weight is added to the body's. */
  body?: { total?: number };
  /** With a different weight in each hand: which one this is. */
  hand?: string;
  /** How many of this weight there are, shown before it: "2 × 16 kg". */
  times?: number;
  onType: (v: number | undefined) => void;
  onBump: (by: number) => void;
}) {
  const word = `${col.label.toLowerCase()}${hand ? `, ${hand}` : ''}`;
  const bump = (by: number) => {
    commitTyping();
    onBump(by);
  };
  return (
    <div className="line-stepper">
      <button type="button" className="line-pm" aria-label={`Less ${word}`} onClick={() => bump(-col.step)}>
        {Icon.minus}
      </button>
      {body ? (
        <div className="body-value">
          <small>Body weight</small>
          <NumInput
            className="line-value"
            ariaLabel={`${name} ${col.label}`}
            value={value ?? 0}
            unit={col.unit}
            parse={parseSigned}
            format={(n) => `${n < 0 ? '−' : '+'} ${Math.abs(n)}`}
            onCommit={(v) => onType(v ?? 0)}
          />
          {body.total != null && <small>{body.total} kg in all</small>}
        </div>
      ) : (
        <div className="line-middle">
          {times && <span className="times">{times} ×</span>}
          <NumInput className="line-value" ariaLabel={`${name} ${col.label}${hand ? `, ${hand}` : ''}`} value={value} placeholder="0" unit={col.unit} onCommit={onType} />
        </div>
      )}
      <button type="button" className="line-pm" aria-label={`More ${word}`} onClick={() => bump(col.step)}>
        {Icon.plus}
      </button>
    </div>
  );
}
