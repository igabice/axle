import { Navigate } from 'react-router-dom';
import { useAuth } from '../auth';

/**
 * The dashboard is the front door. Anyone without insights access — floor
 * operators, mostly — lands on the review queue instead.
 */
export default function Home() {
  const { can } = useAuth();
  return <Navigate to={can('insights.read') ? '/insights' : '/queue'} replace />;
}
