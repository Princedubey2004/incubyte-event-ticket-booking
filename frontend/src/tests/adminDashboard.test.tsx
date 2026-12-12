import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../App';
import { AuthProvider } from '../context/AuthContext';

function createValidToken(role: 'ADMIN' | 'USER' = 'ADMIN'): string {
  const header = btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = btoa(
    JSON.stringify({
      userId: role === 'ADMIN' ? 'admin-1' : 'user-1',
      email: role === 'ADMIN' ? 'admin@example.com' : 'user@example.com',
      role,
      exp: Math.floor(Date.now() / 1000) + 3600,
    })
  );
  return `${header}.${payload}.signature`;
}

function seedUser(role: 'ADMIN' | 'USER') {
  localStorage.setItem('auth_token', createValidToken(role));
  localStorage.setItem(
    'auth_user',
    JSON.stringify({
      id: role === 'ADMIN' ? 'admin-1' : 'user-1',
      name: role === 'ADMIN' ? 'Admin User' : 'Regular User',
      email: role === 'ADMIN' ? 'admin@example.com' : 'user@example.com',
      role,
      createdAt: new Date().toISOString(),
    })
  );
}

function renderApp(initialEntries: string[] = ['/admin']) {
  return render(
    <MemoryRouter initialEntries={initialEntries}>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </MemoryRouter>
  );
}

const sampleEvents = [
  {
    id: 'evt-1',
    eventCode: 'CONF-101',
    name: 'TypeScript Summit',
    venue: 'Tech Arena',
    category: 'Conference',
    eventDateTime: '2027-05-10T18:00:00.000Z',
    ticketPrice: 75,
    totalSeats: 100,
    availableSeats: 40,
    description: 'Deep dive into TypeScript.',
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
  },
  {
    id: 'evt-2',
    eventCode: 'CONC-202',
    name: 'Jazz Night',
    venue: 'City Hall',
    category: 'Concert',
    eventDateTime: '2027-06-15T20:00:00.000Z',
    ticketPrice: 50,
    totalSeats: 50,
    availableSeats: 25,
    description: null,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
  },
];

