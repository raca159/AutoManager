import { Outlet, Link } from 'react-router-dom';

export default function Layout() {
  return (
    <div style={{ maxWidth: 1400, margin: '0 auto', padding: 16 }}>
      <nav style={{ marginBottom: 24, display: 'flex', gap: 16 }}>
        <Link to="/">Dashboard</Link>
      </nav>
      <Outlet />
    </div>
  );
}
