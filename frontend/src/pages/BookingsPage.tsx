import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ApiError } from '../api/client';
import { cancelBooking, fetchMyBookings } from '../api/eventsApi';
import { useAuth } from '../context/AuthContext';
import { BookingWithEvent } from '../types/events';

export function BookingsPage() {
  const { token, logout } = useAuth();
  const [bookings, setBookings] = useState<BookingWithEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  const loadBookings = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchMyBookings(token, logout);
      setBookings(data);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load your bookings.');
    } finally {
      setLoading(false);
    }
  }, [token, logout]);

  useEffect(() => {
    loadBookings();
  }, [loadBookings]);

  const handleConfirmCancel = async (bookingId: string) => {
    setCancellingId(bookingId);
    setError(null);
    try {
      const updated = await cancelBooking(bookingId, token, logout);
      setBookings((prev) =>
        prev.map((b) =>
          b.id === bookingId
            ? { ...b, status: updated.status, cancelledAt: updated.cancelledAt }
            : b
        )
      );
      setConfirmingId(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to cancel booking.');
    } finally {
      setCancellingId(null);
    }
  };

  return (
    <section className="max-w-5xl mx-auto px-4 sm:px-6 py-8">
      <h1 className="text-2xl font-bold text-slate-900">My Bookings</h1>
      <p className="mt-1 text-sm text-slate-600">
        View your ticket bookings, historical pricing, and cancel upcoming reservations.
      </p>

      {error && (
        <div
          role="alert"
          className="mt-6 rounded-lg bg-rose-50 border border-rose-200 px-4 py-3 text-sm text-rose-700"
        >
          {error}
        </div>
      )}

      {loading ? (
        <div className="mt-10 text-center text-sm text-slate-600">Loading bookings...</div>
      ) : bookings.length === 0 ? (
        <div className="mt-10 bg-white rounded-2xl border border-slate-200 p-8 text-center">
          <p className="text-base font-medium text-slate-900">You have no bookings yet</p>
          <Link
            to="/events"
            className="mt-3 inline-block text-sm font-semibold text-indigo-600 hover:text-indigo-700"
          >
            Browse upcoming events &rarr;
          </Link>
        </div>
      ) : (
        <div className="mt-6 space-y-4">
          {bookings.map((booking) => {
            const isConfirmed = booking.status === 'CONFIRMED';
            const isFutureEvent = new Date(booking.event.eventDateTime) > new Date();
            const canCancel = isConfirmed && isFutureEvent;

            return (
              <article
                key={booking.id}
                className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                        isConfirmed
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {booking.status}
                    </span>
                    <span className="text-xs font-mono text-slate-500">
                      {booking.event.eventCode}
                    </span>
                  </div>

                  <h2 className="mt-2 text-lg font-bold text-slate-900">{booking.event.name}</h2>
                  <p className="text-sm text-slate-600">
                    {booking.event.venue} &middot;{' '}
                    {new Date(booking.event.eventDateTime).toLocaleString()}
                  </p>
                  <p className="mt-2 text-xs text-slate-500">
                    Booked on {new Date(booking.bookedAt).toLocaleString()} &middot;{' '}
                    {booking.ticketCount} ticket(s) &times; $
                    {booking.unitPriceAtBooking.toFixed(2)}
                  </p>
                </div>

                <div className="flex flex-col sm:items-end gap-3">
                  <p className="text-xl font-bold text-slate-900">
                    ${booking.totalPrice.toFixed(2)}
                  </p>

                  {canCancel && (
                    <div className="flex items-center gap-2">
                      {confirmingId === booking.id ? (
                        <>
                          <button
                            type="button"
                            disabled={cancellingId === booking.id}
                            onClick={() => handleConfirmCancel(booking.id)}
                            className="px-3 py-1.5 rounded-lg bg-rose-600 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60 transition-colors"
                          >
                            {cancellingId === booking.id ? 'Cancelling...' : 'Confirm cancel'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmingId(null)}
                            className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
                          >
                            Keep booking
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmingId(booking.id)}
                          className="px-3.5 py-1.5 rounded-lg border border-rose-200 text-xs font-semibold text-rose-600 hover:bg-rose-50 transition-colors"
                        >
                          Cancel booking
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
