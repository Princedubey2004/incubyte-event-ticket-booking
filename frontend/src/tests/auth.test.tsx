import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../App';
import { AuthProvider } from '../context/AuthContext';

function createJwtWithExp(expOffsetSeconds: number): string {
  const header = btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = btoa(
    JSON.stringify({
      userId: 'user-1',
      email: 'alice@example.com',
      role: 'USER',
      exp: Math.floor(Date.now() / 1000) + expOffsetSeconds,
    })
  );
  return `${header}.${payload}.signature`;
}

function renderWithRouter(initialEntries: string[] = ['/login']) {
  return render(
    <MemoryRouter initialEntries={initialEntries}>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </MemoryRouter>
  );
}

describe('Phase 7A — Authentication UI', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('redirects unauthenticated users from protected routes to /login', () => {
    renderWithRouter(['/events']);
    expect(screen.getByRole('heading', { name: /sign in/i })).toBeInTheDocument();

    renderWithRouter(['/admin']);
    expect(screen.getAllByRole('heading', { name: /sign in/i }).length).toBeGreaterThan(0);
  });

  it('allows a user to register, stores JWT, navigates to /events, and hides admin link', async () => {
    const token = createJwtWithExp(3600);
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          token,
          user: {
            id: 'user-1',
            name: 'Alice',
            email: 'alice@example.com',
            role: 'USER',
            createdAt: new Date().toISOString(),
          },
        }),
        { status: 201, headers: { 'Content-Type': 'application/json' } }
      )
    );

    const user = userEvent.setup();
    renderWithRouter(['/register']);

    await user.type(screen.getByLabelText(/full name/i), 'Alice');
    await user.type(screen.getByLabelText(/email/i), 'alice@example.com');
    await user.type(screen.getByLabelText(/password/i), 'Password123');
    await user.click(screen.getByRole('button', { name: /create account/i }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /upcoming events/i })).toBeInTheDocument();
    });

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/auth/register',
      expect.objectContaining({ method: 'POST' })
    );
    expect(localStorage.getItem('auth_token')).toBe(token);
    expect(screen.getByRole('link', { name: /my bookings/i })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /admin/i })).not.toBeInTheDocument();
  });

  it('displays API error message on registration failure', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ error: 'Email is already registered' }), {
        status: 409,
        headers: { 'Content-Type': 'application/json' },
      })
    );

    const user = userEvent.setup();
    renderWithRouter(['/register']);

    await user.type(screen.getByLabelText(/full name/i), 'Alice');
    await user.type(screen.getByLabelText(/email/i), 'alice@example.com');
    await user.type(screen.getByLabelText(/password/i), 'Password123');
    await user.click(screen.getByRole('button', { name: /create account/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Email is already registered');
  });

  it('logs in ADMIN user, shows Admin Dashboard nav link, and allows logout', async () => {
    const token = createJwtWithExp(3600);
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          token,
          user: {
            id: 'admin-1',
            name: 'Admin User',
            email: 'admin@example.com',
            role: 'ADMIN',
            createdAt: new Date().toISOString(),
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    const user = userEvent.setup();
    renderWithRouter(['/login']);

    await user.type(screen.getByLabelText(/email/i), 'admin@example.com');
    await user.type(screen.getByLabelText(/password/i), 'Password123');
    await user.click(screen.getByRole('button', { name: /sign in/i }));

    await waitFor(() => {
      expect(screen.getByRole('link', { name: /admin dashboard/i })).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /logout/i }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /sign in/i })).toBeInTheDocument();
    });
    expect(localStorage.getItem('auth_token')).toBeNull();
  });

  it('displays API error message on invalid login credentials', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ error: 'Invalid email or password' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      })
    );

    const user = userEvent.setup();
    renderWithRouter(['/login']);

    await user.type(screen.getByLabelText(/email/i), 'alice@example.com');
    await user.type(screen.getByLabelText(/password/i), 'WrongPass1');
    await user.click(screen.getByRole('button', { name: /sign in/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid email or password');
  });

  it('prevents USER role from accessing /admin route', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify([]), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );

    const token = createJwtWithExp(3600);
    localStorage.setItem('auth_token', token);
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

    renderWithRouter(['/admin']);
    expect(screen.getByRole('heading', { name: /upcoming events/i })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /admin dashboard/i })).not.toBeInTheDocument();
    expect(await screen.findByText(/no events found/i)).toBeInTheDocument();
  });

  it('clears expired JWT from localStorage and redirects to /login', () => {
    const expiredToken = createJwtWithExp(-60);
    localStorage.setItem('auth_token', expiredToken);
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

    renderWithRouter(['/events']);
    expect(screen.getByRole('heading', { name: /sign in/i })).toBeInTheDocument();
    expect(localStorage.getItem('auth_token')).toBeNull();
  });
});
