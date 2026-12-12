import bcrypt from 'bcrypt';
import request from 'supertest';
import { createApp } from '../src/app';
import { prisma } from '../src/lib/prisma';
import { signAccessToken } from '../src/utils/jwt';

describe('Bookings API (/api/events/:id/book, /api/bookings/*)', () => {
  const app = createApp();

  let adminToken: string;
  let user1Token: string;
  let user2Token: string;
  let user1Id: string;
  let user2Id: string;

  const futureDate = (daysFromNow: number): Date => {
    const d = new Date();
    d.setUTCDate(d.getUTCDate() + daysFromNow);
    return d;
  };

  const pastDate = (daysAgo: number): Date => {
    const d = new Date();
    d.setUTCDate(d.getUTCDate() - daysAgo);
    return d;
  };

  beforeEach(async () => {
    await prisma.booking.deleteMany();
    await prisma.event.deleteMany();
    await prisma.user.deleteMany();

    const passwordHash = await bcrypt.hash('Password123', 10);

    const admin = await prisma.user.create({
      data: { name: 'Admin', email: 'admin@example.com', passwordHash, role: 'ADMIN' },
    });
    const user1 = await prisma.user.create({
      data: { name: 'Alice', email: 'alice@example.com', passwordHash, role: 'USER' },
    });
    const user2 = await prisma.user.create({
      data: { name: 'Bob', email: 'bob@example.com', passwordHash, role: 'USER' },
    });

    user1Id = user1.id;
    user2Id = user2.id;
    adminToken = signAccessToken({ userId: admin.id, email: admin.email, role: 'ADMIN' });
    user1Token = signAccessToken({ userId: user1.id, email: user1.email, role: 'USER' });
    user2Token = signAccessToken({ userId: user2.id, email: user2.email, role: 'USER' });
  });

  afterAll(async () => {
    await prisma.booking.deleteMany();
    await prisma.event.deleteMany();
    await prisma.user.deleteMany();
    await prisma.$disconnect();
  });

  describe('POST /api/events/:id/book', () => {
    it('books tickets, calculates totalPrice server-side, stores snapshot, and decrements seats', async () => {
      const event = await prisma.event.create({
        data: {
          eventCode: 'BK-001',
          name: 'Symphony Night',
          venue: 'Grand Hall',
          category: 'Concert',
          eventDateTime: futureDate(10),
          ticketPrice: 45.5,
          totalSeats: 100,
          availableSeats: 100,
        },
      });

      const res = await request(app)
        .post(`/api/events/${event.id}/book`)
        .set('Authorization', `Bearer ${user1Token}`)
        .send({ ticketCount: 3, totalPrice: 1, unitPriceAtBooking: 1 });

      expect(res.status).toBe(201);
      expect(res.body).toMatchObject({
        id: expect.any(String),
        userId: user1Id,
        eventId: event.id,
        ticketCount: 3,
        unitPriceAtBooking: 45.5,
        totalPrice: 136.5,
        status: 'CONFIRMED',
        cancelledAt: null,
      });

      const updatedEvent = await prisma.event.findUnique({ where: { id: event.id } });
      expect(updatedEvent?.availableSeats).toBe(97);
    });

    it('preserves historical booking price snapshot after event ticketPrice changes', async () => {
      const event = await prisma.event.create({
        data: {
          eventCode: 'BK-SNAP',
          name: 'Price Change Event',
          venue: 'Hall',
          category: 'Conference',
          eventDateTime: futureDate(10),
          ticketPrice: 50,
          totalSeats: 50,
          availableSeats: 50,
        },
      });

      const bookRes = await request(app)
        .post(`/api/events/${event.id}/book`)
        .set('Authorization', `Bearer ${user1Token}`)
        .send({ ticketCount: 2 });

      expect(bookRes.status).toBe(201);
      expect(bookRes.body.unitPriceAtBooking).toBe(50);
      expect(bookRes.body.totalPrice).toBe(100);

      await request(app)
        .put(`/api/events/${event.id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ ticketPrice: 120 });

      const meRes = await request(app)
        .get('/api/bookings/me')
        .set('Authorization', `Bearer ${user1Token}`);

      expect(meRes.status).toBe(200);
      expect(meRes.body[0].unitPriceAtBooking).toBe(50);
      expect(meRes.body[0].totalPrice).toBe(100);
    });

    it('rejects unauthenticated booking with 401', async () => {
      const res = await request(app)
        .post('/api/events/00000000-0000-4000-8000-000000000000/book')
        .send({ ticketCount: 1 });

      expect(res.status).toBe(401);
    });

    it('rejects invalid or missing ticketCount and invalid event ID with 400', async () => {
      const event = await prisma.event.create({
        data: {
          eventCode: 'BK-VAL',
          name: 'Validation Event',
          venue: 'Hall',
          category: 'Concert',
          eventDateTime: futureDate(10),
          ticketPrice: 20,
          totalSeats: 10,
          availableSeats: 10,
        },
      });

      const badId = await request(app)
        .post('/api/events/not-a-uuid/book')
        .set('Authorization', `Bearer ${user1Token}`)
        .send({ ticketCount: 1 });
      expect(badId.status).toBe(400);

      const missingCount = await request(app)
        .post(`/api/events/${event.id}/book`)
        .set('Authorization', `Bearer ${user1Token}`)
        .send({});
      expect(missingCount.status).toBe(400);

      const zeroCount = await request(app)
        .post(`/api/events/${event.id}/book`)
        .set('Authorization', `Bearer ${user1Token}`)
        .send({ ticketCount: 0 });
      expect(zeroCount.status).toBe(400);

      const floatCount = await request(app)
        .post(`/api/events/${event.id}/book`)
        .set('Authorization', `Bearer ${user1Token}`)
        .send({ ticketCount: 1.5 });
      expect(floatCount.status).toBe(400);

      const arrayBody = await request(app)
        .post(`/api/events/${event.id}/book`)
        .set('Authorization', `Bearer ${user1Token}`)
        .set('Content-Type', 'application/json')
        .send('[]');
      expect(arrayBody.status).toBe(400);

      const primitiveBody = await request(app)
        .post(`/api/events/${event.id}/book`)
        .set('Authorization', `Bearer ${user1Token}`)
        .set('Content-Type', 'application/json')
        .send('"hello"');
      expect(primitiveBody.status).toBe(400);
    });

    it('rolls back seat decrement if booking creation fails inside transaction', async () => {
      const event = await prisma.event.create({
        data: {
          eventCode: 'BK-ROLLBACK',
          name: 'Rollback Event',
          venue: 'Hall',
          category: 'Concert',
          eventDateTime: futureDate(10),
          ticketPrice: 30,
          totalSeats: 10,
          availableSeats: 10,
        },
      });

      // Token for a deleted/nonexistent user triggers FK failure on booking.create after event.update
      const ghostToken = signAccessToken({
        userId: '00000000-0000-4000-8000-000000000999',
        email: 'ghost@example.com',
        role: 'USER',
      });

      const res = await request(app)
        .post(`/api/events/${event.id}/book`)
        .set('Authorization', `Bearer ${ghostToken}`)
        .send({ ticketCount: 3 });

      expect(res.status).toBe(409);

      const dbEvent = await prisma.event.findUnique({ where: { id: event.id } });
      expect(dbEvent?.availableSeats).toBe(10);
    });

    it('rejects nonexistent event with 404 and past event with 400', async () => {
      const missingRes = await request(app)
        .post('/api/events/00000000-0000-4000-8000-000000000000/book')
        .set('Authorization', `Bearer ${user1Token}`)
        .send({ ticketCount: 1 });
      expect(missingRes.status).toBe(404);

      const pastEvent = await prisma.event.create({
        data: {
          eventCode: 'BK-PAST',
          name: 'Past Event',
          venue: 'Old Hall',
          category: 'Theatre',
          eventDateTime: pastDate(1),
          ticketPrice: 30,
          totalSeats: 20,
          availableSeats: 20,
        },
      });

      const pastRes = await request(app)
        .post(`/api/events/${pastEvent.id}/book`)
        .set('Authorization', `Bearer ${user1Token}`)
        .send({ ticketCount: 1 });
      expect(pastRes.status).toBe(400);
    });

    it('allows exact remaining-seat booking and rejects insufficient seats with 409', async () => {
      const event = await prisma.event.create({
        data: {
          eventCode: 'BK-EXACT',
          name: 'Limited Event',
          venue: 'Club',
          category: 'Concert',
          eventDateTime: futureDate(5),
          ticketPrice: 25,
          totalSeats: 5,
          availableSeats: 3,
        },
      });

      const overRes = await request(app)
        .post(`/api/events/${event.id}/book`)
        .set('Authorization', `Bearer ${user1Token}`)
        .send({ ticketCount: 4 });
      expect(overRes.status).toBe(409);

      const exactRes = await request(app)
        .post(`/api/events/${event.id}/book`)
        .set('Authorization', `Bearer ${user1Token}`)
        .send({ ticketCount: 3 });
      expect(exactRes.status).toBe(201);

      const updated = await prisma.event.findUnique({ where: { id: event.id } });
      expect(updated?.availableSeats).toBe(0);
    });

    it('prevents overselling under concurrent bookings competing for remaining seats', async () => {
      const event = await prisma.event.create({
        data: {
          eventCode: 'BK-RACE',
          name: 'Hot Ticket',
          venue: 'Arena',
          category: 'Concert',
          eventDateTime: futureDate(5),
          ticketPrice: 100,
          totalSeats: 5,
          availableSeats: 5,
        },
      });

      // 5 concurrent requests each trying to book 2 seats (10 total requested for 5 seats)
      // Only 2 requests can succeed (4 seats), 3 must fail with 409
      const responses = await Promise.all([
        request(app)
          .post(`/api/events/${event.id}/book`)
          .set('Authorization', `Bearer ${user1Token}`)
          .send({ ticketCount: 2 }),
        request(app)
          .post(`/api/events/${event.id}/book`)
          .set('Authorization', `Bearer ${user2Token}`)
          .send({ ticketCount: 2 }),
        request(app)
          .post(`/api/events/${event.id}/book`)
          .set('Authorization', `Bearer ${user1Token}`)
          .send({ ticketCount: 2 }),
        request(app)
          .post(`/api/events/${event.id}/book`)
          .set('Authorization', `Bearer ${user2Token}`)
          .send({ ticketCount: 2 }),
        request(app)
          .post(`/api/events/${event.id}/book`)
          .set('Authorization', `Bearer ${adminToken}`)
          .send({ ticketCount: 2 }),
      ]);

      const successes = responses.filter((r) => r.status === 201);
      const conflicts = responses.filter((r) => r.status === 409);

      expect(successes).toHaveLength(2);
      expect(conflicts).toHaveLength(3);

      const dbEvent = await prisma.event.findUnique({ where: { id: event.id } });
      expect(dbEvent?.availableSeats).toBe(1);
    });
  });

  describe('GET /api/bookings/me', () => {
    it('returns only the authenticated user bookings with event details', async () => {
      const event = await prisma.event.create({
        data: {
          eventCode: 'BK-ME',
          name: 'My Event',
          venue: 'Hall',
          category: 'Concert',
          eventDateTime: futureDate(7),
          ticketPrice: 40,
          totalSeats: 50,
          availableSeats: 50,
        },
      });

      await request(app)
        .post(`/api/events/${event.id}/book`)
        .set('Authorization', `Bearer ${user1Token}`)
        .send({ ticketCount: 2 });

      await request(app)
        .post(`/api/events/${event.id}/book`)
        .set('Authorization', `Bearer ${user2Token}`)
        .send({ ticketCount: 1 });

      const unauthRes = await request(app).get('/api/bookings/me');
      expect(unauthRes.status).toBe(401);

      const res = await request(app)
        .get('/api/bookings/me')
        .set('Authorization', `Bearer ${user1Token}`);

      expect(res.status).toBe(200);
      expect(res.body).toHaveLength(1);
      expect(res.body[0]).toMatchObject({
        userId: user1Id,
        ticketCount: 2,
        totalPrice: 80,
        status: 'CONFIRMED',
        event: {
          id: event.id,
          eventCode: 'BK-ME',
          name: 'My Event',
        },
      });
    });
  });

  describe('POST /api/bookings/:id/cancel', () => {
    it('allows booking owner to cancel, restores seats, and preserves history', async () => {
      const event = await prisma.event.create({
        data: {
          eventCode: 'BK-CAN',
          name: 'Cancelable Event',
          venue: 'Hall',
          category: 'Workshop',
          eventDateTime: futureDate(7),
          ticketPrice: 30,
          totalSeats: 20,
          availableSeats: 20,
        },
      });

      const bookRes = await request(app)
        .post(`/api/events/${event.id}/book`)
        .set('Authorization', `Bearer ${user1Token}`)
        .send({ ticketCount: 4 });

      const bookingId = bookRes.body.id;

      const cancelRes = await request(app)
        .post(`/api/bookings/${bookingId}/cancel`)
        .set('Authorization', `Bearer ${user1Token}`);

      expect(cancelRes.status).toBe(200);
      expect(cancelRes.body).toMatchObject({
        id: bookingId,
        status: 'CANCELLED',
        cancelledAt: expect.any(String),
      });

      const dbEvent = await prisma.event.findUnique({ where: { id: event.id } });
      expect(dbEvent?.availableSeats).toBe(20);

      // History remains visible in /api/bookings/me
      const meRes = await request(app)
        .get('/api/bookings/me')
        .set('Authorization', `Bearer ${user1Token}`);
      expect(meRes.body).toHaveLength(1);
      expect(meRes.body[0].status).toBe('CANCELLED');
    });

    it('forbids another user or ADMIN from cancelling someone else booking (403)', async () => {
      const event = await prisma.event.create({
        data: {
          eventCode: 'BK-OWN',
          name: 'Owner Only Event',
          venue: 'Hall',
          category: 'Concert',
          eventDateTime: futureDate(7),
          ticketPrice: 30,
          totalSeats: 20,
          availableSeats: 20,
        },
      });

      const bookRes = await request(app)
        .post(`/api/events/${event.id}/book`)
        .set('Authorization', `Bearer ${user1Token}`)
        .send({ ticketCount: 2 });

      const otherUserRes = await request(app)
        .post(`/api/bookings/${bookRes.body.id}/cancel`)
        .set('Authorization', `Bearer ${user2Token}`);
      expect(otherUserRes.status).toBe(403);

      const adminRes = await request(app)
        .post(`/api/bookings/${bookRes.body.id}/cancel`)
        .set('Authorization', `Bearer ${adminToken}`);
      expect(adminRes.status).toBe(403);
    });

    it('rejects cancellation after event starts with 400', async () => {
      const event = await prisma.event.create({
        data: {
          eventCode: 'BK-STARTED',
          name: 'Started Event',
          venue: 'Hall',
          category: 'Concert',
          eventDateTime: pastDate(1),
          ticketPrice: 30,
          totalSeats: 20,
          availableSeats: 18,
        },
      });

      const booking = await prisma.booking.create({
        data: {
          userId: user1Id,
          eventId: event.id,
          ticketCount: 2,
          unitPriceAtBooking: 30,
          totalPrice: 60,
          status: 'CONFIRMED',
        },
      });

      const res = await request(app)
        .post(`/api/bookings/${booking.id}/cancel`)
        .set('Authorization', `Bearer ${user1Token}`);

      expect(res.status).toBe(400);
    });

    it('rejects duplicate cancellation and prevents double seat restoration under concurrent requests', async () => {
      const event = await prisma.event.create({
        data: {
          eventCode: 'BK-DUP-CAN',
          name: 'Double Cancel Test',
          venue: 'Hall',
          category: 'Concert',
          eventDateTime: futureDate(5),
          ticketPrice: 20,
          totalSeats: 10,
          availableSeats: 10,
        },
      });

      const bookRes = await request(app)
        .post(`/api/events/${event.id}/book`)
        .set('Authorization', `Bearer ${user1Token}`)
        .send({ ticketCount: 3 });

      const bookingId = bookRes.body.id;

      const [c1, c2, c3] = await Promise.all([
        request(app)
          .post(`/api/bookings/${bookingId}/cancel`)
          .set('Authorization', `Bearer ${user1Token}`),
        request(app)
          .post(`/api/bookings/${bookingId}/cancel`)
          .set('Authorization', `Bearer ${user1Token}`),
        request(app)
          .post(`/api/bookings/${bookingId}/cancel`)
          .set('Authorization', `Bearer ${user1Token}`),
      ]);

      const statuses = [c1.status, c2.status, c3.status].sort((a, b) => a - b);
      expect(statuses).toEqual([200, 409, 409]);

      const dbEvent = await prisma.event.findUnique({ where: { id: event.id } });
      expect(dbEvent?.availableSeats).toBe(10);
    });

    it('rejects invalid booking ID with 400 and nonexistent booking ID with 404', async () => {
      const badIdRes = await request(app)
        .post('/api/bookings/bad-uuid/cancel')
        .set('Authorization', `Bearer ${user1Token}`);
      expect(badIdRes.status).toBe(400);

      const missingRes = await request(app)
        .post('/api/bookings/00000000-0000-4000-8000-000000000000/cancel')
        .set('Authorization', `Bearer ${user1Token}`);
      expect(missingRes.status).toBe(404);
    });

    it('rejects unauthenticated cancellation with 401', async () => {
      const res = await request(app).post(
        '/api/bookings/00000000-0000-4000-8000-000000000000/cancel'
      );
      expect(res.status).toBe(401);
    });

    it('rejects sequential duplicate cancellation with 200 then 409', async () => {
      const event = await prisma.event.create({
        data: {
          eventCode: 'BK-SEQ-CAN',
          name: 'Sequential Cancel',
          venue: 'Hall',
          category: 'Concert',
          eventDateTime: futureDate(5),
          ticketPrice: 25,
          totalSeats: 10,
          availableSeats: 10,
        },
      });

      const bookRes = await request(app)
        .post(`/api/events/${event.id}/book`)
        .set('Authorization', `Bearer ${user1Token}`)
        .send({ ticketCount: 2 });

      const first = await request(app)
        .post(`/api/bookings/${bookRes.body.id}/cancel`)
        .set('Authorization', `Bearer ${user1Token}`);
      expect(first.status).toBe(200);

      const second = await request(app)
        .post(`/api/bookings/${bookRes.body.id}/cancel`)
        .set('Authorization', `Bearer ${user1Token}`);
      expect(second.status).toBe(409);

      const dbEvent = await prisma.event.findUnique({ where: { id: event.id } });
      expect(dbEvent?.availableSeats).toBe(10);
    });
  });

  describe('Cross-operation concurrency safety', () => {
    it('maintains exact seat count under concurrent booking and cancellation on the same event', async () => {
      const event = await prisma.event.create({
        data: {
          eventCode: 'RACE-BK-CAN',
          name: 'Book + Cancel Race',
          venue: 'Arena',
          category: 'Concert',
          eventDateTime: futureDate(10),
          ticketPrice: 40,
          totalSeats: 10,
          availableSeats: 10,
        },
      });

      const initialBook = await request(app)
        .post(`/api/events/${event.id}/book`)
        .set('Authorization', `Bearer ${user1Token}`)
        .send({ ticketCount: 3 });
      expect(initialBook.status).toBe(201);

      const [cancelRes, bookRes] = await Promise.all([
        request(app)
          .post(`/api/bookings/${initialBook.body.id}/cancel`)
          .set('Authorization', `Bearer ${user1Token}`),
        request(app)
          .post(`/api/events/${event.id}/book`)
          .set('Authorization', `Bearer ${user2Token}`)
          .send({ ticketCount: 4 }),
      ]);

      expect(cancelRes.status).toBe(200);
      expect(bookRes.status).toBe(201);

      const dbEvent = await prisma.event.findUnique({ where: { id: event.id } });
      expect(dbEvent?.availableSeats).toBe(6);
    });

    it('serializes concurrent booking vs event deletion without inconsistent state', async () => {
      const event = await prisma.event.create({
        data: {
          eventCode: 'RACE-BK-DEL',
          name: 'Book + Delete Race',
          venue: 'Arena',
          category: 'Concert',
          eventDateTime: futureDate(10),
          ticketPrice: 40,
          totalSeats: 10,
          availableSeats: 10,
        },
      });

      const [bookRes, deleteRes] = await Promise.all([
        request(app)
          .post(`/api/events/${event.id}/book`)
          .set('Authorization', `Bearer ${user1Token}`)
          .send({ ticketCount: 2 }),
        request(app)
          .delete(`/api/events/${event.id}`)
          .set('Authorization', `Bearer ${adminToken}`),
      ]);

      const dbEvent = await prisma.event.findUnique({ where: { id: event.id } });
      const bookingCount = await prisma.booking.count({ where: { eventId: event.id } });

      if (deleteRes.status === 200) {
        expect(bookRes.status).toBe(404);
        expect(dbEvent).not.toBeNull();
        expect(dbEvent?.isDeleted).toBe(true);
        expect(bookingCount).toBe(0);
      } else {
        expect(deleteRes.status).toBe(409);
        expect(bookRes.status).toBe(201);
        expect(dbEvent?.availableSeats).toBe(8);
        expect(dbEvent?.isDeleted).toBe(false);
        expect(bookingCount).toBe(1);
      }
    });

    it('serializes concurrent booking vs event update while preserving seat integrity', async () => {
      const event = await prisma.event.create({
        data: {
          eventCode: 'RACE-BK-UPD',
          name: 'Book + Update Race',
          venue: 'Arena',
          category: 'Concert',
          eventDateTime: futureDate(10),
          ticketPrice: 40,
          totalSeats: 100,
          availableSeats: 100,
        },
      });

      const [bookRes, updateRes] = await Promise.all([
        request(app)
          .post(`/api/events/${event.id}/book`)
          .set('Authorization', `Bearer ${user1Token}`)
          .send({ ticketCount: 5 }),
        request(app)
          .put(`/api/events/${event.id}`)
          .set('Authorization', `Bearer ${adminToken}`)
          .send({ totalSeats: 120 }),
      ]);

      expect(bookRes.status).toBe(201);
      expect(updateRes.status).toBe(200);

      const dbEvent = await prisma.event.findUnique({ where: { id: event.id } });
      expect(dbEvent?.totalSeats).toBe(120);
      expect(dbEvent?.availableSeats).toBe(115);
    });
  });
});
