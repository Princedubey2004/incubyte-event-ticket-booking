import { BookingStatus, Event, Prisma } from '@prisma/client';
import { AppError } from '../../errors/AppError';
import { prisma } from '../../lib/prisma';
import {
  CreateEventInput,
  SearchEventsFilters,
  UpdateEventInput,
} from './events.validation';

export interface EventResponse {
  id: string;
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  eventDateTime: Date;
  ticketPrice: number;
  totalSeats: number;
  availableSeats: number;
  description: string | null;
  createdAt: Date;
  updatedAt: Date;
}

function toEventResponse(event: Event): EventResponse {
  return {
    id: event.id,
    eventCode: event.eventCode,
    name: event.name,
    venue: event.venue,
    category: event.category,
    eventDateTime: event.eventDateTime,
    ticketPrice: Number(event.ticketPrice),
    totalSeats: event.totalSeats,
    availableSeats: event.availableSeats,
    description: event.description,
    createdAt: event.createdAt,
    updatedAt: event.updatedAt,
  };
}

export async function createEvent(input: CreateEventInput): Promise<EventResponse> {
  const existing = await prisma.event.findUnique({
    where: { eventCode: input.eventCode },
  });

  if (existing) {
    throw new AppError(409, 'Event code already exists');
  }

  const event = await prisma.event.create({
    data: {
      eventCode: input.eventCode,
      name: input.name,
      venue: input.venue,
      category: input.category,
      eventDateTime: input.eventDateTime,
      ticketPrice: input.ticketPrice,
      totalSeats: input.totalSeats,
      availableSeats: input.totalSeats,
      description: input.description ?? null,
    },
  });

  return toEventResponse(event);
}

export async function listUpcomingEvents(): Promise<EventResponse[]> {
  const events = await prisma.event.findMany({
    where: {
      isDeleted: false,
      eventDateTime: {
        gt: new Date(),
      },
    },
    orderBy: [{ eventDateTime: 'asc' }, { id: 'asc' }],
  });

  return events.map(toEventResponse);
}

export async function searchEvents(filters: SearchEventsFilters): Promise<EventResponse[]> {
  const where: Prisma.EventWhereInput = {
    isDeleted: false,
  };

  if (filters.name) {
    where.name = { contains: filters.name, mode: 'insensitive' };
  }
  if (filters.venue) {
    where.venue = { contains: filters.venue, mode: 'insensitive' };
  }
  if (filters.category) {
    where.category = { equals: filters.category, mode: 'insensitive' };
  }

  if (filters.startDate || filters.endDate) {
    where.eventDateTime = {
      ...(filters.startDate ? { gte: filters.startDate } : {}),
      ...(filters.endDate ? { lte: filters.endDate } : {}),
    };
  }

  if (filters.minPrice !== undefined || filters.maxPrice !== undefined) {
    where.ticketPrice = {
      ...(filters.minPrice !== undefined ? { gte: filters.minPrice } : {}),
      ...(filters.maxPrice !== undefined ? { lte: filters.maxPrice } : {}),
    };
  }

  const events = await prisma.event.findMany({
    where,
    orderBy: [{ eventDateTime: 'asc' }, { id: 'asc' }],
  });

  return events.map(toEventResponse);
}

interface LockedEventSeats {
  id: string;
  total_seats: number;
  available_seats: number;
}

export async function updateEvent(id: string, input: UpdateEventInput): Promise<EventResponse> {
  const updated = await prisma.$transaction(async (tx) => {
    const lockedRows = await tx.$queryRaw<LockedEventSeats[]>`
      SELECT id, total_seats, available_seats
      FROM events
      WHERE id = ${id}::uuid
      FOR UPDATE
    `;

    if (lockedRows.length === 0) {
      throw new AppError(404, 'Event not found');
    }

    const current = lockedRows[0];
    const bookedSeats = current.total_seats - current.available_seats;
    const nextTotalSeats = input.totalSeats ?? current.total_seats;

    if (nextTotalSeats < bookedSeats) {
      throw new AppError(409, 'totalSeats cannot be less than already booked seats');
    }

    const nextAvailableSeats = nextTotalSeats - bookedSeats;

    return tx.event.update({
      where: { id },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.venue !== undefined ? { venue: input.venue } : {}),
        ...(input.category !== undefined ? { category: input.category } : {}),
        ...(input.eventDateTime !== undefined ? { eventDateTime: input.eventDateTime } : {}),
        ...(input.ticketPrice !== undefined ? { ticketPrice: input.ticketPrice } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        totalSeats: nextTotalSeats,
        availableSeats: nextAvailableSeats,
      },
    });
  });

  return toEventResponse(updated);
}

export async function deleteEvent(id: string): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const lockedRows = await tx.$queryRaw<{ id: string }[]>`
      SELECT id
      FROM events
      WHERE id = ${id}::uuid
      FOR UPDATE
    `;

    if (lockedRows.length === 0) {
      throw new AppError(404, 'Event not found');
    }

    const event = await tx.event.findUnique({
      where: { id },
    });

    if (!event || event.isDeleted) {
      throw new AppError(404, 'Event not found');
    }

    const bookingCount = await tx.booking.count({
      where: { eventId: id },
    });

    if (bookingCount > 0) {
      throw new AppError(
        409,
        'Cannot delete event because booking history exists'
      );
    }

    await tx.event.update({
      where: { id },
      data: { isDeleted: true },
    });
  });
}

export async function addSeatsToEvent(
  id: string,
  additionalSeats: number
): Promise<EventResponse> {
  const updated = await prisma.$transaction(
    async (tx) => {
      const lockedRows = await tx.$queryRaw<{ id: string }[]>`
        SELECT id
        FROM events
        WHERE id = ${id}::uuid
        FOR UPDATE
      `;

      if (lockedRows.length === 0) {
        throw new AppError(404, 'Event not found');
      }

      return tx.event.update({
        where: { id },
        data: {
          totalSeats: { increment: additionalSeats },
          availableSeats: { increment: additionalSeats },
        },
      });
    },
    { maxWait: 5000, timeout: 10000 }
  );

  return toEventResponse(updated);
}
