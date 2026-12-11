import type { CheckState } from '../api/health.js';
import styles from './StatusCard.module.css';

const LABELS: Record<CheckState | 'loading' | 'unknown', string> = {
  loading: 'Checking…',
  up: 'Operational',
  down: 'Unavailable',
  unreachable: 'Unreachable',
  unknown: 'Unknown',
};

interface StatusCardProps {
  title: string;
  description: string;
  endpoint: string;
  state: CheckState | 'loading' | 'unknown';
  httpStatus?: number | undefined;
  note?: string;
}

export function StatusCard({
  title,
  description,
  endpoint,
  state,
  httpStatus,
  note,
}: StatusCardProps) {
  return (
    <section className={styles.card} aria-labelledby={`${endpoint}-title`}>
      <div className={styles.header}>
        <h2 id={`${endpoint}-title`} className={styles.title}>
          {title}
        </h2>
        <span className={`${styles.badge} ${styles[state]}`} role="status">
          <span className={styles.dot} aria-hidden="true" />
          {LABELS[state]}
        </span>
      </div>
      <p className={styles.description}>{description}</p>
      <p className={styles.meta}>
        <code>GET {endpoint}</code>
        {httpStatus !== undefined && <span> · HTTP {httpStatus}</span>}
      </p>
      {note && <p className={styles.meta}>{note}</p>}
    </section>
  );
}
