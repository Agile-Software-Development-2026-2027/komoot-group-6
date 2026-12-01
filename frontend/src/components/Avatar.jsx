import './Avatar.css';

// Fino a due iniziali, prese dal nome (o username, o email).
function getInitials(name) {
  const words = name.trim().split(/[\s._-]+/).filter(Boolean);
  const letters = words.length > 1 ? words[0][0] + words[1][0] : (words[0] ?? '?').slice(0, 2);
  return letters.toUpperCase();
}

// Cerchio con le iniziali, in attesa che gli utenti possano caricare una foto.
// size: 'sm' (commenti), 'md' (menu) o 'lg' (pagina profilo).
// className: optional extra classes, e.g. the per-user colors of the leaderboard.
export default function Avatar({ name, size = 'md', className = '' }) {
  return (
    <span className={`avatar avatar--${size} ${className}`.trim()} aria-hidden="true">
      {getInitials(name)}
    </span>
  );
}