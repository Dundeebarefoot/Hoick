/**
 * The EMOM, Intervals or AMRAP run under way, kept beside the shared timer, and the ticker that
 * saves its rounds (`docs/plans/exercise-methods.md`, steps 3 and 4; the sums are in
 * `src/lib/methodRun.ts`). An AMRAP saves nothing by itself: when it ends, the run keeps the
 * reps tapped (the timer's round counter) as its `total` until the screen logs it.
 *
 * The record lives in memory and in localStorage, so it outlives a reload, as the timer does. The
 * ticker is mounted once for the whole app: it saves rounds from the timer's clock whatever screen
 * is open, and catches up on rounds that ended while the phone slept.
 */
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { uid, type ExerciseMethod } from '../db/schema';
import { roundsDue, saveAndCount, type MethodRun } from '../lib/methodRun';
import { runPhases } from '../lib/method';
import type { SetValues } from '../lib/logging';
import { useTimer } from '../timerContext';
import { useFeedback } from '../ui';

const STORE_KEY = 'method-run';

function recall(): MethodRun | undefined {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    return raw ? (JSON.parse(raw) as MethodRun) : undefined;
  } catch {
    return undefined;
  }
}

let current: MethodRun | undefined = recall();
const listeners = new Set<() => void>();

function setRun(run: MethodRun | undefined): void {
  const before = current;
  current = run;
  try {
    if (run) localStorage.setItem(STORE_KEY, JSON.stringify(run));
    // A run since started in another tab is not this tab's to clear.
    else if (recall()?.id === before?.id) localStorage.removeItem(STORE_KEY);
  } catch {
    /* private mode: the run simply does not survive a reload */
  }
  listeners.forEach((l) => l());
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/** The run under way, if any (whether or not its timer is still going). */
export function useMethodRun(): MethodRun | undefined {
  return useSyncExternalStore(subscribe, () => current);
}

/**
 * The session a run belongs to, so it is not tidied away at midnight before its first round is
 * saved. Read afresh each time: the run may have been started in another tab.
 */
export const runningWorkoutId = (): string | undefined => (recall() ?? current)?.workoutId;

type Timer = ReturnType<typeof useTimer>;

/** Seconds the run has gone on, get-ready included: what `roundsDue` reads against the phases. */
const dueNow = (run: MethodRun, timer: Timer) => roundsDue(run, timer.phases, timer.position?.done ? Infinity : timer.elapsed);

/** Save rounds, then mark them as saved. Rejects, with nothing marked, if they did not save. */
async function tick(run: MethodRun, rounds: number[]): Promise<void> {
  const next = await saveAndCount(run, rounds);
  if (next !== run && current?.id === run.id) setRun(next);
}

/**
 * Start an EMOM, Intervals or AMRAP run for an exercise: the rounds still to do (after `done` saved
 * ones) on the shared timer, under the exercise's name, after the usual get-ready countdown.
 */
export function startMethodRun(
  timer: Timer,
  opts: { workoutId: string; itemId: string; exerciseId: string; name: string; method: ExerciseMethod; done: number; values: SetValues; pin: boolean; prep: number },
): void {
  const phases = runPhases(opts.method, opts.done, opts.prep);
  if (!phases.length) return;
  const run: MethodRun = {
    id: uid(),
    workoutId: opts.workoutId,
    itemId: opts.itemId,
    exerciseId: opts.exerciseId,
    method: opts.method,
    firstRound: opts.done + 1,
    values: opts.values,
    ticked: 0,
    pin: opts.pin || undefined,
    startedAt: Date.now(),
  };
  setRun(run);
  timer.start(phases, opts.name, undefined, run.id);
}

/** An AMRAP has ended: keep the reps tapped as its total, for the screen to log, and free the timer. */
function endAmrap(run: MethodRun, timer: Timer): void {
  setRun({ ...run, total: timer.laps.length });
  timer.stop();
}

/** The ended AMRAP has been logged or discarded: the run is over. */
export function clearMethodRun(): void {
  setRun(undefined);
}

/** An exercise is being swapped or taken out: stop its run, if it has one, and save nothing more. */
export function dropMethodRun(timer: Timer, workoutId: string, itemId: string): void {
  const run = current;
  if (!run || run.workoutId !== workoutId || run.itemId !== itemId) return;
  setRun(undefined);
  if (timer.owner === run.id) timer.stop();
}

/**
 * End early: the rounds finished so far are kept, the rest stay unlogged. An AMRAP keeps its
 * count, to be logged from the screen. Rejects if the rounds did not save: the run is then still
 * there, paused, to end again.
 */
export async function endMethodRun(timer: Timer): Promise<void> {
  const run = current;
  if (run && timer.owner === run.id && run.method.kind === 'amrap') {
    endAmrap(run, timer);
    return;
  }
  if (run && timer.owner === run.id) {
    const rounds = dueNow(run, timer);
    timer.pause();
    await tick(run, rounds);
    if (current?.id === run.id) {
      setRun(undefined);
      timer.stop();
    }
    return;
  }
  setRun(undefined);
}

/** How long to wait before trying again to save a round that did not save. */
const RETRY_MS = 2000;

/**
 * Saves the run's rounds as they end, wherever the app is. Renders nothing. Mounted once, inside
 * the timer, so it looks again every time the clock moves (and at once after a reload or wake).
 */
export function MethodTicker() {
  const timer = useTimer();
  const { toast } = useFeedback();
  const busy = useRef(false);
  /** The run whose failed save has been mentioned, so it is said once. */
  const warned = useRef<string>();
  const [, tryAgain] = useState(0);
  useEffect(() => {
    const run = current;
    // An ended AMRAP waits for its total to be logged: nothing to do here.
    if (!run || busy.current || run.total != null) return;
    // The timer was stopped (or another took its place): the run is over, its saved rounds stay.
    // A moment's grace after Start, while the timer and the record settle together.
    if (timer.owner !== run.id) {
      if (Date.now() - run.startedAt > 2000) setRun(undefined);
      return;
    }
    const finished = !!timer.position?.done;
    if (run.method.kind === 'amrap') {
      if (finished) endAmrap(run, timer);
      return;
    }
    busy.current = true;
    void tick(run, dueNow(run, timer)).then(
      () => {
        busy.current = false;
        // Every round saved: the run ends itself, and the screen shows the rounds logged.
        if (finished && current?.id === run.id) {
          setRun(undefined);
          timer.stop();
        }
      },
      () => {
        // The phone refused the write. The rounds are still due, so look again shortly, even if
        // the clock has finished and would not bring us back here.
        if (warned.current !== run.id) toast('A round did not save. Trying again.');
        warned.current = run.id;
        window.setTimeout(() => {
          busy.current = false;
          tryAgain((n) => n + 1);
        }, RETRY_MS);
      },
    );
  });
  return null;
}
