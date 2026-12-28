import { useState } from 'react';
import { db, type Programme } from '../db/schema';
import { sessionsOf } from '../lib/programmeRun';
import { isoDate } from '../lib/dates';
import { download } from '../lib/download';
import { logTables, type LogScope } from '../lib/spreadsheet';
import { weeksAgo } from '../lib/stats';
import { writeXlsx, XLSX_TYPE } from '../lib/xlsx';
import { Chips, Sheet, useBusy, useFeedback } from '../ui';

const RANGES = [4, 12, 52, 0] as const;
const LABEL: Record<(typeof RANGES)[number], string> = { 4: '4 weeks', 12: '12 weeks', 52: 'Year', 0: 'All' };

/** Whether this phone can pass such a file straight to another app. Many can only save it. */
const canShare = (): boolean => {
  try {
    return !!navigator.canShare?.({ files: [new File(['x'], 'x.xlsx', { type: XLSX_TYPE })] });
  } catch {
    return false;
  }
};

/** The log as a spreadsheet, to keep or send to someone. With a programme, just that programme's sessions. */
export function SpreadsheetSheet({ programme, onClose }: { programme?: Programme; onClose: () => void }) {
  const { toast } = useFeedback();
  const [range, setRange] = useState<(typeof RANGES)[number]>(programme ? 0 : 12);
  const { busy, run } = useBusy();

  const make = run(async (how: 'save' | 'share') => {
    const today = isoDate();
    const [exercises, programmes, workouts, sets, tracks] = await Promise.all([
      db.exercises.toArray(),
      db.programmes.toArray(),
      db.workouts.toArray(),
      db.sets.toArray(),
      db.tracks.toArray(),
    ]);
    const scope: LogScope = programme ? { programmeId: programme.id } : { since: range ? weeksAgo(today, range) : undefined };
    const tables = logTables({ exercises, programmes, workouts: programme ? sessionsOf(programme, workouts, await db.routines.toArray()) : workouts, sets, tracks }, scope, today);
    if (!tables[0].rows.length) return toast('No finished sessions to put in it yet.');
    // Only letters, numbers and dashes, so every system takes the name.
    const about = programme ? programme.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'programme' : 'workouts';
    const name = `hoick-${about}-${today}.xlsx`;
    const bytes = writeXlsx(tables);
    if (how === 'share') {
      try {
        await navigator.share({ files: [new File([bytes], name, { type: XLSX_TYPE })] });
      } catch (err) {
        // Closing the phone's share sheet lands here too, and needs no message.
        if (!(err instanceof DOMException && err.name === 'AbortError')) toast('Could not share it. Save it instead.');
        return;
      }
    } else {
      download(name, bytes, XLSX_TYPE);
      toast('Spreadsheet saved to your downloads.');
    }
    onClose();
  });

  return (
    <Sheet title="Spreadsheet" onClose={onClose}>
      <p className="sub">What you did, week by week and set by set. Your session notes are in it; your body weight is not.</p>
      {!programme && <Chips options={RANGES} value={range} onChange={(v) => v != null && setRange(v)} label={(r) => LABEL[r]} />}
      {canShare() && (
        <button className="btn primary block" disabled={busy} onClick={() => void make('share')}>
          Share
        </button>
      )}
      <button className={`btn block${canShare() ? '' : ' primary'}`} disabled={busy} onClick={() => void make('save')}>
        Save to downloads
      </button>
    </Sheet>
  );
}
