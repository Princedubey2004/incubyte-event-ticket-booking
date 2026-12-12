import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../App';
import { AuthProvider } from '../context/AuthContext';

function createValidToken(): string {
  const header = btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = btoa(
    JSON.stringify({
      userId: 'user-1',
      email: 'alice@example.com',
      role: 'USER',
      exp: Math.floor(Date.now() / 1000) + 3600,
    })
  );
  return `${header}.${payload}.signature`;
}

function seedAuthenticatedUser() {
  localStorage.setItem('auth_token', createValidToken());
  localStorage.setItem(
    'auth_user',
    JSON.stringify({
      id: 'user-1',
      name: 'Alice',
      email: 'alice@example.com',
      role: 'USER',
      createdAt: new Date().toISOString(),
    })
  );
}

function renderApp(initialEntries: string[]) {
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
    name: 'Jazz Under Stars',
    venue: 'City Park',
    category: 'Concert',
    eventDateTime: '2027-06-15T20:00:00.000Z',
    ticketPrice: 50,
    totalSeats: 50,
    availableSeats: 0,
    description: 'Evening jazz concert.',
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
  },
];

describe('Phase 7B — User Event & Booking Experience', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
    seedAuthenticatedUser();
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('shows loading state and renders upcoming events with details', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify(sampleEvents), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );

    renderApp(['/events']);

    expect(screen.getByText(/loading events/i)).toBeInTheDocument();

    expect(await screen.findByText('TypeScript Summit')).toBeInTheDocument();
    expect(screen.getByText('Tech Arena')).toBeInTheDocument();
    expect(screen.getByText('Conference')).toBeInTheDocument();
    expect(screen.getByText(/40 seats available/i)).toBeInTheDocument();
    expect(screen.getByText('Jazz Under Stars')).toBeInTheDocument();
    expect(screen.getByText(/sold out/i)).toBeInTheDocument();
  });

  it('shows empty state when no upcoming events exist', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify([]), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );

    renderApp(['/events']);

    expect(await screen.findByText(/no events found/i)).toBeInTheDocument();
  });

  it('supports combined search filters and clearing filters', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(JSON.stringify(sampleEvents), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify([sampleEvents[0]]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify(sampleEvents), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      );

    const user = userEvent.setup();
    renderApp(['/events']);

    await screen.findByText('TypeScript Summit');

    await user.type(screen.getByLabelText(/event name/i), 'TypeScript');
    await user.type(screen.getByLabelText(/venue/i), 'Tech');
    await user.type(screen.getByLabelText(/category/i), 'Conference');
    await user.type(screen.getByLabelText(/min price/i), '50');
    await user.type(screen.getByLabelText(/max price/i), '100');
    await user.click(screen.getByRole('button', { name: /search/i }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining('/api/events/search?'),
        expect.any(Object)
      );
    });

    const searchUrl = fetchMock.mock.calls[1][0] as string;
    expect(searchUrl).toContain('name=TypeScript');
    expect(searchUrl).toContain('venue=Tech');
    expect(searchUrl).toContain('category=Conference');
    expect(searchUrl).toContain('minPrice=50');
    expect(searchUrl).toContain('maxPrice=100');

    expect(screen.queryByText('Jazz Under Stars')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /clear filters/i }));

    expect(await screen.findByText('Jazz Under Stars')).toBeInTheDocument();
  });

  it('navigates to event details, displays estimated total, and books tickets', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(JSON.stringify(sampleEvents), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            id: 'bk-1',
            userId: 'user-1',
            eventId: 'evt-1',
            ticketCount: 2,
            unitPriceAtBooking: 75,
            totalPrice: 150,
            bookedAt: '2026-12-12T10:00:00.000Z',
            status: 'CONFIRMED',
            cancelledAt: null,
          }),
          { status: 201, headers: { 'Content-Type': 'application/json' } }
        )
      );

    const user = userEvent.setup();
    renderApp(['/events']);

    await screen.findByText('TypeScript Summit');
    await user.click(screen.getAllByRole('link', { name: /view & book/i })[0]);

    expect(await screen.findByRole('heading', { name: 'TypeScript Summit' })).toBeInTheDocument();

    const qtyInput = screen.getByLabelText(/number of tickets/i);
    await user.clear(qtyInput);
    await user.type(qtyInput, '2');

    expect(screen.getByText(/\$150\.00/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /confirm booking/i }));

    expect(await screen.findByText(/booking confirmed/i)).toBeInTheDocument();
    expect(fetchMock).toHaveBeenLastCalledWith(
      '/api/events/evt-1/book',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ ticketCount: 2 }),
      })
    );
  });

  it('displays booking error when backend rejects booking (e.g., insufficient seats)', async () => {
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(JSON.stringify(sampleEvents), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ error: 'Insufficient available seats' }), {
          status: 409,
          headers: { 'Content-Type': 'application/json' },
        })
      );

    const user = userEvent.setup();
    renderApp(['/events/evt-1']);

    await screen.findByRole('heading', { name: 'TypeScript Summit' });
    await user.click(screen.getByRole('button', { name: /confirm booking/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Insufficient available seats');
  });

  it('disables booking on sold-out events', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify(sampleEvents), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );

    renderApp(['/events/evt-2']);

    await screen.findByRole('heading', { name: 'Jazz Under Stars' });
    expect(screen.getByRole('button', { name: /sold out/i })).toBeDisabled();
  });

  it('renders My Bookings and cancels an eligible CONFIRMED booking', async () => {
    const bookingsPayload = [
      {
        id: 'bk-1',
        userId: 'user-1',
        eventId: 'evt-1',
        ticketCount: 2,
        unitPriceAtBooking: 75,
        totalPrice: 150,
        bookedAt: '2026-12-12T10:00:00.000Z',
        status: 'CONFIRMED',
        cancelledAt: null,
        event: {
          id: 'evt-1',
          eventCode: 'CONF-101',
          name: 'TypeScript Summit',
          venue: 'Tech Arena',
          category: 'Conference',
          eventDateTime: '2027-05-10T18:00:00.000Z',
          ticketPrice: 75,
        },
      },
    ];

    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(JSON.stringify(bookingsPayload), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            ...bookingsPayload[0],
            status: 'CANCELLED',
            cancelledAt: '2026-12-12T12:00:00.000Z',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      );

    const user = userEvent.setup();
    renderApp(['/bookings']);

    expect(await screen.findByText('TypeScript Summit')).toBeInTheDocument();
    expect(screen.getByText(/\$150\.00/)).toBeInTheDocument();
    expect(screen.getByText('CONFIRMED')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /cancel booking/i }));
    await user.click(screen.getByRole('button', { name: /confirm cancel/i }));

    expect(await screen.findByText('CANCELLED')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /cancel booking/i })).not.toBeInTheDocument();
  });

  it('logs out and redirects to /login on 401 unauthorized API response', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ error: 'Invalid or expired authentication token' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      })
    );

    renderApp(['/events']);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /sign in/i })).toBeInTheDocument();
    });
    expect(localStorage.getItem('auth_token')).toBeNull();
  });
});
