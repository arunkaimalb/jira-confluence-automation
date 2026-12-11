import { NavLink, Outlet } from 'react-router-dom';
import styles from './Layout.module.css';

const linkClass = ({ isActive }: { isActive: boolean }) =>
  isActive ? `${styles.link} ${styles.active}` : styles.link;

export function Layout() {
  return (
    <div className={styles.shell}>
      <header className={styles.header}>
        <div className={styles.brand}>Jira/Confluence Automation</div>
        <nav aria-label="Main" className={styles.nav}>
          <NavLink to="/" className={linkClass} end>
            Status
          </NavLink>
          <NavLink to="/issues/new" className={linkClass}>
            Create issue
          </NavLink>
        </nav>
      </header>
      <main className={styles.main}>
        <Outlet />
      </main>
    </div>
  );
}
