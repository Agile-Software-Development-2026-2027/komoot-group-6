// default and maximum number of entries returned by leaderboard endpoints
export const LEADERBOARD_LIMIT = { default: 50, max: 100 };

// default and maximum number of times returned by GET /api/trails/:id/times (timeboard of the trail page)
export const TRAIL_TIMES_LIMIT = { default: 10, max: 100 };

// error response sent when the requested trail id does not exist in the database
export const TRAIL_NOT_FOUND_ERROR = { error: 'Trail not found' };