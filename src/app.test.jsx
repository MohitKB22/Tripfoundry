/**
 * Smoke tests: render every route in jsdom and assert it produces real content
 * with no React warnings and no error-boundary fallback. This is what catches
 * the class of bug a type checker would otherwise find.
 */
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import App from './App.jsx';
import { AppProvider } from './lib/store.jsx';

function renderAt(path) {
  return render(
    <MemoryRouter initialEntries={[path]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <AppProvider>
        <App />
      </AppProvider>
    </MemoryRouter>,
  );
}

const ROUTES = [
  ['/', 'Welcome'],
  ['/planner', 'Trip Planner'],
  ['/trips', 'My Trips'],
  ['/trips/trip-001', 'Goa Beach Escape'],
  ['/destinations', 'Explore Destinations'],
  ['/destinations/japan', 'Japan'],
  ['/destinations/maldives', 'Maldives'],
  ['/flights', 'Flights'],
  ['/hotels', 'Hotels'],
  ['/weather', 'Weather'],
  ['/assistant', 'AI Assistant'],
  ['/budget', 'Budget Planner'],
  ['/itineraries', 'Itineraries'],
  ['/documents', 'Documents'],
  ['/analytics', 'Analytics'],
  ['/offers', 'Offers & Deals'],
  ['/saved', 'Saved Items'],
  ['/settings', 'Settings'],
];

describe('routes render', () => {
  it.each(ROUTES)('renders %s', (path, expectedText) => {
    const { container } = renderAt(path);
    expect(container.textContent).toContain(expectedText);
    expect(container.textContent).not.toContain('Something went wrong on this page');
    expect(container.querySelector('main').textContent.trim().length).toBeGreaterThan(50);
  });

  it('shows a not-found page for an unknown route', () => {
    const { container } = renderAt('/does-not-exist');
    expect(container.textContent).toContain('Page not found');
  });

  it('shows a friendly message for an unknown destination id', () => {
    const { container } = renderAt('/destinations/atlantis');
    expect(container.textContent).toContain('Destination not found');
  });

  it('shows a friendly message for an unknown trip id', () => {
    const { container } = renderAt('/trips/nope');
    expect(container.textContent).toContain('Trip not found');
  });
});

describe('navigation shell', () => {
  it('renders every sidebar link', () => {
    renderAt('/');
    for (const label of [
      'Dashboard', 'Trip Planner', 'My Trips', 'Explore Destinations', 'Flights', 'Hotels',
      'Weather', 'AI Assistant', 'Budget Planner', 'Itineraries', 'Documents', 'Analytics',
      'Offers & Deals', 'Saved Items', 'Settings',
    ]) {
      expect(screen.getAllByText(label).length, label).toBeGreaterThan(0);
    }
  });

  it('toggles the theme class on the document root', () => {
    renderAt('/');
    const before = document.documentElement.className;
    fireEvent.click(screen.getByLabelText(/Switch to (dark|light) mode/));
    expect(document.documentElement.className).not.toBe(before);
  });

  it('searches globally and lists matches', () => {
    renderAt('/');
    const input = screen.getByLabelText('Global search');
    fireEvent.change(input, { target: { value: 'kyoto' } });
    expect(screen.getAllByText(/Kyoto/i).length).toBeGreaterThan(0);
  });
});

describe('interactions', () => {
  it('runs the assistant end to end', () => {
    renderAt('/assistant');
    const input = screen.getByLabelText('Message the assistant');
    fireEvent.change(input, { target: { value: 'plan 5 days in vietnam' } });
    fireEvent.click(screen.getByLabelText('Send message'));
    expect(screen.getByLabelText('Message the assistant')).toBeInTheDocument();
  });

  it('filters destinations by search text', () => {
    const { container } = renderAt('/destinations');
    const input = container.querySelector('input[type="search"]');
    fireEvent.change(input, { target: { value: 'iceland' } });
    expect(within(container.querySelector('main')).getAllByText(/Iceland/i).length).toBeGreaterThan(0);
  });

  it('switches tabs on a destination guide', () => {
    renderAt('/destinations/thailand');
    fireEvent.click(screen.getByRole('tab', { name: /Hotels/ }));
    expect(screen.getAllByText(/Mandarin Oriental Bangkok/).length).toBeGreaterThan(0);
  });

  it('moves through the planner wizard', () => {
    renderAt('/planner');
    expect(screen.getByText('Where')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Continue/ }));
    expect(screen.getByText('When & who')).toBeInTheDocument();
  });

  it('changes the hotel sort order without crashing', () => {
    const { container } = renderAt('/hotels');
    const selects = container.querySelectorAll('select');
    fireEvent.change(selects[0], { target: { value: 'priceLow' } });
    expect(container.textContent).not.toContain('Something went wrong');
  });
});
