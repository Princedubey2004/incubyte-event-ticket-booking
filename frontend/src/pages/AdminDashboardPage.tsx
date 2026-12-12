import { FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import { ApiError } from '../api/client';
import {
  addEventSeats,
  createEvent,
  deleteEvent,
  fetchUpcomingEvents,
  updateEvent,
} from '../api/eventsApi';
import { useAuth } from '../context/AuthContext';
import { EventItem } from '../types/events';

interface EventFormState {
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  eventDateTime: string;
  ticketPrice: string;
  totalSeats: string;
  description: string;
}

const EMPTY_FORM: EventFormState = {
  eventCode: '',
  name: '',
  venue: '',
  category: '',
  eventDateTime: '',
  ticketPrice: '',
  totalSeats: '',
  description: '',
};

function toDateTimeLocal(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

export function AdminDashboardPage() {
  const { token, logout } = useAuth();

  const [events, setEvents] = useState<EventItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [formMode, setFormMode] = useState<'closed' | 'create' | 'edit'>('closed');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<EventFormState>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [deletingEvent, setDeletingEvent] = useState<EventItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [addSeatsEvent, setAddSeatsEvent] = useState<EventItem | null>(null);
  const [additionalSeatsInput, setAdditionalSeatsInput] = useState('10');
  const [addSeatsError, setAddSeatsError] = useState<string | null>(null);
  const [addingSeats, setAddingSeats] = useState(false);
  const requestIdRef = useRef(0);

  const loadEvents = useCallback(async () => {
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
        setError(err instanceof ApiError ? err.message : 'Failed to load events.');
      }
    } finally {
      if (reqId === requestIdRef.current) {
        setLoading(false);
      }
    }
  }, [token, logout]);

  useEffect(() => {
    loadEvents();
  }, [loadEvents]);

  const totalEvents = events.length;
  const upcomingEvents = events.filter((e) => new Date(e.eventDateTime) > new Date()).length;
  const totalAvailableSeats = events.reduce((sum, e) => sum + e.availableSeats, 0);

  const openCreate = () => {
    setFormMode('create');
    setEditingId(null);
    setForm(EMPTY_FORM);
    setFormError(null);
  };

  const openEdit = (event: EventItem) => {
    setFormMode('edit');
    setEditingId(event.id);
    setForm({
      eventCode: event.eventCode,
      name: event.name,
      venue: event.venue,
      category: event.category,
      eventDateTime: toDateTimeLocal(event.eventDateTime),
      ticketPrice: String(event.ticketPrice),
      totalSeats: String(event.totalSeats),
      description: event.description ?? '',
    });
    setFormError(null);
  };

  const handleFormSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSubmitting(true);

    try {
      const isoDate = new Date(form.eventDateTime).toISOString();
      const ticketPrice = Number(form.ticketPrice);
      const totalSeats = Number(form.totalSeats);

      if (formMode === 'create') {
        const created = await createEvent(
          {
            eventCode: form.eventCode.trim(),
            name: form.name.trim(),
            venue: form.venue.trim(),
            category: form.category.trim(),
            eventDateTime: isoDate,
            ticketPrice,
            totalSeats,
            description: form.description.trim() || undefined,
          },
          token,
          logout
        );
        setEvents((prev) => [...prev, created]);
      } else if (formMode === 'edit' && editingId) {
        const updated = await updateEvent(
          editingId,
          {
            name: form.name.trim(),
            venue: form.venue.trim(),
            category: form.category.trim(),
            eventDateTime: isoDate,
            ticketPrice,
            totalSeats,
            description: form.description.trim() || null,
          },
          token,
          logout
        );
        setEvents((prev) => prev.map((ev) => (ev.id === editingId ? updated : ev)));
      }

      setFormMode('closed');
      setEditingId(null);
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Unable to save event.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingEvent) return;
    setDeleting(true);
    setError(null);
    try {
      await deleteEvent(deletingEvent.id, token, logout);
      setEvents((prev) => prev.filter((e) => e.id !== deletingEvent.id));
      setDeletingEvent(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to delete event.');
      setDeletingEvent(null);
    } finally {
      setDeleting(false);
    }
  };

  const handleAddSeatsSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!addSeatsEvent) return;
    setAddSeatsError(null);

    const parsed = Number(additionalSeatsInput);
    if (!Number.isInteger(parsed) || parsed <= 0) {
      setAddSeatsError('additionalSeats must be a positive whole number');
      return;
    }

    setAddingSeats(true);
    try {
      const updated = await addEventSeats(addSeatsEvent.id, parsed, token, logout);
      setEvents((prev) => prev.map((ev) => (ev.id === addSeatsEvent.id ? updated : ev)));
      setAddSeatsEvent(null);
    } catch (err) {
      setAddSeatsError(err instanceof ApiError ? err.message : 'Unable to add seats.');
    } finally {
      setAddingSeats(false);
    }
  };

  return (
    <section className="max-w-6xl mx-auto px-4 sm:px-6 py-8">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Admin Dashboard</h1>
          <p className="mt-1 text-sm text-slate-600">
            Create, edit, delete events, and manage seat capacity.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="self-start sm:self-auto px-4 py-2.5 rounded-lg bg-indigo-600 text-sm font-semibold text-white hover:bg-indigo-700 transition-colors"
        >
          + Create event
        </button>
      </div>

      <div className="mt-6 grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
          <p className="text-xs font-medium text-slate-500">Total events</p>
          <p data-testid="stat-total-events" className="mt-1 text-2xl font-bold text-slate-900">
            {totalEvents}
          </p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
          <p className="text-xs font-medium text-slate-500">Upcoming events</p>
          <p data-testid="stat-upcoming-events" className="mt-1 text-2xl font-bold text-indigo-600">
            {upcomingEvents}
          </p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
          <p className="text-xs font-medium text-slate-500">Available seats</p>
          <p data-testid="stat-available-seats" className="mt-1 text-2xl font-bold text-emerald-700">
            {totalAvailableSeats}
          </p>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="mt-6 rounded-lg bg-rose-50 border border-rose-200 px-4 py-3 text-sm text-rose-700"
        >
          {error}
        </div>
      )}

      {formMode !== 'closed' && (
        <form
          onSubmit={handleFormSubmit}
          className="mt-6 bg-white rounded-2xl border border-slate-200 shadow-sm p-6"
        >
          <h2 className="text-lg font-bold text-slate-900">
            {formMode === 'create' ? 'Create new event' : 'Edit event'}
          </h2>

          {formError && (
            <div
              role="alert"
              className="mt-4 rounded-lg bg-rose-50 border border-rose-200 px-4 py-3 text-sm text-rose-700"
            >
              {formError}
            </div>
          )}

          <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="admin-event-code" className="block text-sm font-medium text-slate-700">
                Event code
              </label>
              <input
                id="admin-event-code"
                type="text"
                required
                disabled={formMode === 'edit'}
                value={form.eventCode}
                onChange={(e) => setForm((f) => ({ ...f, eventCode: e.target.value }))}
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100"
              />
            </div>

            <div>
              <label htmlFor="admin-event-name" className="block text-sm font-medium text-slate-700">
                Event name
              </label>
              <input
                id="admin-event-name"
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label htmlFor="admin-event-venue" className="block text-sm font-medium text-slate-700">
                Venue
              </label>
              <input
                id="admin-event-venue"
                type="text"
                required
                value={form.venue}
                onChange={(e) => setForm((f) => ({ ...f, venue: e.target.value }))}
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label
                htmlFor="admin-event-category"
                className="block text-sm font-medium text-slate-700"
              >
                Category
              </label>
              <input
                id="admin-event-category"
                type="text"
                required
                value={form.category}
                onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label htmlFor="admin-event-date" className="block text-sm font-medium text-slate-700">
                Date &amp; time
              </label>
              <input
                id="admin-event-date"
                type="datetime-local"
                required
                value={form.eventDateTime}
                onChange={(e) => setForm((f) => ({ ...f, eventDateTime: e.target.value }))}
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="admin-event-price"
                  className="block text-sm font-medium text-slate-700"
                >
                  Ticket price ($)
                </label>
                <input
                  id="admin-event-price"
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={form.ticketPrice}
                  onChange={(e) => setForm((f) => ({ ...f, ticketPrice: e.target.value }))}
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label
                  htmlFor="admin-event-seats"
                  className="block text-sm font-medium text-slate-700"
                >
                  Total seats
                </label>
                <input
                  id="admin-event-seats"
                  type="number"
                  min="1"
                  step="1"
                  required
                  value={form.totalSeats}
                  onChange={(e) => setForm((f) => ({ ...f, totalSeats: e.target.value }))}
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="admin-event-desc" className="block text-sm font-medium text-slate-700">
                Description (optional)
              </label>
              <textarea
                id="admin-event-desc"
                rows={2}
                value={form.description}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="mt-5 flex items-center gap-3">
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 rounded-lg bg-indigo-600 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {submitting
                ? 'Saving...'
                : formMode === 'create'
                  ? 'Save event'
                  : 'Update event'}
            </button>
            <button
              type="button"
              onClick={() => setFormMode('closed')}
              className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {addSeatsEvent && (
        <form
          onSubmit={handleAddSeatsSubmit}
          className="mt-6 bg-white rounded-2xl border border-indigo-200 shadow-sm p-5"
        >
          <h2 className="text-base font-bold text-slate-900">
            Add seats to {addSeatsEvent.name} ({addSeatsEvent.eventCode})
          </h2>
          <p className="mt-1 text-xs text-slate-600">
            Current capacity: {addSeatsEvent.availableSeats} available / {addSeatsEvent.totalSeats}{' '}
            total seats
          </p>

          {addSeatsError && (
            <div
              role="alert"
              className="mt-3 rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 text-sm text-rose-700"
            >
              {addSeatsError}
            </div>
          )}

          <div className="mt-4 flex flex-wrap items-end gap-3">
            <div>
              <label htmlFor="additional-seats" className="block text-xs font-medium text-slate-700">
                Additional seats
              </label>
              <input
                id="additional-seats"
                type="number"
                value={additionalSeatsInput}
                onChange={(e) => setAdditionalSeatsInput(e.target.value)}
                className="mt-1 block w-36 rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={addingSeats}
              className="px-4 py-2 rounded-lg bg-indigo-600 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {addingSeats ? 'Adding...' : 'Confirm add seats'}
            </button>
            <button
              type="button"
              onClick={() => setAddSeatsEvent(null)}
              className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {deletingEvent && (
        <div className="mt-6 bg-rose-50 rounded-2xl border border-rose-200 p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <p className="text-sm font-bold text-rose-900">
              Delete {deletingEvent.name} ({deletingEvent.eventCode})?
            </p>
            <p className="text-xs text-rose-700 mt-0.5">
              Events with existing booking history cannot be deleted.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={deleting}
              onClick={handleConfirmDelete}
              className="px-4 py-2 rounded-lg bg-rose-600 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
            >
              {deleting ? 'Deleting...' : 'Confirm delete'}
            </button>
            <button
              type="button"
              onClick={() => setDeletingEvent(null)}
              className="px-4 py-2 rounded-lg bg-white border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {loading ? (
        <div className="mt-10 text-center text-sm text-slate-600">Loading events...</div>
      ) : events.length === 0 ? (
        <div className="mt-8 bg-white rounded-2xl border border-slate-200 p-8 text-center">
          <p className="text-base font-medium text-slate-900">No events found</p>
          <p className="mt-1 text-sm text-slate-600">Create your first event to get started.</p>
        </div>
      ) : (
        <div className="mt-6 bg-white rounded-2xl border border-slate-200 shadow-sm overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead className="bg-slate-50 text-left text-xs font-semibold text-slate-600 uppercase">
              <tr>
                <th className="px-4 py-3">Event</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Venue</th>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Price</th>
                <th className="px-4 py-3">Seats</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {events.map((event) => (
                <tr key={event.id} className="hover:bg-slate-50/60">
                  <td className="px-4 py-3">
                    <p className="font-semibold text-slate-900">{event.name}</p>
                    <p className="text-xs font-mono text-slate-500">{event.eventCode}</p>
                  </td>
                  <td className="px-4 py-3 text-slate-700">{event.category}</td>
                  <td className="px-4 py-3 text-slate-700">{event.venue}</td>
                  <td className="px-4 py-3 text-slate-600 text-xs">
                    {new Date(event.eventDateTime).toLocaleString()}
                  </td>
                  <td className="px-4 py-3 font-medium text-slate-900">
                    ${event.ticketPrice.toFixed(2)}
                  </td>
                  <td className="px-4 py-3 font-medium text-slate-800">
                    {event.availableSeats} / {event.totalSeats}
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap space-x-2">
                    <button
                      type="button"
                      onClick={() => {
                        setAddSeatsEvent(event);
                        setAdditionalSeatsInput('10');
                        setAddSeatsError(null);
                      }}
                      className="px-2.5 py-1 rounded-md border border-indigo-200 text-xs font-medium text-indigo-700 hover:bg-indigo-50"
                    >
                      Add seats
                    </button>
                    <button
                      type="button"
                      onClick={() => openEdit(event)}
                      className="px-2.5 py-1 rounded-md border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-100"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeletingEvent(event)}
                      className="px-2.5 py-1 rounded-md border border-rose-200 text-xs font-medium text-rose-600 hover:bg-rose-50"
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
