import { Component } from 'react';
import { Link, Route, Routes } from 'react-router-dom';
import { AppLayout } from './components/Layout.jsx';
import { Button, Card, EmptyState } from './components/ui.jsx';
import { AlertTriangle, Compass } from 'lucide-react';

import Dashboard from './pages/Dashboard.jsx';
import TripPlanner from './pages/TripPlanner.jsx';
import MyTrips from './pages/MyTrips.jsx';
import TripDetail from './pages/TripDetail.jsx';
import Destinations from './pages/Destinations.jsx';
import DestinationDetail from './pages/DestinationDetail.jsx';
import Flights from './pages/Flights.jsx';
import Hotels from './pages/Hotels.jsx';
import Weather from './pages/Weather.jsx';
import Assistant from './pages/Assistant.jsx';
import BudgetPlanner from './pages/BudgetPlanner.jsx';
import Itineraries from './pages/Itineraries.jsx';
import Documents from './pages/Documents.jsx';
import Analytics from './pages/Analytics.jsx';
import Offers from './pages/Offers.jsx';
import Saved from './pages/Saved.jsx';
import Settings from './pages/Settings.jsx';

/** Catches render errors anywhere in the tree so a bad page never blanks the app. */
class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error('Render error:', error, info?.componentStack);
  }

  render() {
    if (this.state.error) {
      return (
        <Card className="mx-auto max-w-lg">
          <EmptyState
            icon={AlertTriangle}
            title="Something went wrong on this page"
            description={String(this.state.error?.message || this.state.error)}
            action={
              <div className="flex gap-2">
                <Button onClick={() => this.setState({ error: null })}>Try again</Button>
                <Button variant="secondary" onClick={() => window.location.assign('/')}>
                  Back to dashboard
                </Button>
              </div>
            }
          />
        </Card>
      );
    }
    return this.props.children;
  }
}

function NotFound() {
  return (
    <Card className="mx-auto max-w-lg">
      <EmptyState
        icon={Compass}
        title="Page not found"
        description="That route doesn't exist. Check the address, or head back to your dashboard."
        action={
          <Button as={Link} to="/">
            Back to dashboard
          </Button>
        }
      />
    </Card>
  );
}

export default function App() {
  return (
    <AppLayout>
      <ErrorBoundary>
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/planner" element={<TripPlanner />} />
          <Route path="/trips" element={<MyTrips />} />
          <Route path="/trips/:tripId" element={<TripDetail />} />
          <Route path="/destinations" element={<Destinations />} />
          <Route path="/destinations/:countryId" element={<DestinationDetail />} />
          <Route path="/flights" element={<Flights />} />
          <Route path="/hotels" element={<Hotels />} />
          <Route path="/weather" element={<Weather />} />
          <Route path="/assistant" element={<Assistant />} />
          <Route path="/budget" element={<BudgetPlanner />} />
          <Route path="/itineraries" element={<Itineraries />} />
          <Route path="/documents" element={<Documents />} />
          <Route path="/analytics" element={<Analytics />} />
          <Route path="/offers" element={<Offers />} />
          <Route path="/saved" element={<Saved />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </ErrorBoundary>
    </AppLayout>
  );
}
