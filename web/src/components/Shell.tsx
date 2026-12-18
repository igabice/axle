import type { ReactNode } from 'react';
import { Link, NavLink, Outlet } from 'react-router-dom';
import {
  BarChart3,
  ClipboardList,
  FilePlus2,
  Search,
  ShieldCheck,
  Table2,
  Users as UsersIcon,
} from 'lucide-react';
import { useAuth } from '../auth';
import { formatDate } from '../format';
import { useOwnOpenSheet } from '../hooks/useRecords';
import BrandHeader from './BrandHeader';

function SideLink({
  to,
  end,
  icon,
  children,
}: {
  to: string;
  end?: boolean;
  icon: ReactNode;
  children: ReactNode;
}) {
  return (
    <NavLink
      to={to}
      end={end}
      className={({ isActive }) => (isActive ? 'side-link is-active' : 'side-link')}
    >
      <span className="side-icon" aria-hidden="true">
        {icon}
      </span>
      {children}
    </NavLink>
  );
}

/** The dark sidebar and the main area that the routes render into. */
export default function Shell() {
  const { user, signOut, can } = useAuth();
  const openSheet = useOwnOpenSheet(user?.id);

  return (
    <div className="app">
      <aside className="sidebar">
        <NavLink to="/" className="side-brand">
          <BrandHeader
            variant="light"
            logoHeight={24}
            title="Axle Manager"
            subtitle="Quality records · QAF 7.1"
          />
        </NavLink>

        <nav className="side-nav" aria-label="Sections">
          {can('insights.read') && (
            <div className="nav-group">
              <p className="nav-group-title">Overview</p>
              <SideLink to="/insights" icon={<BarChart3 size={16} strokeWidth={1.75} />}>
                Insights
              </SideLink>
            </div>
          )}

          <div className="nav-group">
            <p className="nav-group-title">Sheets</p>
            <SideLink to="/queue" icon={<ClipboardList size={16} strokeWidth={1.75} />}>
              Review queue
            </SideLink>
            {can('sheets.open') && (
              <SideLink to="/records/new" icon={<FilePlus2 size={16} strokeWidth={1.75} />}>
                Record a sheet
              </SideLink>
            )}
          </div>

          <div className="nav-group">
            <p className="nav-group-title">Records</p>
            <SideLink to="/records" end icon={<Table2 size={16} strokeWidth={1.75} />}>
              All records
            </SideLink>
            <SideLink to="/lookup" icon={<Search size={16} strokeWidth={1.75} />}>
              Record lookup
            </SideLink>
          </div>

          {(can('users.manage') || can('roles.manage')) && (
            <div className="nav-group">
              <p className="nav-group-title">Administration</p>
              {can('users.manage') && (
                <SideLink to="/users" icon={<UsersIcon size={16} strokeWidth={1.75} />}>
                  Users
                </SideLink>
              )}
              {can('roles.manage') && (
                <SideLink to="/roles" icon={<ShieldCheck size={16} strokeWidth={1.75} />}>
                  Roles
                </SideLink>
              )}
            </div>
          )}
        </nav>

        <div className="side-user">
          <span className="who-name">{user?.name}</span>
          <span className="who-roles">
            {user?.roles.map((role) => role.replace(/_/g, ' ')).join(' · ')}
          </span>
          <Link to="/account/password" className="link-button">
            Change password
          </Link>
          <button type="button" className="link-button" onClick={signOut}>
            Sign out
          </button>
        </div>
      </aside>

      <main className="app-main">
        {openSheet && (
          <Link to={`/records/${openSheet.id}`} className="open-sheet-banner" role="status">
            <span>
              <strong>You have an open sheet.</strong> {formatDate(openSheet.session_date)}
              {openSheet.shift ? ` · ${openSheet.shift} shift` : ''}
            </span>
            <span className="open-sheet-banner-link">Open sheet →</span>
          </Link>
        )}
        <Outlet />
      </main>
    </div>
  );
}
