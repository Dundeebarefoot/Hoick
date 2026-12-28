import { Link } from 'react-router-dom';
import { InstallRow, installIcon } from '../install';
import { Icon, Page } from '../ui';

/**
 * The phone's third tab. The phone is for doing, so its tab bar holds only
 * Today and Timer; the places for setting up and looking back are one tap
 * further in, here (docs/plans/design-review.md, step 2). On a wide window
 * the tab rail still lists them all, so this page is rarely seen there.
 */
const PLACES = [
  { to: '/plan', label: 'Plan', icon: Icon.plan },
  { to: '/places', label: 'Places', icon: Icon.place },
  { to: '/review', label: 'Review', icon: Icon.chart },
  { to: '/library', label: 'Library', icon: Icon.library },
  { to: '/pass', label: 'Gym pass', icon: Icon.pass },
  { to: '/track/new', label: 'Track a run, walk or ride', icon: Icon.route },
  { to: '/profile', label: 'Profile', icon: Icon.person },
  { to: '/settings', label: 'Settings', icon: Icon.settings },
  { to: '/bar', label: 'Bottom bar', icon: Icon.plus },
];

export default function More() {
  return (
    <Page title="More">
      <nav className="list more-list" aria-label="More">
        {PLACES.map((p) => (
          <Link key={p.to} to={p.to}>
            {p.icon}
            <span className="grow">{p.label}</span>
            <span className="chev">{Icon.chevRight}</span>
          </Link>
        ))}
        <InstallRow>
          {(tap) => (
            <button type="button" onClick={tap}>
              {installIcon}
              <span className="grow">Add to home screen</span>
              <span className="chev">{Icon.chevRight}</span>
            </button>
          )}
        </InstallRow>
      </nav>
    </Page>
  );
}
