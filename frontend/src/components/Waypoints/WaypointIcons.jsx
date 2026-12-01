const ICON_PROPS = {
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
};

function renderPaths(kind) {
  switch (kind) {
    case 'summit':
      return (
        <>
          <path d="m3 19 6.5-11 4.5 7 3-4.5L21 19Z" />
          <path d="m7.5 11.5 2 1.5 2-1.5" />
        </>
      );
    case 'hut':
      return (
        <>
          <path d="M3 11 12 4l9 7" />
          <path d="M5 10v9h14v-9" />
          <path d="M10 19v-5h4v5" />
        </>
      );
    case 'water':
      return (
        <>
          <path d="M12 3.5c3.8 5 6 8 6 11a6 6 0 1 1-12 0c0-3 2.2-6 6-11Z" />
          <path d="M9.5 14.5a2.5 2.5 0 0 0 2.5 2.5" />
        </>
      );
    case 'lake':
      return (
        <>
          <path d="M3 12c1.8-1.5 3.2-1.5 5 0s3.2 1.5 5 0 3.2-1.5 5 0 1.8 1.2 3 .3" />
          <path d="M3 17c1.8-1.5 3.2-1.5 5 0s3.2 1.5 5 0 3.2-1.5 5 0 1.8 1.2 3 .3" />
          <path d="M5 8h14" />
        </>
      );
    case 'viewpoint':
      return (
        <>
          <path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6Z" />
          <circle cx="12" cy="12" r="2.75" />
        </>
      );
    case 'bar':
      return (
        <>
          <path d="M5 9h10v6a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4V9Z" />
          <path d="M15 10h2a2.5 2.5 0 0 1 0 5h-2" />
          <path d="M8 5.5v1.5M12 5.5v1.5" />
        </>
      );
    case 'parking':
      return (
        <>
          <rect x="4" y="4" width="16" height="16" rx="3" />
          <path d="M9.5 16V8H13a2.5 2.5 0 0 1 0 5H9.5" />
        </>
      );
    case 'campsite':
      return (
        <>
          <path d="M3 19h18" />
          <path d="M5 19 12 6l7 13" />
          <path d="M10 19 12 14l2 5" />
        </>
      );
    default:
      return (
        <>
          <circle cx="12" cy="12" r="4" fill="currentColor" stroke="none" />
          <circle cx="12" cy="12" r="8" />
        </>
      );
  }
}

export default function WaypointIcon({ kind = 'waypoint', size = 16, className }) {
  return (
    <svg {...ICON_PROPS} width={size} height={size} className={className}>
      {renderPaths(kind)}
    </svg>
  );
}
