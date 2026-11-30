import { createPortal } from 'react-dom';
import { BADGE_MAX } from '../../config/notifications.config.js';
import { ToolbarButton } from '../MapView/MapToolbar.jsx';
import { BellIcon } from '../NearbyPanel/icons.jsx';
import FriendRequestsDialog from './FriendRequestsDialog.jsx';
import { useIncomingRequests } from './useIncomingRequests.js';

// Bell button of the map toolbar, like the notifications of Instagram:
// a red badge counts the friend requests received, and a click opens the list to answer them.
// isOpen / onToggle / onClose come from the page, which keeps only one panel open at a time.
export default function FriendRequestsButton({ isOpen, onToggle, onClose }) {
  const { requests, failed, busyId, notice, accept, decline, reload } = useIncomingRequests();

  const count = requests?.length ?? 0;
  const badge = count > BADGE_MAX ? `${BADGE_MAX}+` : count > 0 ? String(count) : null;
  // The number is in the name too: the badge is not read by screen readers
  const label = count > 0 ? `Notifications: ${count} new` : 'Notifications';

  return (
    <>
      <ToolbarButton
        label={label}
        icon={<BellIcon />}
        isActive={isOpen}
        popup="dialog"
        badge={badge}
        onClick={(event) => {
          event.currentTarget.focus({ preventScroll: true });
          onToggle();
        }}
      />
      {/* The button is inside the map: the window is placed in <body>, like the other dialogs */}
      {isOpen &&
        createPortal(
          <FriendRequestsDialog
            requests={requests}
            failed={failed}
            busyId={busyId}
            notice={notice}
            onAccept={accept}
            onDecline={decline}
            onRetry={reload}
            onClose={onClose}
          />,
          document.body
        )}
    </>
  );
}
