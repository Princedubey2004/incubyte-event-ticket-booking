import { Booking, BookingStatus } from '@prisma/client';
import { AppError } from '../../errors/AppError';
import { prisma } from '../../lib/prisma';

export interface BookingResponse {
  id: string;
  userId: string;
  eventId: string;
  ticketCount: number;
  unitPriceAtBooking: number;
  totalPrice: number;
  bookedAt: Date;
  status: BookingStatus;
  cancelledAt: Date | null;
}

export interface BookingWithEventResponse extends BookingResponse {
  event: {
    id: string;
    eventCode: string;
    name: string;
    venue: string;
    category: string;
    eventDateTime: Date;
    ticketPrice: number;
  };
}

interface LockedEventForBooking {
  id: string;
  event_date_time: Date;
  ticket_price: unknown;
  available_seats: number;
  is_deleted: boolean;
}

interface LockedBooking {
  id: string;
  user_id: string;
  event_id: string;
  ticket_count: number;
  status: BookingStatus;
}

interface LockedEventForCancel {
  id: string;
  event_date_time: Date;
}

function toBookingResponse(booking: Booking): BookingResponse {
  return {
    id: booking.id,
    userId: booking.userId,
    eventId: booking.eventId,
    ticketCount: booking.ticketCount,
    unitPriceAtBooking: Number(booking.unitPriceAtBooking),
    totalPrice: Number(booking.totalPrice),
    bookedAt: booking.bookedAt,
    status: booking.status,
    cancelledAt: booking.cancelledAt,
  };
}

const TRANSACTION_OPTIONS = {
  maxWait: 5000,
  timeout: 10000,
} as const;

/**
 * Lock ordering invariant across event & booking transactions:
 * - bookEvent: locks events (FOR UPDATE) -> inserts into bookings
 * - updateEvent: locks events (FOR UPDATE)
 * - deleteEvent: locks events (FOR UPDATE)
 * - cancelBooking: locks bookings (FOR UPDATE) -> locks events (FOR UPDATE)
 *
 * Deadlock safety: bookEvent, updateEvent, and deleteEvent do not acquire
 * FOR UPDATE locks on existing bookings rows.
 */
export async function bookEvent(
  userId: string,
  eventId: string,
  ticketCount: number
): Promise<BookingResponse> {
  const created = await prisma.$transaction(async (tx) => {
    const lockedEvents = await tx.$queryRaw<LockedEventForBooking[]>`
      SELECT id, event_date_time, ticket_price, available_seats, is_deleted
      FROM events
      WHERE id = ${eventId}::uuid
      FOR UPDATE
    `;

    if (lockedEvents.length === 0) {
      throw new AppError(404, 'Event not found');
    }

    const event = lockedEvents[0];

    // Prevent booking archived/deleted events.
    if (event.is_deleted) {
      throw new AppError(404, 'Event not found');
    }

    if (new Date(event.event_date_time) <= new Date()) {
      throw new AppError(400, 'Cannot book a past event');
    }

    if (event.available_seats < ticketCount) {
      throw new AppError(409, 'Insufficient available seats');
    }

    const unitPriceAtBooking = Number(event.ticket_price);
    const totalPrice = Math.round(unitPriceAtBooking * ticketCount * 100) / 100;

    await tx.event.update({
      where: { id: eventId },
      data: {
        availableSeats: {
          decrement: ticketCount,
        },
      },
    });

    return tx.booking.create({
      data: {
        userId,
        eventId,
        ticketCount,
        unitPriceAtBooking,
        totalPrice,
        status: BookingStatus.CONFIRMED,
      },
    });
  }, TRANSACTION_OPTIONS);

  return toBookingResponse(created);
}

export async function getMyBookings(
  userId: string
): Promise<BookingWithEventResponse[]> {
  const bookings = await prisma.booking.findMany({
    where: { userId },
    include: {
      event: {
        select: {
          id: true,
          eventCode: true,
          name: true,
          venue: true,
          category: true,
          eventDateTime: true,
          ticketPrice: true,
        },
      },
    },
    orderBy: [{ bookedAt: 'desc' }, { id: 'asc' }],
  });

  return bookings.map((b) => ({
    ...toBookingResponse(b),
    event: {
      ...b.event,
      ticketPrice: Number(b.event.ticketPrice),
    },
  }));
}

export async function cancelBooking(
  userId: string,
  bookingId: string
): Promise<BookingResponse> {
  const cancelled = await prisma.$transaction(async (tx) => {
    const lockedBookings = await tx.$queryRaw<LockedBooking[]>`
      SELECT id, user_id, event_id, ticket_count, status
      FROM bookings
      WHERE id = ${bookingId}::uuid
      FOR UPDATE
    `;

    if (lockedBookings.length === 0) {
      throw new AppError(404, 'Booking not found');
    }

    const booking = lockedBookings[0];

    if (booking.user_id !== userId) {
      throw new AppError(403, 'You are not authorized to cancel this booking');
    }

    if (booking.status === BookingStatus.CANCELLED) {
      throw new AppError(409, 'Booking is already cancelled');
    }

    const lockedEvents = await tx.$queryRaw<LockedEventForCancel[]>`
      SELECT id, event_date_time
      FROM events
      WHERE id = ${booking.event_id}::uuid
      FOR UPDATE
    `;

    if (lockedEvents.length === 0) {
      throw new AppError(404, 'Event not found');
    }

    if (new Date(lockedEvents[0].event_date_time) <= new Date()) {
      throw new AppError(400, 'Cannot cancel booking after event has started');
    }

    await tx.event.update({
      where: { id: booking.event_id },
      data: {
        availableSeats: {
          increment: booking.ticket_count,
        },
      },
    });

    return tx.booking.update({
      where: { id: bookingId },
      data: {
        status: BookingStatus.CANCELLED,
        cancelledAt: new Date(),
      },
    });
  }, TRANSACTION_OPTIONS);

  return toBookingResponse(cancelled);
}