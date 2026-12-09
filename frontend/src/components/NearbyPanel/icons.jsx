const LINE = {
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
};

export function ClockIcon() {
  return (
    <svg {...LINE} width="16" height="16">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </svg>
  );
}

export function DistanceIcon() {
  return (
    <svg {...LINE} width="16" height="16">
      <path d="M3 12h18M7 8l-4 4 4 4M17 8l4 4-4 4" />
    </svg>
  );
}

export function ClimbIcon() {
  return (
    <svg {...LINE} width="16" height="16">
      <path d="M3 17l6-6 4 4 8-8" />
      <path d="M15 7h6v6" />
    </svg>
  );
}

export function PinIcon() {
  return (
    <svg {...LINE} width="14" height="14">
      <path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z" />
      <circle cx="12" cy="10" r="2.5" />
    </svg>
  );
}

// Segnalibro: pieno quando il sentiero è già salvato
export function BookmarkIcon({ filled }) {
  return (
    <svg {...LINE} width="18" height="18" fill={filled ? 'currentColor' : 'none'}>
      <path d="M6 3h12v18l-6-4.5L6 21z" />
    </svg>
  );
}

// Segnaposto sulla mappa per il sentiero scelto (la punta in basso indica il punto di partenza)
export function MapPinIcon({ className }) {
  return (
    <svg className={className} width="34" height="44" viewBox="0 0 34 44" aria-hidden="true">
      <path
        d="M17 42s14-13.2 14-24.5A14 14 0 0 0 3 17.5C3 28.8 17 42 17 42z"
        style={{ fill: 'var(--color-primary)' }}
        stroke="#fff"
        strokeWidth="2.5"
      />
      <circle cx="17" cy="17.5" r="5.5" fill="#fff" />
    </svg>
  );
}

// Icon of the "Trails nearby" button in the map toolbar
export function TrailsIcon() {
  return (
    <svg {...LINE} width="22" height="22">
      <circle cx="6" cy="19" r="2" />
      <circle cx="18" cy="5" r="2" />
      <path d="M8 19h7a3.5 3.5 0 0 0 0-7H9a3.5 3.5 0 0 1 0-7h7" />
    </svg>
  );
}
// Trophy of the "Leaderboard" button in the map toolbar
export function TrophyIcon() {
  return (
    <svg {...LINE} width="22" height="22">
      <path d="M8 4h8v5a4 4 0 0 1-8 0z" />
      <path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4" />
      <path d="M12 13v4M9 20h6M10 17h4" />
    </svg>
  );
}

// Crown on the avatar of the first place (decorative). Filled: the CSS can give the
// fill its own color, different from the outline (currentColor).
export function CrownIcon({ className }) {
  return (
    <svg {...LINE} className={className} fill="currentColor" strokeWidth="1.5" width="34" height="34">
      <path d="M4.5 19.5V17L3 8.5l5 3.75L12 5.5l4 6.75 5-3.75L19.5 17v2.5z" />
      <circle cx="3" cy="7.25" r="1.35" />
      <circle cx="12" cy="4" r="1.35" />
      <circle cx="21" cy="7.25" r="1.35" />
    </svg>
  );
}

// Person with a plus: an invitation to join (e.g. the leaderboard)
export function UserPlusIcon() {
  return (
    <svg {...LINE} width="20" height="20">
      <circle cx="10" cy="8" r="4" />
      <path d="M3 20a7 7 0 0 1 12-4.9" />
      <path d="M19 14v6M16 17h6" />
    </svg>
  );
}

// Circular arrow of the "Try again" buttons
export function RefreshIcon() {
  return (
    <svg {...LINE} width="18" height="18">
      <path d="M20.5 12a8.5 8.5 0 1 1-2.6-6.1L20.5 8.5" />
      <path d="M20.5 3.5v5h-5" />
    </svg>
  );
}

// Exclamation mark in a circle, next to error messages
export function AlertIcon() {
  return (
    <svg {...LINE} width="26" height="26">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7.5v5.5" />
      <path d="M12 16.5h.01" />
    </svg>
  );
}
// Bell of the notifications (friend requests)
export function BellIcon() {
  return (
    <svg {...LINE} width="22" height="22">
      <path d="M6 9a6 6 0 0 1 12 0c0 5 2 7 2 7H4s2-2 2-7" />
      <path d="M10 20a2 2 0 0 0 4 0" />
    </svg>
  );
}

export function SearchIcon({ size = 22 }) {
  return (
    <svg {...LINE} width={size} height={size}>
      <circle cx="10.5" cy="10.5" r="6.5" />
      <path d="m15.1 15.1 4.4 4.4" />
    </svg>
  );
}

// Cross of the button that closes the panel
export function CloseIcon() {
  return (
    <svg {...LINE} width="20" height="20">
      <path d="M6 6l12 12M18 6L6 18" />
    </svg>
  );
}

export function PlusIcon() {
  return (
    <svg {...LINE} width="22" height="22">
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}

// Spunta per il completamento del sentiero (SCRUM-51)
export function CheckIcon() {
  return (
    <svg {...LINE} width="18" height="18" fill="none">
      <path d="M20 6L9 17l-5-5" strokeWidth="2.5" />
    </svg>
  );
}

// Funnel icon for the "Filter trails" map toolbar button
export function FilterIcon() {
  return (
    <svg {...LINE} width="22" height="22">
      <path d="M4 5h16l-6.5 7.5V19l-3 1v-7.5L4 5z" />
    </svg>
  );
}