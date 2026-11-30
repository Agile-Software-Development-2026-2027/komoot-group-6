import { Router } from 'express';
import {
  completeTrail,
  getCompletedTrails,
  getSavedTrails,
  getVisibility,
  saveTrail,
  searchPublicProfiles,
  setVisibility,
  uncompleteTrail,
  unsaveTrail,
  getProfilePoints,
  getPublicProfile,
} from '../controllers/profileController.js';
import { requireAuth } from '../middlewares/requireAuth.js';
import { validateCompleteTrail } from '../middlewares/validateCompleteTrail.js';
import { validateSaveTrail } from '../middlewares/validateSaveTrail.js';
import { validateVisibility } from '../middlewares/validateVisibility.js';
import { listUploadedTrails } from '../controllers/uploadedTrailsController.js';

const router = Router();

// Profile routes.
router.post('/saved-trails', requireAuth, validateSaveTrail, saveTrail);
router.get('/saved-trails', requireAuth, getSavedTrails);
router.delete('/saved-trails/:trailId', requireAuth, unsaveTrail);
router.post('/completed-trails', requireAuth, validateCompleteTrail, completeTrail);
router.get('/completed-trails', requireAuth, getCompletedTrails);
router.delete('/completed-trails/:trailId', requireAuth, uncompleteTrail);
router.get('/uploaded-trails', requireAuth, listUploadedTrails);
router.get('/visibility', requireAuth, getVisibility);
router.put('/visibility', requireAuth, validateVisibility, setVisibility);
router.get('/points', requireAuth, getProfilePoints);
router.get('/search', requireAuth, searchPublicProfiles);
router.get('/users/:username', requireAuth, getPublicProfile);

export default router;
