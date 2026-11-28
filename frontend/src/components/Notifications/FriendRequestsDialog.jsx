import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { formatDate } from '../../utils/formatDate.js';
import Avatar from '../Avatar.jsx';
import { CloseIcon } from '../NearbyPanel/icons.jsx';
import { senderName } from './useIncomingRequests.js';
import styles from './FriendRequestsDialog.module.css';

// One received request: who sent it, when, and the two buttons to answer.
function RequestRow({ request, busy, onAccept, onDecline }) {
  const name = senderName(request);
  const username = request.requester?.username;
  const date = formatDate(request.created_at);

  return (
    <li className={styles.row}>
      <Avatar name={name} size="sm" />
      <span className={styles.identity}>
        <span>
          {/* The name opens the public profile page of the sender */}
          {username ? (
            <Link to={`/users/${encodeURIComponent(username)}`} className={styles.profileLink}>
              <strong>{name}</strong>
            </Link>
          ) : (
            <strong>{name}</strong>
          )}{' '}
          wants to be your friend
        </span>
        {(username || date) && (
          <span>{[username && `@${username}`, date].filter(Boolean).join(' · ')}</span>
        )}
      </span>
      <span className={styles.actions}>
        <button
          type="button"
          className={styles.primary}
          disabled={busy}
          aria-label={`Accept the request from ${name}`}
          onClick={() => onAccept(request)}
        >
          Accept
        </button>
        <button
          type="button"
          className={styles.secondary}
          disabled={busy}
          aria-label={`Decline the request from ${name}`}
          onClick={() => onDecline(request)}
        >
          Decline
        </button>
      </span>
    </li>
  );
}

// Window with the notifications: the friend requests received, to accept or decline.
// It only shows the data: loading and answering are done by useIncomingRequests.
export default function FriendRequestsDialog({
  requests,
  failed,
  busyId,
  notice,
  onAccept,
  onDecline,
  onRetry,
  onClose,
}) {
  const dialogRef = useRef(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog.showModal();
    return () => {
      if (dialog.open) dialog.close();
    };
  }, []);

  function closeDialog(event) {
    event.preventDefault();
    dialogRef.current.close();
    onClose();
  }

  const loading = requests === null && !failed;

  return (
    <dialog
      ref={dialogRef}
      className={styles.dialog}
      aria-labelledby="notifications-title"
      onCancel={closeDialog}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && !event.nativeEvent.isComposing) closeDialog(event);
      }}
    >
      <header className={styles.header}>
        <div>
          <h2 id="notifications-title">Notifications</h2>
          <p className={styles.subtitle}>Friend requests waiting for your answer</p>
        </div>
        <button type="button" className={styles.close} onClick={closeDialog} aria-label="Close notifications">
          <CloseIcon />
        </button>
      </header>

      <div className={styles.body}>
        {/* Result of the last Accept / Decline */}
        {notice && (
          <p className={notice.isError ? styles.error : styles.notice} role={notice.isError ? 'alert' : 'status'}>
            {notice.text}
          </p>
        )}

        {loading && <p className={styles.status} role="status">Loading your notifications…</p>}
        {failed && requests === null && (
          <div className={styles.status}>
            <p role="alert">Could not load your notifications.</p>
            <button type="button" onClick={onRetry}>Try again</button>
          </div>
        )}
        {requests?.length === 0 && <p className={styles.status} role="status">No new friend requests.</p>}
        {requests?.length > 0 && (
          <ul className={styles.list} aria-label="Friend requests">
            {requests.map((request) => (
              <RequestRow
                key={request.id}
                request={request}
                busy={busyId === request.id}
                onAccept={onAccept}
                onDecline={onDecline}
              />
            ))}
          </ul>
        )}
      </div>
    </dialog>
  );
}
