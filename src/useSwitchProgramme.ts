import { useCallback } from 'react';
import { db, type Programme } from './db/schema';
import { activateProgramme, pauseProgramme } from './lib/programmeRun';
import { useFeedback } from './ui';

/**
 * Put a programme on the schedule, or take it off. With another already in use it asks whether to switch or
 * to use both. Nothing logged, and no routine or day, is changed either way.
 */
export function useSwitchProgramme(): (p: Programme) => Promise<void> {
  const { confirm } = useFeedback();
  return useCallback(
    async (p) => {
      if (p.active) return pauseProgramme(p.id);
      const others = (await db.programmes.toArray()).filter((o) => o.active && o.id !== p.id);
      const choice = others.length
        ? await confirm({
            title: `Switch to ${p.name}?`,
            body: `${others.map((o) => o.name).join(' and ')} will be paused, with its place and results kept.`,
            action: 'Switch',
            second: 'Use both',
          })
        : 'first';
      if (choice) await activateProgramme(p.id, choice === 'first');
    },
    [confirm],
  );
}
