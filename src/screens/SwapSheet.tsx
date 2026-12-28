import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import type { Exercise, Space } from '../db/schema';
import { getMyKit, ownExercise } from '../actions';
import { ExercisePicture } from '../icons';
import { pictureOf } from '../lib/activities';
import { kitList, kitOf, needsOf } from '../lib/equipment';
import { EFFORT_LABEL, kitForSwap, swapsFor } from '../lib/swap';
import { Icon, Sheet, useBusy } from '../ui';
import { ExercisePicker } from './RoutineEdit';

/**
 * What to do instead of an exercise: three that suit (`src/lib/swap.ts`), or any other from the
 * list. With nothing much like it, the list opens at once.
 */
export function SwapSheet({
  ids,
  spaceId,
  exercise,
  exercises,
  space,
  original,
  onOriginal,
  onPick,
  onClose,
}: {
  /** The exercises already in the session, which are not offered again. */
  ids: string[];
  spaceId?: string;
  /** The exercise to replace. */
  exercise: Exercise;
  /** All your own exercises. */
  exercises: Exercise[];
  space?: Space;
  /** Already swapped: the name of what was there first, and going back to it. */
  original?: string;
  onOriginal?: () => void;
  onPick: (e: Exercise) => void;
  onClose: () => void;
}) {
  const [all, setAll] = useState(false);
  const { busy, run } = useBusy();
  // null is "not said yet"; undefined is still loading.
  const mine = useLiveQuery(async () => (await getMyKit()) ?? null, []);
  const choices = useMemo(() => {
    if (mine === undefined) return undefined;
    const kit = kitForSwap(kitOf(space), mine ?? undefined, exercises.filter((e) => ids.includes(e.id)));
    return swapsFor(exercise, exercises, kit, ids);
  }, [mine, ids.join(), space, exercises, exercise]);

  if (!choices) return null;
  if (all || !choices.length) {
    return <ExercisePicker spaceId={spaceId} title="Swap exercise" onClose={() => (choices.length ? setAll(false) : onClose())} onPick={onPick} />;
  }
  const pick = run(async (e: Exercise) => onPick(await ownExercise(e)));
  return (
    <Sheet title={`Swap ${exercise.name}`} onClose={onClose}>
      <div className="card flush">
        {choices.map(({ exercise: e, effort }) => (
          <button key={e.id} type="button" className="row" disabled={busy} onClick={() => void pick(e)}>
            <span className="block-pic">{ExercisePicture[pictureOf(e)]}</span>
            <div className="grow">
              <div className="title">{e.name}</div>
              <div className="sub">{needsOf(e).length ? kitList(needsOf(e)) : 'No equipment'}</div>
            </div>
            {effort && <span className="badge">{EFFORT_LABEL[effort]}</span>}
          </button>
        ))}
      </div>
      {original && (
        <button type="button" className="btn block" onClick={onOriginal}>
          Back to {original.toLowerCase()}
        </button>
      )}
      <button type="button" className="btn block" onClick={() => setAll(true)}>
        All exercises
        {Icon.chevRight}
      </button>
    </Sheet>
  );
}
