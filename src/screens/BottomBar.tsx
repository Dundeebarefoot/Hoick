import { useLiveQuery } from 'dexie-react-hooks';
import { getSetting, setSetting } from '../actions';
import { BAR_ITEMS, BAR_KEY, BAR_MAX, readBar, type BarKey } from '../lib/bar';
import { Icon, Page } from '../ui';

export const BAR_ICON: Record<BarKey, JSX.Element> = {
  pass: Icon.pass,
  library: Icon.library,
  plan: Icon.plan,
  scan: Icon.scan,
  review: Icon.chart,
  track: Icon.route,
};

/** The buttons added to the bottom bar. */
export const useBar = (): BarKey[] => useLiveQuery(async () => readBar(await getSetting(BAR_KEY)), []) ?? [];

/** Choose them (`/bar`). The bar below changes as you tap. */
export default function BottomBar() {
  const chosen = useBar();
  const full = chosen.length >= BAR_MAX;
  return (
    <Page title="Bottom bar" back>
      <p className="muted">Add up to two buttons.</p>
      <div className="card flush">
        {BAR_ITEMS.map(({ key, label }) => {
          const on = chosen.includes(key);
          return (
            <button key={key} type="button" className="row choice-row" aria-pressed={on} disabled={full && !on} onClick={() => void setSetting(BAR_KEY, on ? chosen.filter((k) => k !== key) : [...chosen, key])}>
              {BAR_ICON[key]}
              <span className="grow title">{label}</span>
              <span className={`choice-tick${on ? ' on' : ''}`}>{on && Icon.check}</span>
            </button>
          );
        })}
      </div>
    </Page>
  );
}
