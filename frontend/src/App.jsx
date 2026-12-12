import { Navigate, Route, Routes } from 'react-router-dom';
import RegisterPage from './pages/RegisterPage.jsx';
import ConfirmEmailPage from './pages/ConfirmEmailPage.jsx';
import LoginPage from './pages/LoginPage.jsx';
import ForgotPasswordPage from './pages/ForgotPasswordPage.jsx';
import ResetPasswordPage from './pages/ResetPasswordPage.jsx';
import GoogleCallbackPage from './pages/GoogleCallbackPage.jsx';
import HomePage from './pages/HomePage.jsx';
import ProfilePage from './pages/ProfilePage.jsx';
import PublicProfilePage from './pages/PublicProfilePage.jsx';
import ProtectedRoute from './components/ProtectedRoute.jsx';
import TrailPage from './pages/TrailPage.jsx';
import CompleteProfilePage from './pages/CompleteProfilePage.jsx';
import RequireCompleteProfile from './components/RequireCompleteProfile.jsx';
import Map3Dview from './pages/Map3Dview.jsx';
export default function App() {
  return (
    <Routes>
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/auth/confirm" element={<ConfirmEmailPage />} />
      <Route path="/login" element={<LoginPage />} />
      {/* Password recovery: request the link and choose the new password (public pages) */}
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/auth/reset-password" element={<ResetPasswordPage />} />
      {/* Google login: page where Supabase brings the user back (public page) */}
      <Route path="/auth/google" element={<GoogleCallbackPage />} />
      {/* Pages that require login */}
      <Route element={<ProtectedRoute />}>
        {/* First Google access: the user completes the profile before using the site */}
        <Route path="/complete-profile" element={<CompleteProfilePage />} />
        {/* The rest of the site: only with a complete profile */}
        <Route element={<RequireCompleteProfile />}>
          <Route path="/" element={<HomePage />} />
          <Route path="/profile" element={<ProfilePage />} />
          <Route path="/users/:username" element={<PublicProfilePage />} />
          <Route path="/trails/:id" element={<TrailPage />} />
          <Route path="/3d-view" element={<Map3Dview />} />
          <Route path="/map" element={<Navigate to="/" replace />} />
        </Route>
      </Route>
      {/* Any unknown URL redirects to "/" */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
