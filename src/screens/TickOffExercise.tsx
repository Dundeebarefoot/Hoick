import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { Exercise, RoutineItem, TimerPreset } from '../db/schema';
import { attachedTimer, startPreset } from '../lib/exerciseTimer';
import { cueLines, roundParts, targetLine, timerLabel, weekTargets } from '../lib/prescription';
import { describeSpec } from '../lib/timer';
import { formatLabel, formatOf, isTimed, methodSpec, tickOffPlan } from '../lib/method';
import { videoFor, videoSearchUrl } from '../lib/videos';
import { useTimer, useTimerPrefs } from '../timerContext';
import { Icon } from '../ui';
import { ExerciseTimerRow } from './ExerciseTimer';
import { FormatPill, FormatSheet, type FormatProps } from './FormatSheet';

/**
 * The exercise screen for a tick-off session (nothing typed, only what to do), laid out top
 * to bottom: name and labels, the target, the round, the timer, form notes and the video.
 * The free text in the routine is broken into tiles where it follows a pattern
 * (`src/lib/prescription.ts`) and shown as written where it does not.
 */
export function TickOffExercise({
  exercise,
  item: stored,
  presets,
  inGroup,
  format: change,
  onChangeTimer,
}: {
  exercise: Exercise;
  item: RoutineItem;
  presets: TimerPreset[];
  /** Part of a superset or circuit, which takes turns rather than following a clock. */
  inGroup: boolean;
  /** What the format sheet needs to save its changes. */
  format: Pick<FormatProps, 'sets' | 'rest' | 'onItem' | 'onAddSet' | 'onRemoveSet' | 'onRest'>;
  /** Open the sheet to pick, add or remove the exercise's timer. */
  onChangeTimer: () => void;
}) {
  const timer = useTimer();
  const [prefs] = useTimerPrefs();
  const nav = useNavigate();
  const [formatOpen, setFormatOpen] = useState(false);

  // An EMOM, AMRAP or Intervals chosen for the exercise is its timer here, named after it. An
  // attached EMOM timer counts as one, so its rounds are the exercise's rounds and can be changed.
  // Otherwise it is the saved timer attached to the exercise, if any.
  const item = tickOffPlan(stored, attachedTimer(exercise, presets), inGroup);
  const method = item.method;
  const preset = method ? { name: exercise.name, spec: methodSpec(method) } : attachedTimer(exercise, presets);
  const running = !!preset && timer.active && !timer.position?.done && timer.name === preset.name;
  const weeks = weekTargets(item.reps);
  const format = formatOf(item);
  // One round of a complex ("2 cleans → 1 press"), from the note or the reps, shows as tiles;
  // the target then leaves it out rather than say it twice.
  const fromReps = roundParts(item.reps);
  const fromNote = roundParts(item.note);
  const round = fromNote ?? fromReps;
  // A ladder reads as one ("Ladder · 5→1 each side"); a timed format's numbers are in its tag, so
  // only the reps each round are left to say.
  const target = weeks
    ? ''
    : format === 'ladder'
      ? formatLabel(item)
      : isTimed(format)
        ? format !== 'amrap' && item.reps && !fromReps
          ? `${item.reps} each round`
          : ''
        : fromReps && item.sets && !item.repsBySet
          ? `${item.sets} round${item.sets === 1 ? '' : 's'}${item.eachSide ? ' each side' : ''}`
          : targetLine(item);
  // What to do can be changed here: a timed format, or sets. A saved timer that is not a format
  // (a countdown, say) keeps its own label and "Change timer".
  const canChange = !!method || (!preset && !weeks && !!(item.sets || item.repsBySet));
  const cues = cueLines(exercise.cues, !!round);
  const video = videoFor(exercise);

  const startTimer = () => {
    if (!preset) return;
    if (running) nav('/timer');
    else startPreset(timer, preset, prefs.prep);
  };

  return (
    <div className="s-body top ex-plan">
      <div className="ex-head">
        <h1>{exercise.name}</h1>
        {(preset || canChange || item.load) && (
          <div className="ex-tags">
            {canChange ? (
              // Fixed while its timer runs, so the label always says what is running.
              <FormatPill item={item} short={!method} disabled={running} onOpen={() => setFormatOpen(true)} />
            ) : (
              preset && <span className="ex-tag strong">{timerLabel(preset.spec)}</span>
            )}
            {item.load && <span className="ex-tag">{item.load}</span>}
          </div>
        )}
      </div>

      {weeks && (
        <section className="ex-card" aria-labelledby="ex-weeks">
          <h2 id="ex-weeks" className="ex-label">
            {weeks.unit ? `${weeks.unit[0].toUpperCase()}${weeks.unit.slice(1)} by week` : 'By week'}
          </h2>
          <ol className="ex-weeks">
            {weeks.weeks.map((w) => (
              <li key={w.week}>
                <span>W{w.week}</span>
                <b>{w.text}</b>
              </li>
            ))}
          </ol>
        </section>
      )}
      {target && <p className="ex-target">{target}</p>}

      {round && (
        <section className="ex-section" aria-labelledby="ex-round">
          <h2 id="ex-round" className="ex-label">
            Each round
          </h2>
          <ol className="ex-round">
            {round.map((p, i) => (
              <li key={i}>
                <b>{p.reps}</b>
                <span>{p.name}</span>
              </li>
            ))}
          </ol>
        </section>
      )}
      {!fromNote && item.note && <p className="prescription">{item.note}</p>}

      {preset ? (
        <section className="ex-card ex-timer" aria-label="Timer">
          <div className="grow">
            <b>{preset.name}</b>
            <span>{describeSpec(preset.spec)}</span>
            {!(method && running) && (
              <button type="button" className="quiet-link" onClick={method ? () => setFormatOpen(true) : onChangeTimer}>
                Change timer
              </button>
            )}
          </div>
          <button
            type="button"
            className="ex-start"
            aria-label={running ? `Show ${preset.name}` : `Start ${preset.name}`}
            onClick={startTimer}
          >
            {running ? Icon.timer : Icon.play}
          </button>
        </section>
      ) : (
        <ExerciseTimerRow exercise={exercise} presets={presets} onChange={onChangeTimer} />
      )}

      {cues.length > 0 && (
        <details className="ex-card ex-form" open>
          <summary>
            Form
            <span className="chev">{Icon.chevDown}</span>
          </summary>
          <ul>
            {cues.map((c, i) => (
              <li key={i}>{c}</li>
            ))}
          </ul>
        </details>
      )}

      <a className="ex-row" href={video ?? videoSearchUrl(exercise.name)} target="_blank" rel="noopener noreferrer">
        {Icon.video}
        <span className="grow">{video ? 'Watch video' : 'Find a video'}</span>
        <span className="chev">{Icon.chevRight}</span>
      </a>

      {formatOpen && (
        <FormatSheet
          {...change}
          item={item}
          measure={exercise.measure}
          sidesFixed={false}
          timedOffered={!inGroup}
          // Nothing is typed in a tick-off session, so there is nothing to clear.
          onSwitch={async () => true}
          onClose={() => setFormatOpen(false)}
        />
      )}
    </div>
  );
}
