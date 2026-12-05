import { Router } from 'express';
import {
  login,
  me,
  refresh,
  logout,
  forgotPassword,
  resetPassword,
  googleLogin,
  googleSession,
} from '../controllers/loginController.js';
import { validateLogin } from '../middlewares/validateLogin.js';
import { validateRefresh } from '../middlewares/validateRefresh.js';
import { validateForgotPassword } from '../middlewares/validateForgotPassword.js';
import { validateResetPassword } from '../middlewares/validateResetPassword.js';
import { validateGoogleSession } from '../middlewares/validateGoogleSession.js';
import { requireAuth } from '../middlewares/requireAuth.js';

const router = Router();

// Rotte del login, montate sotto /api/auth da routes/index.js.
// Quelle con requireAuth richiedono un utente loggato.
router.post('/login', validateLogin, login);
router.post('/logout', requireAuth, logout);
router.get('/me', requireAuth, me);
router.post('/refresh', validateRefresh, refresh);

// Recupero password
router.post('/forgot-password', validateForgotPassword, forgotPassword);
router.post('/reset-password', validateResetPassword, resetPassword);

// Google login
router.get('/google', googleLogin);
router.post('/google', validateGoogleSession, googleSession);

export default router;
