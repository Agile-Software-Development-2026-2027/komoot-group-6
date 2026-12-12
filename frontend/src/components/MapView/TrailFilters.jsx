
import styles from './TrailFilters.module.css';

// Available activity types.
const ACTIVITIES = [
  ['hiking', 'Hiking'],
  ['alpine', 'Alpine'],
  ['via_ferrata', 'Via ferrata'],
  ['trail_running', 'Trail running'],
];

// Available difficulty levels using the original backend CAI values.
const DIFFICULTIES = [
  ['T', 'Easy'],
  ['E', 'Intermediate'],
  ['EE', 'Difficult'],
  ['EEA', 'Expert'],
  [null, 'Not graded'],
];

// Reusable component for a group of checkboxes.
function FilterGroup({
  title,
  options,
  selected,
  onChange,
  name,
}) {
  const toggle = (value) => {
    onChange(
      selected.includes(value)
        ? selected.filter((item) => item !== value)
        : [...selected, value]
    );
  };

  return (
    <fieldset className={styles.group}>
      <legend>{title}</legend>

      <div className={styles.options}>
        {options.map(([value, label]) => (
          <label className={styles.option} key={value ?? 'not-graded'}>
            <input
              type="checkbox"
              name={name}
              value={value ?? ''}
              checked={selected.includes(value)}
              onChange={() => toggle(value)}
            />

            <span>{label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

// Main trail filter panel.
export default function TrailFilters({
  isOpen,
  onClose,
  activities,
  onActivitiesChange,
  difficulties,
  onDifficultiesChange,
  visibleCount,
  totalCount,
}) {
  // Do not display the panel when it is closed.
  if (!isOpen) return null;

  const activeCount =
    activities.length + difficulties.length;

  return (
    <section
      className={styles.panel}
      aria-label="Filter trails"
    >
      <header className={styles.header}>
        <div>
          <h2>Filter trails</h2>

          <p role="status">
            Showing {visibleCount} of {totalCount} trails on the map
          </p>
        </div>

        <button
          type="button"
          className={styles.close}
          onClick={onClose}
          aria-label="Close trail filters"
        >
          ×
        </button>
      </header>

      <div className={styles.content}>
        <p className={styles.hint}>
          Select one or more options. Leave a group
          unselected to include all.
        </p>

        <FilterGroup
          title="Activity type"
          name="activity"
          options={ACTIVITIES}
          selected={activities}
          onChange={onActivitiesChange}
        />

        <FilterGroup
          title="Difficulty"
          name="difficulty"
          options={DIFFICULTIES}
          selected={difficulties}
          onChange={onDifficultiesChange}
        />
      </div>

      <footer className={styles.footer}>
        <span>
          {activeCount
            ? `${activeCount} active ${
                activeCount === 1 ? 'filter' : 'filters'
              }`
            : 'No filters applied'}
        </span>

        <button
          type="button"
          onClick={() => {
            onActivitiesChange([]);
            onDifficultiesChange([]);
          }}
        >
          Clear all
        </button>
      </footer>
    </section>
  );
}
