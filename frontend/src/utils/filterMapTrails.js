
export function filterMapTrails(
  collection,
  { activities = [], difficulties = [] } = {}
) {
  // Check that the input is a valid GeoJSON FeatureCollection.
  if (!collection || !Array.isArray(collection.features)) {
    return collection;
  }

  // If no filters are selected, display all trails.
  if (!activities.length && !difficulties.length) {
    return collection;
  }

  return {
    ...collection,

    // Keep only trails matching the selected filters.
    features: collection.features.filter(({ properties = {} }) => {
      // Get the activity type.
      const activity =
        properties.trailType ?? properties.trail_type ?? null;

      // Preserve the original CAI difficulty from the backend.
      // Missing and null values are treated as Not graded.
      const difficulty = properties.difficulty ?? null;

      // Match activity and difficulty.
      // Both groups must match when both are selected.
      return (
        (activities.length === 0 || activities.includes(activity)) &&
        (difficulties.length === 0 ||
          difficulties.includes(difficulty))
      );
    }),
  };
}
