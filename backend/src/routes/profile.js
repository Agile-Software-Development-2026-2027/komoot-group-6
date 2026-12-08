import { Router } from 'express';
import {
  completeTrail,
  completeTrailFromGpx,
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
import { readGpx } from '../controllers/gpxController.js';
import { getHikeReplay } from '../controllers/hikeReplayController.js';
import { requireAuth } from '../middlewares/requireAuth.js';
import { uploadCompletionGpx } from '../middlewares/uploadGpx.js';
import { validateCompleteTrail, validateCompleteTrailFromGpx } from '../middlewares/validateCompleteTrail.js';
import { validateSaveTrail } from '../middlewares/validateSaveTrail.js';
import { validateVisibility } from '../middlewares/validateVisibility.js';
import { listUploadedTrails } from '../controllers/uploadedTrailsController.js';

const router = Router();

// Profile routes.
router.post('/saved-trails', requireAuth, validateSaveTrail, saveTrail);
router.get('/saved-trails', requireAuth, getSavedTrails);
router.delete('/saved-trails/:trailId', requireAuth, unsaveTrail);
router.post('/completed-trails', requireAuth, validateCompleteTrail, completeTrail);
router.post(
  '/completed-trails/from-gpx',
  requireAuth,
  uploadCompletionGpx,
  readGpx,
  validateCompleteTrailFromGpx,
  completeTrailFromGpx
);
router.get('/completed-trails', requireAuth, getCompletedTrails);
router.delete('/completed-trails/:trailId', requireAuth, uncompleteTrail);
router.get('/uploaded-trails', requireAuth, listUploadedTrails);
router.get('/visibility', requireAuth, getVisibility);
router.put('/visibility', requireAuth, validateVisibility, setVisibility);
router.get('/points', requireAuth, getProfilePoints);
router.get('/search', requireAuth, searchPublicProfiles);
router.get('/users/:username/completed-trails/:trailId/replay', requireAuth, getHikeReplay);
router.get('/users/:username', requireAuth, getPublicProfile);

export default router;
