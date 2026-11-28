import { useCallback, useEffect, useRef, useState } from 'react';
import { FRIEND_REQUESTS_POLL_MS } from '../../config/notifications.config.js';
import { useAuth } from '../../context/useAuth.js';
import {
  acceptFriendRequest,
  declineFriendRequest,
  getFriendRequests,
} from '../../services/friendService.js';

// Name to show for the user who sent a request: display name, otherwise username.
export function senderName(request) {
  return request.requester?.display_name?.trim() || request.requester?.username || 'Someone';
}

// Keeps the friend requests RECEIVED by the logged-in user up to date.
// It asks the backend when the page opens, then every FRIEND_REQUESTS_POLL_MS while the tab
// is visible, and again as soon as the user comes back to the tab:
// new requests appear on their own, without reloading the page.
export function useIncomingRequests() {
  const { authFetch } = useAuth();
  // The pending requests received (null until the first answer arrives)
  const [requests, setRequests] = useState(null);
  // true if the last attempt to load them did not work
  const [failed, setFailed] = useState(false);
  // Id of the request being accepted or declined: its buttons are disabled meanwhile
  const [busyId, setBusyId] = useState(null);
  // Result of the last answer: { text, isError }, or null
  const [notice, setNotice] = useState(null);
  // Number of the latest load: an older answer that arrives late is ignored
  const lastLoad = useRef(0);

  // The state is updated only in the callbacks of .then, when the answer arrives
  const load = useCallback(() => {
    const current = ++lastLoad.current;
    return getFriendRequests(authFetch).then(
      ({ incoming }) => {
        if (current !== lastLoad.current) return;
        setRequests(incoming ?? []);
        setFailed(false);
      },
      () => {
        if (current === lastLoad.current) setFailed(true);
      }
    );
  }, [authFetch]);

  useEffect(() => {
    load();

    // Checks again at regular intervals, but not while the tab is in the background
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') load();
    }, FRIEND_REQUESTS_POLL_MS);

    // Back to the tab: checks right away instead of waiting for the next interval
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') load();
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [load]);

  // Accepts (accept = true) or declines (accept = false) one request.
  const respond = useCallback(
    async (request, accept) => {
      const name = senderName(request);
      setBusyId(request.id);
      setNotice(null);
      try {
        if (accept) await acceptFriendRequest(authFetch, request.id);
        else await declineFriendRequest(authFetch, request.id);

        // A load started before this answer would still contain the request: it is ignored
        lastLoad.current += 1;
        setRequests((list) => (list ?? []).filter((item) => item.id !== request.id));
        setNotice({
          text: accept ? `You and ${name} are now friends.` : `Request from ${name} declined.`,
          isError: false,
        });
      } catch (error) {
        setNotice({ text: error.message || 'Could not answer the request.', isError: true });
        // e.g. the sender cancelled it in the meantime: the list is loaded again
        load();
      } finally {
        setBusyId(null);
      }
    },
    [authFetch, load]
  );

  const accept = useCallback((request) => respond(request, true), [respond]);
  const decline = useCallback((request) => respond(request, false), [respond]);

  return { requests, failed, busyId, notice, accept, decline, reload: load };
}
