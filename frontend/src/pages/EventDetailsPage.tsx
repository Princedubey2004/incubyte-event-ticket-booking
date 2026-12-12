import { FormEvent, useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { ApiError } from '../api/client';
import { bookEvent, fetchUpcomingEvents } from '../api/eventsApi';
import { useAuth } from '../context/AuthContext';
import { BookingItem, EventItem } from '../types/events';

export function EventDetailsPage() {
  const { id } = useParams<{ id: string }>();
  const location = useLocation();
  const stateEvent = (location.state as { event?: EventItem } | null)?.event;
  const { token, logout } = useAuth();

  const [event, setEvent] = useState<EventItem | null>(stateEvent ?? null);
  const [loading, setLoading] = useState(!stateEvent);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [ticketCountInput, setTicketCountInput] = useState<string>('1');
  const [submitting, setSubmitting] = useState(false);
  const [bookingError, setBookingError] = useState<string | null>(null);
  const [confirmedBooking, setConfirmedBooking] = useState<BookingItem | null>(null);

  useEffect(() => {
    if (stateEvent && stateEvent.id === id) {
      setEvent(stateEvent);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setLoadError(null);

    fetchUpcomingEvents(token, logout)
      .then((events) => {
        if (cancelled) return;
        const found = events.find((e) => e.id === id) ?? null;
        setEvent(found);
      })
      .catch((err) => {
        if (cancelled) return;
        setLoadError(err instanceof ApiError ? err.message : 'Failed to load event details.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [id, stateEvent, token, logout]);

  if (loading) {
    return (
      <section className="max-w-3xl mx-auto px-4 sm:px-6 py-10 text-sm text-slate-600">
        Loading event details...
      </section>
    );
  }

  if (loadError) {
    return (
      <section className="max-w-3xl mx-auto px-4 sm:px-6 py-10">
        <div role="alert" className="rounded-lg bg-rose-50 border border-rose-200 p-4 text-sm text-rose-700">
          {loadError}
        </div>
        <Link to="/events" className="mt-4 inline-block text-sm font-medium text-indigo-600">
          &larr; Back to events
        </Link>
      </section>
    );
  }

  if (!event) {
    return (
      <section className="max-w-3xl mx-auto px-4 sm:px-6 py-10">
        <h1 className="text-xl font-bold text-slate-900">Event not found</h1>
        <p className="mt-2 text-sm text-slate-600">
          This event may have already passed or been removed.
        </p>
        <Link to="/events" className="mt-4 inline-block text-sm font-medium text-indigo-600">
          &larr; Back to events
        </Link>
      </section>
    );
  }

  const isPast = new Date(event.eventDateTime) <= new Date();
  const isSoldOut = event.availableSeats <= 0;
  const parsedCount = Number(ticketCountInput);
  const validTicketCount = Number.isInteger(parsedCount) && parsedCount > 0 ? parsedCount : 0;
  const bookingDisabled = isPast || isSoldOut || submitting || validTicketCount === 0;
  const estimatedTotal = event.ticketPrice * validTicketCount;

  const handleBook = async (e: FormEvent) => {
    e.preventDefault();
    if (validTicketCount <= 0) return;
    setBookingError(null);
    setConfirmedBooking(null);
    setSubmitting(true);

    try {
      const booking = await bookEvent(event.id, validTicketCount, token, logout);
      setConfirmedBooking(booking);
      setEvent((prev) =>
        prev ? { ...prev, availableSeats: Math.max(0, prev.availableSeats - booking.ticketCount) } : prev
      );
    } catch (err) {
      setBookingError(err instanceof ApiError ? err.message : 'Unable to complete booking.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="max-w-3xl mx-auto px-4 sm:px-6 py-8">
      <Link to="/events" className="text-sm font-medium text-indigo-600 hover:text-indigo-700">
        &larr; Back to events
      </Link>

      <div className="mt-4 bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-indigo-50 text-indigo-700">
            {event.category}
          </span>
          <span className="text-xs font-mono text-slate-500">{event.eventCode}</span>
        </div>

        <h1 className="mt-3 text-2xl sm:text-3xl font-bold text-slate-900">{event.name}</h1>
        <p className="mt-2 text-sm text-slate-600">
          <span className="font-medium text-slate-800">{event.venue}</span> &middot;{' '}
          {new Date(event.eventDateTime).toLocaleString()}
        </p>

        {event.description && (
          <p className="mt-4 text-sm text-slate-700 leading-relaxed">{event.description}</p>
        )}

        <div className="mt-6 grid grid-cols-2 gap-4 rounded-xl bg-slate-50 border border-slate-200 p-4">
          <div>
            <p className="text-xs font-medium text-slate-500">Ticket price</p>
            <p className="mt-0.5 text-lg font-bold text-slate-900">
              ${event.ticketPrice.toFixed(2)}
            </p>
          </div>
          <div>
            <p className="text-xs font-medium text-slate-500">Availability</p>
            <p
              className={`mt-0.5 text-lg font-bold ${
                isSoldOut ? 'text-rose-600' : 'text-emerald-700'
              }`}
            >
              {isSoldOut ? 'Sold out' : `${event.availableSeats} / ${event.totalSeats} seats`}
            </p>
          </div>
        </div>

        {bookingError && (
          <div
            role="alert"
            className="mt-5 rounded-lg bg-rose-50 border border-rose-200 px-4 py-3 text-sm text-rose-700"
          >
            {bookingError}
          </div>
        )}

        {confirmedBooking && (
          <div className="mt-5 rounded-lg bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm text-emerald-800">
            <p className="font-semibold">Booking confirmed!</p>
            <p className="mt-1">
              Reserved {confirmedBooking.ticketCount} ticket(s) for $
              {confirmedBooking.totalPrice.toFixed(2)}.{' '}
              <Link to="/bookings" className="underline font-semibold">
                View My Bookings
              </Link>
            </p>
          </div>
        )}

        <form onSubmit={handleBook} className="mt-6 space-y-4">
          <div>
            <label htmlFor="ticket-count" className="block text-sm font-medium text-slate-700">
              Number of tickets
            </label>
            <input
              id="ticket-count"
              type="number"
              min={1}
              max={Math.max(1, event.availableSeats)}
              disabled={isPast || isSoldOut || submitting}
              value={ticketCountInput}
              onChange={(e) => setTicketCountInput(e.target.value)}
              className="mt-1 block w-36 rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 disabled:bg-slate-100"
            />
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-slate-100">
            <div>
              <p className="text-xs text-slate-500">Estimated total</p>
              <p className="text-xl font-bold text-slate-900">${estimatedTotal.toFixed(2)}</p>
            </div>

            <button
              type="submit"
              disabled={bookingDisabled}
              className="px-5 py-2.5 rounded-lg bg-indigo-600 text-sm font-semibold text-white hover:bg-indigo-700 disabled:bg-slate-300 disabled:cursor-not-allowed transition-colors"
            >
              {isPast
                ? 'Event Passed'
                : isSoldOut
                  ? 'Sold Out'
                  : submitting
                    ? 'Booking...'
                    : 'Confirm Booking'}
            </button>
          </div>
        </form>
      </div>
    </section>
  );
}
