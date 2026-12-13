import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './auth';
import Home from './components/Home';
import RequireAuth from './components/RequireAuth';
import Shell from './components/Shell';
import About from './pages/About';
import Login from './pages/Login';
import Queue from './pages/Queue';
import Lookup from './pages/Lookup';
import RecordView from './pages/RecordView';
import RecordStart from './pages/RecordStart';
import RecordSheet from './pages/RecordSheet';
import RecordAxle from './pages/RecordAxle';
import Invite from './pages/Invite';
import Users from './pages/Users';
import UserDetail from './pages/UserDetail';
import Records from './pages/Records';
import Roles from './pages/Roles';

// Chart.js is only needed on the dashboard, so it is not in the main bundle.
const InsightsPage = lazy(() => import('./pages/Insights'));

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
        <Route path="records/:id" element={<RecordView />} />
        <Route path="record" element={<RecordStart />} />
        <Route path="record/:id" element={<RecordSheet />} />
        <Route path="record/:id/axle" element={<RecordAxle />} />
        <Route path="record/:id/axle/:unitId" element={<RecordAxle />} />
        <Route path="lookup" element={<Lookup />} />
        <Route
          path="insights"
          element={
            <Suspense fallback={<p className="hint">Loading insights…</p>}>
              <InsightsPage />
            </Suspense>
          }
        />
        <Route path="users" element={<Users />} />
        <Route path="users/:id" element={<UserDetail />} />
        <Route path="roles" element={<Roles />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