describe('Phase 7C — Admin Dashboard', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
    seedUser('ADMIN');
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('shows loading state, event statistics, and event management table', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify(sampleEvents), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );

    renderApp(['/admin']);

    expect(screen.getByText(/loading events/i)).toBeInTheDocument();

    expect(await screen.findByText('TypeScript Summit')).toBeInTheDocument();
    expect(screen.getByText('Jazz Night')).toBeInTheDocument();
    expect(screen.getByText('CONF-101')).toBeInTheDocument();
    expect(screen.getByText('40 / 100')).toBeInTheDocument();
    expect(screen.getByText('25 / 50')).toBeInTheDocument();

    // Stats: Total events = 2, Upcoming events = 2, Available seats = 65
    expect(screen.getByTestId('stat-total-events')).toHaveTextContent('2');
    expect(screen.getByTestId('stat-upcoming-events')).toHaveTextContent('2');
    expect(screen.getByTestId('stat-available-seats')).toHaveTextContent('65');
  });

  it('creates a new event and handles create API errors', async () => {
    const createdEvent = {
      id: 'evt-3',
      eventCode: 'WORK-303',
      name: 'React Workshop',
      venue: 'Innovation Lab',
      category: 'Workshop',
      eventDateTime: '2027-08-01T10:00:00.000Z',
      ticketPrice: 120,
      totalSeats: 30,
      availableSeats: 30,
      description: 'Hands-on React',
      createdAt: '2026-12-12T00:00:00.000Z',
      updatedAt: '2026-12-12T00:00:00.000Z',
    };

    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(JSON.stringify(sampleEvents), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ error: 'Event code already exists' }), {
          status: 409,
          headers: { 'Content-Type': 'application/json' },
        })
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify(createdEvent), {
          status: 201,
          headers: { 'Content-Type': 'application/json' },
        })
      );

    const user = userEvent.setup();
    renderApp(['/admin']);

    await screen.findByText('TypeScript Summit');

    await user.click(screen.getByRole('button', { name: /\+ create event/i }));

    await user.type(screen.getByLabelText(/event code/i), 'WORK-303');
    await user.type(screen.getByLabelText(/event name/i), 'React Workshop');
    await user.type(screen.getByLabelText(/venue/i), 'Innovation Lab');
    await user.type(screen.getByLabelText(/category/i), 'Workshop');
    await user.type(screen.getByLabelText(/date & time/i), '2027-08-01T10:00');
    await user.type(screen.getByLabelText(/ticket price/i), '120');
    await user.type(screen.getByLabelText(/total seats/i), '30');
    await user.type(screen.getByLabelText(/description/i), 'Hands-on React');

    // First submit triggers 409 error
    await user.click(screen.getByRole('button', { name: /save event/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Event code already exists');

    // Second submit succeeds
    await user.click(screen.getByRole('button', { name: /save event/i }));

    expect(await screen.findByText('React Workshop')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenLastCalledWith(
      '/api/events',
      expect.objectContaining({ method: 'POST' })
    );
  });

  it('edits an existing event and displays validation errors on failure', async () => {
    const updatedEvent = {
      ...sampleEvents[0],
      name: 'TypeScript Summit Pro',
      ticketPrice: 95,
    };

    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(JSON.stringify(sampleEvents), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ error: 'totalSeats cannot be less than already booked seats' }),
          { status: 409, headers: { 'Content-Type': 'application/json' } }
        )
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify(updatedEvent), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      );

    const user = userEvent.setup();
    renderApp(['/admin']);

    await screen.findByText('TypeScript Summit');

    await user.click(screen.getAllByRole('button', { name: /^edit$/i })[0]);

    const nameInput = screen.getByLabelText(/event name/i);
    expect(nameInput).toHaveValue('TypeScript Summit');

    await user.clear(nameInput);
    await user.type(nameInput, 'TypeScript Summit Pro');
    await user.click(screen.getByRole('button', { name: /update event/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'totalSeats cannot be less than already booked seats'
    );

    await user.click(screen.getByRole('button', { name: /update event/i }));
    expect(await screen.findByText('TypeScript Summit Pro')).toBeInTheDocument();
  });

  it('confirms deletion, handles 409 blocked deletion, and deletes eligible events', async () => {
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(JSON.stringify(sampleEvents), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ error: 'Cannot delete event with confirmed bookings' }), {
          status: 409,
          headers: { 'Content-Type': 'application/json' },
        })
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ message: 'Event deleted successfully' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      );

    const user = userEvent.setup();
    renderApp(['/admin']);

    await screen.findByText('TypeScript Summit');

    // First event blocked by 409
    await user.click(screen.getAllByRole('button', { name: /^delete$/i })[0]);
    await user.click(screen.getByRole('button', { name: /confirm delete/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Cannot delete event with confirmed bookings'
    );
    expect(screen.getByText('TypeScript Summit')).toBeInTheDocument();

    // Second event deleted cleanly
    await user.click(screen.getAllByRole('button', { name: /^delete$/i })[1]);
    await user.click(screen.getByRole('button', { name: /confirm delete/i }));

    await waitFor(() => {
      expect(screen.queryByText('Jazz Night')).not.toBeInTheDocument();
    });
  });

  it('adds seats with positive integer validation and updates seat counts', async () => {
    const updatedAfterAdd = {
      ...sampleEvents[0],
      totalSeats: 120,
      availableSeats: 60,
    };

    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(JSON.stringify(sampleEvents), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify(updatedAfterAdd), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      );

    const user = userEvent.setup();
    renderApp(['/admin']);

    await screen.findByText('TypeScript Summit');

    await user.click(screen.getAllByRole('button', { name: /add seats/i })[0]);

    const seatsInput = screen.getByLabelText(/additional seats/i);
    await user.clear(seatsInput);
    await user.type(seatsInput, '0');
    await user.click(screen.getByRole('button', { name: /confirm add seats/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/positive whole number/i);

    await user.clear(seatsInput);
    await user.type(seatsInput, '20');
    await user.click(screen.getByRole('button', { name: /confirm add seats/i }));

    expect(await screen.findByText('60 / 120')).toBeInTheDocument();
  });

  it('prevents USER role from accessing /admin and handles 401/403 API errors', async () => {
    seedUser('USER');
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify([]), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );

    renderApp(['/admin']);
    expect(screen.getByRole('heading', { name: /upcoming events/i })).toBeInTheDocument();
    expect(screen.queryByTestId('stat-total-events')).not.toBeInTheDocument();
    await screen.findByText(/no events found/i);

    // 401 on admin load clears session and redirects to /login
    localStorage.clear();
    seedUser('ADMIN');
    vi.restoreAllMocks();
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ error: 'Invalid or expired authentication token' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      })
    );

    renderApp(['/admin']);
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /sign in/i })).toBeInTheDocument();
    });
  });

  it('displays 403 Forbidden error cleanly on admin mutation', async () => {
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(JSON.stringify(sampleEvents), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ error: 'Insufficient permissions' }), {
          status: 403,
          headers: { 'Content-Type': 'application/json' },
        })
      );

    const user = userEvent.setup();
    renderApp(['/admin']);

    await screen.findByText('TypeScript Summit');
    await user.click(screen.getAllByRole('button', { name: /^delete$/i })[0]);
    await user.click(screen.getByRole('button', { name: /confirm delete/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Insufficient permissions');
  });
});
