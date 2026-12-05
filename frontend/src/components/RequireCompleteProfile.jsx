import { useEffect, useState } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/useAuth.js';
import { getProfileStatus } from '../services/authService.js';

// Lets the user into the site only if their profile is complete (it has a birth date).
// Users who sign up with Google have no username of their choice and no birth date yet:
// they are sent to /complete-profile first. It is used inside ProtectedRoute (the user is logged in).
export default function RequireCompleteProfile() {
  const { authFetch } = useAuth();
  const location = useLocation();
  // 'checking' | 'complete' | 'incomplete' | 'error'
  const [status, setStatus] = useState('checking');
  // Increased by "Try again" to ask the backend again
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    getProfileStatus(authFetch).then(
      ({ complete }) => {
        if (active) setStatus(complete ? 'complete' : 'incomplete');
      },
      () => {
        if (active) setStatus('error');
      }
    );
    // The page was left before the answer: the answer is ignored
    return () => {
      active = false;
    };
  }, [authFetch, attempt]);

  if (status === 'checking') {
    return (
      <main className="auth-page">
        <p role="status">Loading...</p>
      </main>
    );
  }

  if (status === 'error') {
    return (
      <main className="auth-page">
        <section className="auth-card">
          <p className="form-error" role="alert">Could not check your profile. Please try again.</p>
          <button
            type="button"
            onClick={() => {
              setStatus('checking');
              setAttempt((value) => value + 1);
            }}
          >
            Try again
          </button>
        </section>
      </main>
    );
  }

  // Incomplete profile: first the user completes it, then goes back to the page they wanted
  if (status === 'incomplete') {
    return <Navigate to="/complete-profile" replace state={{ from: location }} />;
  }

  return <Outlet />;
}
