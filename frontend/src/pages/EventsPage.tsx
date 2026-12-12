import { FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ApiError } from '../api/client';
import { fetchUpcomingEvents, searchEvents } from '../api/eventsApi';
import { useAuth } from '../context/AuthContext';
import { EventItem, EventSearchFilters } from '../types/events';

const EMPTY_FILTERS: EventSearchFilters = {
  name: '',
  venue: '',
  category: '',
  startDate: '',
  endDate: '',
  minPrice: '',
  maxPrice: '',
};

export function EventsPage() {
  const { token, logout } = useAuth();
  const [events, setEvents] = useState<EventItem[]>([]);
  const [filters, setFilters] = useState<EventSearchFilters>(EMPTY_FILTERS);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const requestIdRef = useRef(0);

  const loadUpcoming = useCallback(async () => {
    const reqId = ++requestIdRef.current;
    setLoading(true);
    setError(null);
    try {
      const data = await fetchUpcomingEvents(token, logout);
      if (reqId === requestIdRef.current) {
        setEvents(data);
      }
    } catch (err) {
      if (reqId === requestIdRef.current) {
        setError(err instanceof ApiError ? err.message : 'Failed to load upcoming events.');
      }
    } finally {
      if (reqId === requestIdRef.current) {
        setLoading(false);
      }
    }
  }, [token, logout]);

  useEffect(() => {
    loadUpcoming();
  }, [loadUpcoming]);

  const handleSearch = async (e: FormEvent) => {
    e.preventDefault();
    const reqId = ++requestIdRef.current;
    setLoading(true);
    setError(null);
    try {
      const data = await searchEvents(filters, token, logout);
      if (reqId === requestIdRef.current) {
        setEvents(data);
      }
    } catch (err) {
      if (reqId === requestIdRef.current) {
        setError(err instanceof ApiError ? err.message : 'Failed to search events.');
      }
    } finally {
      if (reqId === requestIdRef.current) {
        setLoading(false);
      }
    }
  };

  const handleClear = () => {
    setFilters(EMPTY_FILTERS);
    loadUpcoming();
  };

  return (
    <section className="max-w-6xl mx-auto px-4 sm:px-6 py-8">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Upcoming Events</h1>
          <p className="mt-1 text-sm text-slate-600">
            Browse upcoming events, filter by category or price, and book your tickets.
          </p>
        </div>
      </div>

      <form
        onSubmit={handleSearch}
        className="mt-6 bg-white rounded-2xl border border-slate-200 shadow-sm p-4 sm:p-5"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label htmlFor="search-name" className="block text-xs font-medium text-slate-700">
              Event name
            </label>
            <input
              id="search-name"
              type="text"
              value={filters.name ?? ''}
              onChange={(e) => setFilters((f) => ({ ...f, name: e.target.value }))}
              placeholder="e.g. Summit"
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          <div>
            <label htmlFor="search-venue" className="block text-xs font-medium text-slate-700">
              Venue
            </label>
            <input
              id="search-venue"
              type="text"
              value={filters.venue ?? ''}
              onChange={(e) => setFilters((f) => ({ ...f, venue: e.target.value }))}
              placeholder="e.g. City Arena"
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          <div>
            <label htmlFor="search-category" className="block text-xs font-medium text-slate-700">
              Category
            </label>
            <input
              id="search-category"
              type="text"
              value={filters.category ?? ''}
              onChange={(e) => setFilters((f) => ({ ...f, category: e.target.value }))}
              placeholder="e.g. Concert"
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label htmlFor="search-min-price" className="block text-xs font-medium text-slate-700">
                Min price ($)
              </label>
              <input
                id="search-min-price"
                type="number"
                min="0"
                step="0.01"
                value={filters.minPrice ?? ''}
                onChange={(e) => setFilters((f) => ({ ...f, minPrice: e.target.value }))}
                placeholder="0"
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>
            <div>
              <label htmlFor="search-max-price" className="block text-xs font-medium text-slate-700">
                Max price ($)
              </label>
              <input
                id="search-max-price"
                type="number"
                min="0"
                step="0.01"
                value={filters.maxPrice ?? ''}
                onChange={(e) => setFilters((f) => ({ ...f, maxPrice: e.target.value }))}
                placeholder="500"
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>
          </div>

          <div>
            <label htmlFor="search-start-date" className="block text-xs font-medium text-slate-700">
              Start date
            </label>
            <input
              id="search-start-date"
              type="date"
              value={filters.startDate ?? ''}
              onChange={(e) => setFilters((f) => ({ ...f, startDate: e.target.value }))}
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          <div>
            <label htmlFor="search-end-date" className="block text-xs font-medium text-slate-700">
              End date
            </label>
            <input
              id="search-end-date"
              type="date"
              value={filters.endDate ?? ''}
              onChange={(e) => setFilters((f) => ({ ...f, endDate: e.target.value }))}
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          <div className="sm:col-span-2 flex items-end gap-3">
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-indigo-600 text-sm font-semibold text-white hover:bg-indigo-700 transition-colors"
            >
              Search
            </button>
            <button
              type="button"
              onClick={handleClear}
              className="px-4 py-2 rounded-lg border border-slate-300 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors"
            >
              Clear filters
            </button>
          </div>
        </div>
      </form>

      {error && (
        <div
          role="alert"
          className="mt-6 rounded-lg bg-rose-50 border border-rose-200 px-4 py-3 text-sm text-rose-700"
        >
          {error}
        </div>
      )}

      {loading ? (
        <div className="mt-10 text-center text-sm text-slate-600">Loading events...</div>
      ) : events.length === 0 ? (
        <div className="mt-10 bg-white rounded-2xl border border-slate-200 p-8 text-center">
          <p className="text-base font-medium text-slate-900">No events found</p>
          <p className="mt-1 text-sm text-slate-600">
            Try adjusting your search filters or check back later for new events.
          </p>
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {events.map((event) => {
            const isSoldOut = event.availableSeats <= 0;
            return (
              <article
                key={event.id}
                className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-indigo-50 text-indigo-700">
                      {event.category}
                    </span>
                    <span className="text-xs font-mono text-slate-500">{event.eventCode}</span>
                  </div>

                  <h2 className="mt-3 text-lg font-bold text-slate-900">{event.name}</h2>
                  <p className="mt-1 text-sm text-slate-600">{event.venue}</p>
                  <p className="mt-1 text-xs text-slate-500">
                    {new Date(event.eventDateTime).toLocaleString()}
                  </p>
                </div>

                <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-lg font-bold text-slate-900">
                      ${event.ticketPrice.toFixed(2)}
                    </p>
                    <p
                      className={`text-xs font-medium ${
                        isSoldOut ? 'text-rose-600' : 'text-emerald-700'
                      }`}
                    >
                      {isSoldOut ? 'Sold out' : `${event.availableSeats} seats available`}
                    </p>
                  </div>

                  <Link
                    to={`/events/${event.id}`}
                    state={{ event }}
                    className="px-3.5 py-2 rounded-lg bg-indigo-600 text-xs font-semibold text-white hover:bg-indigo-700 transition-colors"
                  >
                    View &amp; Book
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
