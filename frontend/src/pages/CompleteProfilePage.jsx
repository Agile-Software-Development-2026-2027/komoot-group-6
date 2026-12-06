import { useEffect, useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import FormField from '../components/FormField.jsx';
import LogoutButton from '../components/LogoutButton.jsx';
import { MIN_AGE, USERNAME_MAX_LENGTH, USERNAME_MIN_LENGTH } from '../config/auth.config.js';
import { useAuth } from '../context/useAuth.js';
import { completeProfile, getProfileStatus } from '../services/authService.js';
import { birthDateLimits, validateCompleteProfileForm } from '../utils/validateRegisterForm.js';
import './AuthPages.css';

// Page shown the first time a user logs in with Google: they choose the username
// and enter the birth date, with the same rules as the sign-up form.
// Once completed, the birth date cannot be changed (the database refuses it).
export default function CompleteProfilePage() {
  const { user, authFetch, updateUser } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  // The page the user wanted to open (saved by RequireCompleteProfile), otherwise the Home
  const destination = location.state?.from?.pathname ?? '/';

  // 'checking' | 'incomplete' | 'complete': the page is useful only if the profile is incomplete
  const [status, setStatus] = useState('checking');
  // Users who already have a username (older accounts) find it already written
  const [values, setValues] = useState({ username: user?.username ?? '', birthDate: '' });
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    getProfileStatus(authFetch).then(
      ({ complete }) => {
        if (active) setStatus(complete ? 'complete' : 'incomplete');
      },
      // If the check fails the form is shown anyway: the backend will answer when it is sent
      () => {
        if (active) setStatus('incomplete');
      }
    );
    return () => {
      active = false;
    };
  }, [authFetch]);

  function handleChange(event) {
    const { name, value } = event.target;
    setValues((prev) => ({ ...prev, [name]: value }));
    setErrors((prev) => ({ ...prev, [name]: undefined }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setServerError('');

    const formErrors = validateCompleteProfileForm(values);
    if (Object.keys(formErrors).length > 0) {
      setErrors(formErrors);
      return;
    }

    setIsSubmitting(true);
    try {
      const data = await completeProfile(authFetch, values);
      // The user now has username and birth date: the rest of the site shows them
      updateUser(data.user);
      navigate(destination, { replace: true });
    } catch (error) {
      // Completed in the meantime (e.g. in another tab): nothing left to do here
      if (error.message === 'Profile already completed') {
        navigate(destination, { replace: true });
        return;
      }
      setServerError(error.message);
      setIsSubmitting(false);
    }
  }

  if (status === 'checking') {
    return (
      <main className="auth-page">
        <p role="status">Loading...</p>
      </main>
    );
  }

  // Already complete (e.g. the address was typed by hand): straight to the site
  if (status === 'complete') {
    return <Navigate to={destination} replace />;
  }

  const name = user?.displayName || user?.email;

  return (
    <main className="auth-page">
      <form className="auth-card" onSubmit={handleSubmit} noValidate>
        <h1>Complete your profile</h1>
        <p>
          Welcome{name ? `, ${name}` : ''}! Choose your username and enter your date of birth
          to finish creating your account.
        </p>

        {serverError && (
          <p className="form-error" role="alert">{serverError}</p>
        )}

        <FormField
          label="Username"
          name="username"
          value={values.username}
          onChange={handleChange}
          error={errors.username}
          info={`${USERNAME_MIN_LENGTH}-${USERNAME_MAX_LENGTH} characters: letters, numbers or underscore`}
          autoComplete="username"
          maxLength={USERNAME_MAX_LENGTH}
        />
        <FormField
          label="Date of birth"
          name="birthDate"
          type="date"
          value={values.birthDate}
          onChange={handleChange}
          error={errors.birthDate}
          info={`You must be at least ${MIN_AGE} years old. It cannot be changed later.`}
          autoComplete="bday"
          min={birthDateLimits().min}
          max={birthDateLimits().max}
        />

        <button type="submit" disabled={isSubmitting}>
          {isSubmitting ? 'Saving...' : 'Continue'}
        </button>

        {/* The only other way out of this page: a different account */}
        <p className="auth-switch">
          Not you?{' '}
          <LogoutButton className="link-button" />
        </p>
      </form>
    </main>
  );
}
