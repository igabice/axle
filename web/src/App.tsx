import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth } from './auth';
import Home from './components/Home';
import RequireAuth from './components/RequireAuth';
import Shell from './components/Shell';
import About from './pages/About';
import Login from './pages/auth/Login';
import Queue from './pages/records/Queue';
import Lookup from './pages/records/Lookup';
import RecordStart from './pages/records/RecordStart';
import RecordPage from './pages/records/RecordPage';
import RecordAxle from './pages/records/RecordAxle';
import Invite from './pages/auth/Invite';
import Users from './pages/users/Users';
import CreateUser from './pages/users/CreateUser';
import ChangePassword from './pages/account/ChangePassword';
import UserDetail from './pages/users/UserDetail';
import Records from './pages/records/Records';
import Roles from './pages/users/Roles';

// Chart.js is only needed on the dashboard, so it is not in the main bundle.
const InsightsPage = lazy(() => import('./pages/Insights'));

/** Sends any old /record/... address to the matching /records/... one. */
function LegacyRecordRedirect() {
  const rest = useLocation().pathname.replace(/^\/record\/?/, '');
  return <Navigate to={rest ? `/records/${rest}` : '/records/new'} replace />;
}

export default function App() {
  const { user } = useAuth();
  return (
    <Routes>
      <Route path="/about" element={<About />} />
      <Route path="/login" element={user ? <Navigate to="/" replace /> : <Login />} />
      <Route path="/invite/:token" element={<Invite />} />
      <Route
        element={
          <RequireAuth>
            <Shell />
          </RequireAuth>
        }
      >
        <Route index element={<Home />} />
        <Route path="queue" element={<Queue />} />
        <Route path="records" element={<Records />} />
        <Route path="records/new" element={<RecordStart />} />
        <Route path="records/:id" element={<RecordPage />} />
        <Route path="records/:id/axle" element={<RecordAxle />} />
        <Route path="records/:id/axle/:unitId" element={<RecordAxle />} />
        {/* Old links: /record/<id> is now /records/<id>, and /record is /records/new. */}
        <Route path="record/*" element={<LegacyRecordRedirect />} />
        <Route path="lookup" element={<Lookup />} />
        <Route path="account/password" element={<ChangePassword />} />
        <Route
          path="insights"
          element={
            <Suspense fallback={<p className="hint">Loading insights…</p>}>
              <InsightsPage />
            </Suspense>
          }
        />
        <Route path="users" element={<Users />} />
        <Route path="users/new" element={<CreateUser />} />
        <Route path="users/:id" element={<UserDetail />} />
        <Route path="roles" element={<Roles />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
