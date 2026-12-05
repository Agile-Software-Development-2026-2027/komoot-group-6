import { Router } from 'express';
import { register } from '../controllers/authController.js';
import { completeProfile, getProfileStatus } from '../controllers/profileCompletionController.js';
import { requireAuth } from '../middlewares/requireAuth.js';
import { validateCompleteProfile } from '../middlewares/validateCompleteProfile.js';
import { validateRegister } from '../middlewares/validateRegister.js';

const router = Router();

router.post('/register', validateRegister, register);

// Google sign-up: is the profile complete? If not, the user completes it
router.get('/profile-status', requireAuth, getProfileStatus);
router.post('/complete-profile', requireAuth, validateCompleteProfile, completeProfile);

export default router;