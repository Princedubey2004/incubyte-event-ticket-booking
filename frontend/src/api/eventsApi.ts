import {
  BookingItem,
  BookingWithEvent,
  EventItem,
  EventSearchFilters,
} from '../types/events';
import { apiRequest } from './client';

export function fetchUpcomingEvents(
  token: string | null,
  onUnauthorized?: () => void
): Promise<EventItem[]> {
  return apiRequest<EventItem[]>('/api/events', {
    method: 'GET',
    token,
    onUnauthorized,
  });
}

export function searchEvents(
  filters: EventSearchFilters,
  token: string | null,
  onUnauthorized?: () => void
): Promise<EventItem[]> {
  const params = new URLSearchParams();

  if (filters.name?.trim()) params.set('name', filters.name.trim());
  if (filters.venue?.trim()) params.set('venue', filters.venue.trim());
  if (filters.category?.trim()) params.set('category', filters.category.trim());
  if (filters.startDate) params.set('startDate', `${filters.startDate}T00:00:00.000Z`);
  if (filters.endDate) params.set('endDate', `${filters.endDate}T23:59:59.999Z`);
  if (filters.minPrice?.trim()) params.set('minPrice', filters.minPrice.trim());
  if (filters.maxPrice?.trim()) params.set('maxPrice', filters.maxPrice.trim());

  const query = params.toString();
  const path = query ? `/api/events/search?${query}` : '/api/events/search';

  return apiRequest<EventItem[]>(path, {
    method: 'GET',
    token,
    onUnauthorized,
  });
}

export function bookEvent(
  eventId: string,
  ticketCount: number,
  token: string | null,
  onUnauthorized?: () => void
): Promise<BookingItem> {
  return apiRequest<BookingItem>(`/api/events/${eventId}/book`, {
    method: 'POST',
    token,
    onUnauthorized,
    body: JSON.stringify({ ticketCount }),
  });
}

export function fetchMyBookings(
  token: string | null,
  onUnauthorized?: () => void
): Promise<BookingWithEvent[]> {
  return apiRequest<BookingWithEvent[]>('/api/bookings/me', {
    method: 'GET',
    token,
    onUnauthorized,
  });
}

export interface CreateEventPayload {
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  eventDateTime: string;
  ticketPrice: number;
  totalSeats: number;
  description?: string;
}

export interface UpdateEventPayload {
  name?: string;
  venue?: string;
  category?: string;
  eventDateTime?: string;
  ticketPrice?: number;
  totalSeats?: number;
  description?: string | null;
}

export function createEvent(
  payload: CreateEventPayload,
  token: string | null,
  onUnauthorized?: () => void
): Promise<EventItem> {
  return apiRequest<EventItem>('/api/events', {
    method: 'POST',
    token,
    onUnauthorized,
    body: JSON.stringify(payload),
  });
}

export function updateEvent(
  eventId: string,
  payload: UpdateEventPayload,
  token: string | null,
  onUnauthorized?: () => void
): Promise<EventItem> {
  return apiRequest<EventItem>(`/api/events/${eventId}`, {
    method: 'PUT',
    token,
    onUnauthorized,
    body: JSON.stringify(payload),
  });
}

export function deleteEvent(
  eventId: string,
  token: string | null,
  onUnauthorized?: () => void
): Promise<{ message: string }> {
  return apiRequest<{ message: string }>(`/api/events/${eventId}`, {
    method: 'DELETE',
    token,
    onUnauthorized,
  });
}

export function addEventSeats(
  eventId: string,
  additionalSeats: number,
  token: string | null,
  onUnauthorized?: () => void
): Promise<EventItem> {
  return apiRequest<EventItem>(`/api/events/${eventId}/add-seats`, {
    method: 'POST',
    token,
    onUnauthorized,
    body: JSON.stringify({ additionalSeats }),
  });
}

export function cancelBooking(
  bookingId: string,
  token: string | null,
  onUnauthorized?: () => void
): Promise<BookingItem> {
  return apiRequest<BookingItem>(`/api/bookings/${bookingId}/cancel`, {
    method: 'POST',
    token,
    onUnauthorized,
  });
}
