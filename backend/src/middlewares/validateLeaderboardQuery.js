import { LEADERBOARD_LIMIT, TRAIL_TIMES_LIMIT } from '../config/leaderboard.config.js';
import { readNumber } from './validateTrailQuery.js';

// builds a middleware that validates the optional limit query parameter and saves it on the request
// limits = { default, max } from config/leaderboard.config.js
function validateLimitQuery(limits) {
  return (req, res, next) => {
    const { query } = req;

    // use the configured default when limit is omitted from the query string
    const limit = query.limit === undefined ? limits.default : readNumber(query.limit);

    // reject non integer values or values outside the allowed range
    if (!Number.isInteger(limit) || limit < 1 || limit > limits.max) {
      return res.status(400).json({
        error: `Invalid limit: use a whole number between 1 and ${limits.max}`,
      });
    }

    // attach the validated limit to the request object for the controller
    req.leaderboardLimit = limit;
    next();
  };
}

// global leaderboard and leaderboard of a trail
export const validateLeaderboardQuery = validateLimitQuery(LEADERBOARD_LIMIT);

// times of a trail (timeboard of the trail page)
export const validateTrailTimesQuery = validateLimitQuery(TRAIL_TIMES_LIMIT);