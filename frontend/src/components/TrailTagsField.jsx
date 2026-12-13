export default function TrailTagsField({ className, value, onChange, disabled, label = 'Tags' }) {
  return (
    <label className={className}>
      {label}
      <input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        disabled={disabled}
        autoComplete="off"
        placeholder="Separate tags with commas"
      />
    </label>
  );
}
