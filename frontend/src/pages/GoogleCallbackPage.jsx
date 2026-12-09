import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/useAuth.js';
import { GOOGLE_REMEMBER_ME_KEY } from '../config/auth.config.js';
import './AuthPages.css';

// Supabase brings the user back here after the Google login, with the data after the # of the URL:
// #access_token=...&refresh_token=... if the login worked, #error=... if it did not.
function readGoogleLink(hash) {
  const params = new URLSearchParams(hash.replace(/^#/, ''));
  return {
    accessToken: params.get('access_token'),
    refreshToken: params.get('refresh_token'),
  };
}

// Page opened by Supabase at the end of the Google login: sends the tokens to the backend
// and, if they are valid, takes the user to the home page.
export default function GoogleCallbackPage() {
  const { loginWithGoogle } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  // Read only once, when the page opens (as in ResetPasswordPage).
  const [link] = useState(() => readGoogleLink(location.hash));
  // "Remember me" choice saved by the login page before leaving the site
  const [rememberMe] = useState(() => sessionStorage.getItem(GOOGLE_REMEMBER_ME_KEY) === 'true');
  const [error, setError] = useState('');

  useEffect(() => {
    // Once read, the "Remember me" choice is no longer needed.
    sessionStorage.removeItem(GOOGLE_REMEMBER_ME_KEY);
    if (!link.accessToken || !link.refreshToken) return;

    loginWithGoogle({ ...link, rememberMe })
      .then(() => navigate('/', { replace: true }))
      .catch((err) => setError(err.message));
  }, [link, rememberMe, loginWithGoogle, navigate]);

  // No tokens (login cancelled or page opened by hand) or the backend refused them
  if (!link.accessToken || !link.refreshToken || error) {
    return (
      <main className="auth-page">
        <section className="auth-card">
          <h1>Google login failed</h1>
          <p>{error || 'The Google login was cancelled or did not work.'}</p>
          <Link className="button-link" to="/login">Back to log in</Link>
        </section>
      </main>
    );
  }

  return (
    <main className="auth-page">
      <section className="auth-card">
        <h1>Logging in with Google...</h1>
      </section>
    </main>
  );
}
