import { useEffect, useId, useRef, useState } from 'react';
import { formatDuration } from '../../utils/formatTrail.js';
import formStyles from '../GpxUpload/GpxUploadDialog.module.css';
import styles from './CompleteTrailDialog.module.css';

const MAX_GPX_MB = 5;

export default function CompleteTrailDialog({
  open,
  trail,
  estimatedDuration,
  loading,
  error,
  onClose,
  onCompleteEstimated,
  onCompleteWithGpx,
}) {
  const dialogRef = useRef(null);
  const fileInputRef = useRef(null);
  const titleId = useId();
  const [selectedFile, setSelectedFile] = useState(null);
  const [fileError, setFileError] = useState('');

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  function handleClose() {
    if (loading) return;
    setSelectedFile(null);
    setFileError('');
    onClose();
  }

  function handleFileChange(event) {
    const file = event.target.files?.[0] ?? null;
    event.target.value = '';
    setFileError('');
    if (!file) {
      setSelectedFile(null);
      return;
    }
    if (!/\.gpx$/i.test(file.name)) {
      setSelectedFile(null);
      setFileError('Choose a .gpx file.');
      return;
    }
    if (file.size > MAX_GPX_MB * 1024 * 1024) {
      setSelectedFile(null);
      setFileError(`This file exceeds ${MAX_GPX_MB} MB.`);
      return;
    }
    setSelectedFile(file);
  }

  function handleGpxSubmit() {
    if (!selectedFile || loading) return;
    onCompleteWithGpx(selectedFile);
  }

  const displayError = fileError || error;
  const hasEstimate = Number.isFinite(estimatedDuration) && estimatedDuration > 0;

  return (
    <dialog
      ref={dialogRef}
      className={`${formStyles.dialog} ${styles.dialog}`}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        handleClose();
      }}
    >
      <header className={formStyles.header}>
        <div>
          <h2 id={titleId}>Complete trail</h2>
          <p className={styles.trailName}>{trail.name}</p>
        </div>
      </header>

      <div className={`${formStyles.body} ${styles.body}`}>
        <section className={styles.option}>
          <strong>Quick completion</strong>
          <p className={styles.description}>
            Mark this trail as completed using the time estimated by the server for your level
            {hasEstimate ? ` (trail estimate: ${formatDuration(estimatedDuration)})` : ''}.
          </p>
          <button
            type="button"
            className={formStyles.primary}
            disabled={loading}
            onClick={onCompleteEstimated}
          >
            {loading ? 'Completing...' : 'Complete with estimated time'}
          </button>
        </section>

        <div className={styles.divider} aria-hidden="true">
          <span>or</span>
        </div>

        <section className={styles.option}>
          <strong>Upload a GPX track</strong>
          <p className={styles.description}>
            Record your actual time and speed from a GPX file (falls back to estimated time if no timestamps are present).
          </p>
          <div className={styles.gpxRow}>
            <button
              type="button"
              className={formStyles.outline}
              disabled={loading}
              onClick={() => fileInputRef.current?.click()}
            >
              {selectedFile ? 'Change GPX' : 'Choose GPX file'}
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".gpx"
              hidden
              aria-label="GPX file"
              onChange={handleFileChange}
            />
            {selectedFile && <span className={styles.fileName}>{selectedFile.name}</span>}
          </div>
          <button
            type="button"
            className={formStyles.primary}
            disabled={loading || !selectedFile}
            onClick={handleGpxSubmit}
          >
            {loading ? 'Completing...' : 'Complete with GPX'}
          </button>
        </section>

        {displayError && (
          <p role="alert" className={formStyles.error}>
            {displayError}
          </p>
        )}
      </div>

      <footer className={formStyles.footer}>
        <button
          type="button"
          className={formStyles.outline}
          disabled={loading}
          onClick={handleClose}
        >
          Cancel
        </button>
      </footer>
    </dialog>
  );
}
