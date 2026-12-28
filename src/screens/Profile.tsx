import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/schema';
import { getSetting, setSetting } from '../actions';
import { BODY_WEIGHT_KEY } from '../lib/stats';
import { Field, Icon, NumInput, Page } from '../ui';

/** What the app knows about you: where you train (`/places`) and your body weight. */
export default function Profile() {
  const saved = useLiveQuery(async () => {
    const weight = await getSetting(BODY_WEIGHT_KEY);
    return { weight: typeof weight === 'number' ? weight : undefined };
  }, []);
  if (!saved) return null;

  return (
    <Page title="Profile" back>
      <div className="card flush">
        <Link to="/places" className="row">
          {Icon.place}
          <div className="grow">
            <div className="title">Places</div>
            <div className="sub">Where you train, and what is there</div>
          </div>
          {Icon.chevRight}
        </Link>
      </div>
      <div className="card stack">
        <Field label="Body weight">
          <NumInput
            ariaLabel="Body weight"
            unit="kg"
            value={saved.weight}
            onCommit={(v) => void (v ? setSetting(BODY_WEIGHT_KEY, v) : db.settings.delete(BODY_WEIGHT_KEY))}
          />
        </Field>
        <p className="sub">Optional. Used for bodyweight workload.</p>
      </div>
    </Page>
  );
}
