import { useQuery } from '@tanstack/react-query';
import { fetchCheck } from '../api/health.js';
import { StatusCard } from '../components/StatusCard.js';
import styles from './StatusPage.module.css';

const REFRESH_MS = 5000;

export function StatusPage() {
  const api = useQuery({
    queryKey: ['check', '/healthz'],
    queryFn: () => fetchCheck('/healthz'),
    refetchInterval: REFRESH_MS,
  });
  const database = useQuery({
    queryKey: ['check', '/readyz'],
    queryFn: () => fetchCheck('/readyz'),
    refetchInterval: REFRESH_MS,
  });

  const lastChecked = Math.max(api.dataUpdatedAt, database.dataUpdatedAt);
  const isRefreshing = api.isFetching || database.isFetching;
  // The database check goes through the API, so it says nothing while the API is not answering.
  const isApiDown = api.data !== undefined && api.data.state !== 'up';

  return (
    <div className={styles.page}>
      <h1 className={styles.heading}>System status</h1>
      <p className={styles.lead}>
        Live checks of the API and its database. They refresh every {REFRESH_MS / 1000} seconds.
      </p>

      <div className={styles.grid} aria-live="polite">
        <StatusCard
          title="API"
          description="Checks that the API process is running and accepting requests."
          endpoint="/healthz"
          state={api.data?.state ?? 'loading'}
          httpStatus={api.data?.httpStatus}
        />
        <StatusCard
          title="Database"
          description="Checks that PostgreSQL is reachable, which the API needs to serve traffic."
          endpoint="/readyz"
          state={isApiDown ? 'unknown' : (database.data?.state ?? 'loading')}
          httpStatus={isApiDown ? undefined : database.data?.httpStatus}
          {...(isApiDown && { note: 'Not checked: the API is not answering.' })}
        />
      </div>

      <div className={styles.footer}>
        <button
          type="button"
          className={styles.button}
          disabled={isRefreshing}
          onClick={() => {
            void api.refetch();
            void database.refetch();
          }}
        >
          {isRefreshing ? 'Checking…' : 'Check now'}
        </button>
        {lastChecked > 0 && (
          <span className={styles.updated}>
            Last checked {new Date(lastChecked).toLocaleTimeString()}
          </span>
        )}
      </div>

      <p className={styles.note}>
        Sign-in with Atlassian, Jira issue creation, status reports and run history are planned for
        later phases of the project.
      </p>
    </div>
  );
}
