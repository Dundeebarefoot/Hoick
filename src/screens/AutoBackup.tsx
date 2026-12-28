/** The automatic backup on screen: a first step and a reminder on Today, and its part of Settings. */
import { useLiveQuery, useObservable } from 'dexie-react-hooks';
import { db, TABLES } from '../db/schema';
import { describePlan, currentFor, importBackup, restorePlan, type Backup } from '../db/backup';
import { allowFolderAgain, autoState, canUseFolder, getCopy, pickFolder, runAutoBackup, setAutoOn, startFolder } from '../db/autoBackup';
import type { CopyKind } from '../lib/autoBackup';
import { daysBetween, isoDate, relativeDay } from '../lib/dates';
import { Icon, InfoTip, useBusy, useFeedback } from '../ui';

const KIND_NAME: Record<CopyKind, string> = { latest: 'Latest', monthly: 'Monthly' };
/** A saved file older than this, where the app cannot save files by itself, is worth a reminder. */
const REMIND_AFTER = 31;

/** Restore a backup in place of what is here, after asking. True when it was done. */
function useRestore() {
  const { toast, confirm } = useFeedback();
  return async (backup: Backup, title: string) => {
    const plan = restorePlan(backup, 'replace', await currentFor(db));
    const here = Object.fromEntries(await Promise.all(TABLES.map(async (t) => [t, await db.table(t).count()])));
    if (!(await confirm({ title, body: describePlan(plan, here), action: 'Restore', danger: true }))) return false;
    await importBackup(db, backup, 'replace');
    toast('Restored. You can undo it in Settings.');
    return true;
  };
}

/** Choose the folder; then, in an empty app, offer the backup found in it. */
function useChooseFolder() {
  const { toast } = useFeedback();
  const restore = useRestore();
  const { run } = useBusy();
  return run(async () => {
    try {
      const folder = await pickFolder();
      if (!folder) return;
      const { found } = await startFolder(db, folder);
      const restored = !!found && !!(await restore(found, 'Restore the backup in this folder?'));
      await runAutoBackup(db);
      if (!restored) toast((await autoState()).folder?.stopped ? 'Could not save there. Try another folder.' : 'Backups will save themselves here.');
    } catch {
      toast('Could not use that folder. Try another.');
    }
  });
}

/** One of the first steps on a fresh install. Not shown where the browser cannot save to a folder. */
export function BackupStep() {
  const state = useLiveQuery(autoState, []);
  const choose = useChooseFolder();
  if (!canUseFolder() || !state) return null;
  return (
    <button type="button" className="row" onClick={() => void choose()}>
      {Icon.backup}
      <div className="grow">
        <div className="title">Choose a backup folder</div>
        <div className="sub">Your log then backs itself up</div>
      </div>
      {state.folder ? Icon.check : Icon.chevRight}
    </button>
  );
}

/** One quiet row on Today while a log with sessions in it has no copy outside the app. */
export const BackupNudge = () => (db.cloud ? <NudgeWithSync /> : <Nudge signedIn={false} />);

/** Apart, because there is no account to watch in a copy of the app built without sync. */
function NudgeWithSync() {
  return <Nudge signedIn={!!useObservable(db.cloud.currentUser)?.isLoggedIn} />;
}

function Nudge({ signedIn }: { signedIn: boolean }) {
  const { toast } = useFeedback();
  const choose = useChooseFolder();
  const data = useLiveQuery(async () => {
    const [state, done, last] = await Promise.all([autoState(), db.workouts.where('status').equals('done').count(), db.settings.get('#lastBackup')]);
    return { state, done, last: last?.value as string | undefined };
  }, []);
  if (!data?.done || !data.state.on) return null;
  const { folder } = data.state;
  const stopped = !!folder?.stopped;
  const recent = !!data.last && daysBetween(data.last, isoDate()) <= REMIND_AFTER;
  if (folder ? !stopped : recent || signedIn) return null;

  const row = (title: string, sub: string) => (
    <>
      {Icon.backup}
      <div className="grow">
        <div className="title">{title}</div>
        <div className="sub">{sub}</div>
      </div>
      {Icon.chevRight}
    </>
  );
  const again = async () => {
    if (await allowFolderAgain(db)) toast('Backups are working again.');
    else {
      toast('Could not open that folder. Choose it again.');
      location.hash = '#/settings';
    }
  };
  return (
    <div className="card flush">
      {stopped ? (
        <button type="button" className="row" onClick={() => void again()}>
          {row('Backups have stopped', 'Tap to allow the folder again')}
        </button>
      ) : canUseFolder() ? (
        <button type="button" className="row" onClick={() => void choose()}>
          {row('Choose a backup folder', 'Your log is only in this app')}
        </button>
      ) : (
        <a href="#/settings" className="row">
          {row('Save a backup file', 'Your log is only in this app')}
        </a>
      )}
    </div>
  );
}

/** Settings: on or off, the folder, and the two copies to go back to. */
export function AutoBackupCard() {
  const state = useLiveQuery(autoState, []);
  const { toast } = useFeedback();
  const choose = useChooseFolder();
  const restore = useRestore();
  if (!state) return null;
  const { on, folder, copies } = state;
  const today = isoDate();

  const goBack = async (kind: CopyKind) => {
    const backup = await getCopy(kind);
    if (backup) await restore(backup, `Restore the ${KIND_NAME[kind].toLowerCase()} backup?`);
  };
  const switchOn = async (to: boolean) => {
    await setAutoOn(to);
    if (to) await runAutoBackup(db);
  };
  const again = async () => {
    toast((await allowFolderAgain(db)) ? 'Backups are working again.' : 'Could not open that folder. Choose it again.');
  };

  return (
    <div className="card stack auto-backup">
      <div className="spread">
        <label>
          <input type="checkbox" checked={on} onChange={(e) => void switchOn(e.target.checked)} />
          Back up automatically
        </label>
        <InfoTip
          label="About automatic backups"
          text="Latest is saved after each session and each day you open Hoick. Monthly is saved on the 1st, or when you next open it. Each replaces the one before."
        />
      </div>
      {on && canUseFolder() && (
        <div className="spread">
          <div>
            <div>{folder ? `Folder: ${folder.name}` : 'No folder chosen'}</div>
            <div className="sub">{folder ? (folder.stopped ? 'Stopped' : folder.saved ? `Saved ${relativeDay(folder.saved, today).toLowerCase()}` : 'Not saved yet') : 'Copies are only in this app'}</div>
          </div>
          <div>
            {folder?.stopped && (
              <button className="btn small" onClick={() => void again()}>
                Allow again
              </button>
            )}{' '}
            <button className="btn small" onClick={() => void choose()}>
              {folder ? 'Change' : 'Choose'}
            </button>
          </div>
        </div>
      )}
      {copies.map((c) => (
        <div className="spread" key={c.id}>
          <div>
            <div>{KIND_NAME[c.id]}</div>
            <div className="sub">{relativeDay(isoDate(new Date(c.savedAt)), today)}</div>
          </div>
          <button className="btn small" onClick={() => void goBack(c.id)}>
            Restore
          </button>
        </div>
      ))}
    </div>
  );
}
