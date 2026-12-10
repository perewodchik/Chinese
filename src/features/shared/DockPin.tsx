import { useLocation } from 'react-router';
import { dockablePath, setWordDockPinned, useDockRoom, useWordDockPinned } from '../../navigation/wordDock';
import { Icon } from '../../ui/Icon';

/**
 * The pin: the word panel beside the page, or the drawer over it. Shown only
 * where there is room for the panel, on the pages it stands beside; the choice is this device's.
 */
export function DockPin() {
  const room = useDockRoom();
  const pinned = useWordDockPinned();
  const { pathname } = useLocation();
  if (!room || !dockablePath(pathname)) return null;
  return (
    <button
      className="icon-btn dock-pin"
      aria-pressed={pinned}
      aria-label={pinned ? 'Pinned beside the page: tap to open words over it instead' : 'Pin beside the page'}
      title={pinned ? 'Pinned beside the page' : 'Pin beside the page'}
      onClick={() => setWordDockPinned(!pinned)}
    >
      <Icon name="pin" size={18} />
    </button>
  );
}
