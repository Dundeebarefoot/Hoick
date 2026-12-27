import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/schema';
import { getMyKit, getSetting, setSetting } from '../actions';
import { MY_KIT_KEY, type EquipmentKey } from '../lib/equipment';
import { BODY_WEIGHT_KEY } from '../lib/stats';
import { Field, NumInput, Page } from '../ui';
import { KitField } from './KitField';

/** What the app knows about you: the kit you have, which the exercise lists go by, and your body weight. */
export default function Profile() {
  const saved = useLiveQuery(async () => {
    const [kit, weight] = await Promise.all([getMyKit(), getSetting(BODY_WEIGHT_KEY)]);
    return { kit, weight: typeof weight === 'number' ? weight : undefined };
  }, []);
  // What was just ticked, ahead of the save, so quick taps build on each other.
  const [ticked, setTicked] = useState<{ kit: EquipmentKey[] | undefined }>();
  if (!saved) return null;

  const setKit = (kit: EquipmentKey[] | undefined) => {
    setTicked({ kit });
    void (kit ? setSetting(MY_KIT_KEY, kit) : db.settings.delete(MY_KIT_KEY));
  };

  return (
    <Page title="Profile" back>
      <div className="card stack">
        <KitField
          label="Kit you have"
          value={ticked ? ticked.kit : saved.kit}
          onChange={setKit}
          unset="Tick what you have, and you only see exercises you can do."
          some="You only see exercises you can do with this, and bodyweight ones. A space with its own kit goes by that."
        />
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
