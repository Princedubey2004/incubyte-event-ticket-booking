import bcrypt from 'bcrypt';
import request from 'supertest';
import { createApp } from '../src/app';
import { prisma } from '../src/lib/prisma';
import { signAccessToken } from '../src/utils/jwt';

describe('Events API (/api/events)', () => {
  const app = createApp();

  let adminToken: string;
  let userToken: string;
  let userId: string;

  const futureDate = (daysFromNow: number): string => {
    const d = new Date();
    d.setUTCDate(d.getUTCDate() + daysFromNow);
    return d.toISOString();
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
      data: {
        name: 'Admin User',
        email: 'admin@example.com',
        passwordHash,
        role: 'ADMIN',
      },
    });

    const regularUser = await prisma.user.create({
      data: {
        name: 'Regular User',
        email: 'user@example.com',
        passwordHash,
        role: 'USER',
      },
    });

    userId = regularUser.id;
    adminToken = signAccessToken({ userId: admin.id, email: admin.email, role: 'ADMIN' });
    userToken = signAccessToken({
      userId: regularUser.id,
      email: regularUser.email,
      role: 'USER',
    });
  });

  afterAll(async () => {
    await prisma.booking.deleteMany();
    await prisma.event.deleteMany();
    await prisma.user.deleteMany();
    await prisma.$disconnect();
  });

  describe('POST /api/events', () => {
    it('allows ADMIN to create an event and sets availableSeats = totalSeats', async () => {
      const response = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          eventCode: 'CONF-2026',
          name: 'Tech Summit 2026',
          venue: 'Main Auditorium',
          category: 'Conference',
          eventDateTime: futureDate(10),
          ticketPrice: 99.5,
          totalSeats: 150,
          description: 'Annual technology conference',
        });

      expect(response.status).toBe(201);
      expect(response.body).toMatchObject({
        id: expect.any(String),
        eventCode: 'CONF-2026',
        name: 'Tech Summit 2026',
        venue: 'Main Auditorium',
        category: 'Conference',
        ticketPrice: 99.5,
        totalSeats: 150,
        availableSeats: 150,
        description: 'Annual technology conference',
      });
    });

    it('rejects unauthenticated access with 401', async () => {
      const response = await request(app).post('/api/events').send({
        eventCode: 'CONF-2026',
        name: 'Tech Summit',
        venue: 'Hall A',
        category: 'Conference',
        eventDateTime: futureDate(5),
        ticketPrice: 50,
        totalSeats: 100,
      });

      expect(response.status).toBe(401);
    });

    it('rejects USER role attempting to create an event with 403', async () => {
      const response = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${userToken}`)
        .send({
          eventCode: 'CONF-2026',
          name: 'Tech Summit',
          venue: 'Hall A',
          category: 'Conference',
          eventDateTime: futureDate(5),
          ticketPrice: 50,
          totalSeats: 100,
        });

      expect(response.status).toBe(403);
    });

    it('rejects duplicate eventCode with 409 Conflict', async () => {
      const payload = {
        eventCode: 'DUP-001',
        name: 'Concert One',
        venue: 'Arena',
        category: 'Concert',
        eventDateTime: futureDate(10),
        ticketPrice: 40,
        totalSeats: 50,
      };

      await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send(payload);

      const dupRes = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ ...payload, name: 'Concert Two' });

      expect(dupRes.status).toBe(409);
    });

    it('rejects invalid price, seats, dates, and missing fields with 400', async () => {
      const base = {
        eventCode: 'VAL-001',
        name: 'Valid Event',
        venue: 'Hall',
        category: 'Concert',
        eventDateTime: futureDate(10),
        ticketPrice: 25,
        totalSeats: 50,
      };

      const negPrice = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ ...base, ticketPrice: 0 });
      expect(negPrice.status).toBe(400);

      const floatSeats = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ ...base, totalSeats: 10.5 });
      expect(floatSeats.status).toBe(400);

      const zeroSeats = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ ...base, totalSeats: 0 });
      expect(zeroSeats.status).toBe(400);

      const badDate = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ ...base, eventDateTime: 'not-a-date' });
      expect(badDate.status).toBe(400);

      const pastEventDate = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ ...base, eventDateTime: pastDate(1).toISOString() });
      expect(pastEventDate.status).toBe(400);

      const missingCategory = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ ...base, category: '   ' });
      expect(missingCategory.status).toBe(400);

      const subCentPrice = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ ...base, eventCode: 'SUB-CENT', ticketPrice: 0.004 });
      expect(subCentPrice.status).toBe(400);
    });

    it('handles concurrent duplicate eventCode creation safely with 201 and 409', async () => {
      const payload = {
        eventCode: 'RACE-EVT-1',
        name: 'Race Event',
        venue: 'Arena',
        category: 'Concert',
        eventDateTime: futureDate(10),
        ticketPrice: 50,
        totalSeats: 100,
      };

      const [res1, res2] = await Promise.all([
        request(app).post('/api/events').set('Authorization', `Bearer ${adminToken}`).send(payload),
        request(app).post('/api/events').set('Authorization', `Bearer ${adminToken}`).send(payload),
      ]);

      const statuses = [res1.status, res2.status].sort((a, b) => a - b);
      expect(statuses).toEqual([201, 409]);
    });
  });

  describe('GET /api/events', () => {
    it('returns only upcoming events and excludes past events for authenticated users', async () => {
      await prisma.event.create({
        data: {
          eventCode: 'PAST-1',
          name: 'Past Event',
          venue: 'Old Hall',
          category: 'Theatre',
          eventDateTime: pastDate(3),
          ticketPrice: 30,
          totalSeats: 100,
          availableSeats: 100,
        },
      });

      await prisma.event.create({
        data: {
          eventCode: 'UP-1',
          name: 'Upcoming Event',
          venue: 'New Hall',
          category: 'Concert',
          eventDateTime: new Date(futureDate(5)),
          ticketPrice: 55,
          totalSeats: 200,
          availableSeats: 200,
        },
      });

      const unauthRes = await request(app).get('/api/events');
      expect(unauthRes.status).toBe(401);

      const res = await request(app)
        .get('/api/events')
        .set('Authorization', `Bearer ${userToken}`);

      expect(res.status).toBe(200);
      expect(res.body).toHaveLength(1);
      expect(res.body[0].eventCode).toBe('UP-1');
    });

    it('returns upcoming events sorted ascending by eventDateTime', async () => {
      await prisma.event.createMany({
        data: [
          {
            eventCode: 'UP-LATER',
            name: 'Later Event',
            venue: 'Hall',
            category: 'Concert',
            eventDateTime: new Date(futureDate(20)),
            ticketPrice: 40,
            totalSeats: 50,
            availableSeats: 50,
          },
          {
            eventCode: 'UP-SOONER',
            name: 'Sooner Event',
            venue: 'Hall',
            category: 'Concert',
            eventDateTime: new Date(futureDate(2)),
            ticketPrice: 40,
            totalSeats: 50,
            availableSeats: 50,
          },
        ],
      });

      const res = await request(app)
        .get('/api/events')
        .set('Authorization', `Bearer ${userToken}`);

      expect(res.status).toBe(200);
      expect(res.body.map((e: { eventCode: string }) => e.eventCode)).toEqual([
        'UP-SOONER',
        'UP-LATER',
      ]);
    });
  });

  describe('GET /api/events/search', () => {
    beforeEach(async () => {
      await prisma.event.createMany({
        data: [
          {
            eventCode: 'SRCH-1',
            name: 'Rock Night Live',
            venue: 'City Stadium',
            category: 'Concert',
            eventDateTime: new Date(futureDate(5)),
            ticketPrice: 50,
            totalSeats: 100,
            availableSeats: 100,
          },
          {
            eventCode: 'SRCH-2',
            name: 'TypeScript Conf',
            venue: 'Tech Hub',
            category: 'Conference',
            eventDateTime: new Date(futureDate(15)),
            ticketPrice: 150,
            totalSeats: 200,
            availableSeats: 200,
          },
          {
            eventCode: 'SRCH-3',
            name: 'Jazz Evening',
            venue: 'City Hall',
            category: 'Concert',
            eventDateTime: new Date(futureDate(25)),
            ticketPrice: 80,
            totalSeats: 80,
            availableSeats: 80,
          },
        ],
      });
    });

    it('filters by name, venue, category, date range, price range, and combined filters', async () => {
      const byName = await request(app)
        .get('/api/events/search?name=rock')
        .set('Authorization', `Bearer ${userToken}`);
      expect(byName.status).toBe(200);
      expect(byName.body).toHaveLength(1);
      expect(byName.body[0].eventCode).toBe('SRCH-1');

      const byVenue = await request(app)
        .get('/api/events/search?venue=city')
        .set('Authorization', `Bearer ${userToken}`);
      expect(byVenue.status).toBe(200);
      expect(byVenue.body).toHaveLength(2);

      const byCategory = await request(app)
        .get('/api/events/search?category=conference')
        .set('Authorization', `Bearer ${userToken}`);
      expect(byCategory.status).toBe(200);
      expect(byCategory.body).toHaveLength(1);
      expect(byCategory.body[0].eventCode).toBe('SRCH-2');

      const byPrice = await request(app)
        .get('/api/events/search?minPrice=60&maxPrice=100')
        .set('Authorization', `Bearer ${userToken}`);
      expect(byPrice.status).toBe(200);
      expect(byPrice.body).toHaveLength(1);
      expect(byPrice.body[0].eventCode).toBe('SRCH-3');

      const byDate = await request(app)
        .get(`/api/events/search?startDate=${encodeURIComponent(futureDate(10))}&endDate=${encodeURIComponent(futureDate(20))}`)
        .set('Authorization', `Bearer ${userToken}`);
      expect(byDate.status).toBe(200);
      expect(byDate.body).toHaveLength(1);
      expect(byDate.body[0].eventCode).toBe('SRCH-2');

      const combined = await request(app)
        .get('/api/events/search?category=Concert&venue=City&minPrice=70')
        .set('Authorization', `Bearer ${userToken}`);
      expect(combined.status).toBe(200);
      expect(combined.body).toHaveLength(1);
      expect(combined.body[0].eventCode).toBe('SRCH-3');
    });

    it('rejects invalid search query parameters with 400', async () => {
      const badPriceRange = await request(app)
        .get('/api/events/search?minPrice=100&maxPrice=50')
        .set('Authorization', `Bearer ${userToken}`);
      expect(badPriceRange.status).toBe(400);

      const badDateRange = await request(app)
        .get(`/api/events/search?startDate=${encodeURIComponent(futureDate(20))}&endDate=${encodeURIComponent(futureDate(5))}`)
        .set('Authorization', `Bearer ${userToken}`);
      expect(badDateRange.status).toBe(400);

      const invalidNumber = await request(app)
        .get('/api/events/search?minPrice=abc')
        .set('Authorization', `Bearer ${userToken}`);
      expect(invalidNumber.status).toBe(400);

      const negativePrice = await request(app)
        .get('/api/events/search?minPrice=-1')
        .set('Authorization', `Bearer ${userToken}`);
      expect(negativePrice.status).toBe(400);

      const invalidStartDate = await request(app)
        .get('/api/events/search?startDate=not-a-date')
        .set('Authorization', `Bearer ${userToken}`);
      expect(invalidStartDate.status).toBe(400);

      const repeatedQueryParam = await request(app)
        .get('/api/events/search?name=rock&name=jazz')
        .set('Authorization', `Bearer ${userToken}`);
      expect(repeatedQueryParam.status).toBe(400);
    });

    it('returns empty array when no events match search filters', async () => {
      const res = await request(app)
        .get('/api/events/search?name=nonexistent-event-xyz')
        .set('Authorization', `Bearer ${userToken}`);

      expect(res.status).toBe(200);
      expect(res.body).toEqual([]);
    });
  });

  describe('PUT /api/events/:id', () => {
    it('updates permitted fields for ADMIN and preserves seat integrity', async () => {
      const event = await prisma.event.create({
        data: {
          eventCode: 'UPD-1',
          name: 'Original Name',
          venue: 'Original Venue',
          category: 'Concert',
          eventDateTime: new Date(futureDate(10)),
          ticketPrice: 50,
          totalSeats: 100,
          availableSeats: 60, // 40 seats already booked
        },
      });

      const userAttempt = await request(app)
        .put(`/api/events/${event.id}`)
        .set('Authorization', `Bearer ${userToken}`)
        .send({ name: 'Hacked' });
      expect(userAttempt.status).toBe(403);

      // Cannot reduce totalSeats below 40 already booked seats
      const invalidReduce = await request(app)
        .put(`/api/events/${event.id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ totalSeats: 30 });
      expect(invalidReduce.status).toBe(409);

      // Increasing totalSeats from 100 to 120 must set availableSeats to 80 (120 - 40 booked)
      const validUpdate = await request(app)
        .put(`/api/events/${event.id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          name: 'Updated Name',
          ticketPrice: 75,
          totalSeats: 120,
          eventCode: 'SHOULD-NOT-CHANGE',
          availableSeats: 999,
        });

      expect(validUpdate.status).toBe(200);
      expect(validUpdate.body.name).toBe('Updated Name');
      expect(validUpdate.body.ticketPrice).toBe(75);
      expect(validUpdate.body.totalSeats).toBe(120);
      expect(validUpdate.body.availableSeats).toBe(80);
      expect(validUpdate.body.eventCode).toBe('UPD-1');
    });

    it('rejects invalid event IDs with 400 and nonexistent IDs with 404', async () => {
      const badIdRes = await request(app)
        .put('/api/events/not-a-uuid')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ name: 'New Name' });
      expect(badIdRes.status).toBe(400);

      const notFoundRes = await request(app)
        .put('/api/events/00000000-0000-4000-8000-000000000000')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ name: 'New Name' });
      expect(notFoundRes.status).toBe(404);
    });

    it('rejects unauthenticated PUT, empty update body, and invalid price/seats on update', async () => {
      const event = await prisma.event.create({
        data: {
          eventCode: 'UPD-VAL',
          name: 'Update Validation',
          venue: 'Hall',
          category: 'Concert',
          eventDateTime: new Date(futureDate(10)),
          ticketPrice: 50,
          totalSeats: 100,
          availableSeats: 100,
        },
      });

      const unauthRes = await request(app).put(`/api/events/${event.id}`).send({ name: 'X' });
      expect(unauthRes.status).toBe(401);

      const emptyRes = await request(app)
        .put(`/api/events/${event.id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({});
      expect(emptyRes.status).toBe(400);

      const badPriceRes = await request(app)
        .put(`/api/events/${event.id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ ticketPrice: 0.004 });
      expect(badPriceRes.status).toBe(400);

      const badSeatsRes = await request(app)
        .put(`/api/events/${event.id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ totalSeats: -5 });
      expect(badSeatsRes.status).toBe(400);
    });

    it('preserves seat integrity under concurrent PUT updates', async () => {
      const event = await prisma.event.create({
        data: {
          eventCode: 'UPD-RACE',
          name: 'Concurrent Update',
          venue: 'Arena',
          category: 'Concert',
          eventDateTime: new Date(futureDate(10)),
          ticketPrice: 50,
          totalSeats: 100,
          availableSeats: 60, // 40 booked
        },
      });

      const [res1, res2] = await Promise.all([
        request(app)
          .put(`/api/events/${event.id}`)
          .set('Authorization', `Bearer ${adminToken}`)
          .send({ totalSeats: 110 }),
        request(app)
          .put(`/api/events/${event.id}`)
          .set('Authorization', `Bearer ${adminToken}`)
          .send({ totalSeats: 120 }),
      ]);

      expect(res1.status).toBe(200);
      expect(res2.status).toBe(200);

      const dbEvent = await prisma.event.findUnique({ where: { id: event.id } });
      expect(dbEvent).not.toBeNull();
      expect(dbEvent!.availableSeats).toBe(dbEvent!.totalSeats - 40);
    });
  });

  describe('DELETE /api/events/:id', () => {
    it('allows ADMIN to delete an event without bookings', async () => {
      const event = await prisma.event.create({
        data: {
          eventCode: 'DEL-1',
          name: 'Deletable Event',
          venue: 'Hall',
          category: 'Workshop',
          eventDateTime: new Date(futureDate(10)),
          ticketPrice: 20,
          totalSeats: 30,
          availableSeats: 30,
        },
      });

      const userRes = await request(app)
        .delete(`/api/events/${event.id}`)
        .set('Authorization', `Bearer ${userToken}`);
      expect(userRes.status).toBe(403);

      const unauthRes = await request(app).delete(`/api/events/${event.id}`);
      expect(unauthRes.status).toBe(401);

      const adminRes = await request(app)
        .delete(`/api/events/${event.id}`)
        .set('Authorization', `Bearer ${adminToken}`);
      expect(adminRes.status).toBe(200);

      const found = await prisma.event.findUnique({ where: { id: event.id } });
      expect(found).not.toBeNull();
      expect(found?.isDeleted).toBe(true);
    });

    it('blocks deletion with 409 Conflict when event has CONFIRMED bookings', async () => {
      const event = await prisma.event.create({
        data: {
          eventCode: 'DEL-LOCKED',
          name: 'Booked Event',
          venue: 'Arena',
          category: 'Sports',
          eventDateTime: new Date(futureDate(10)),
          ticketPrice: 40,
          totalSeats: 50,
          availableSeats: 48,
        },
      });

      await prisma.booking.create({
        data: {
          userId,
          eventId: event.id,
          ticketCount: 2,
          unitPriceAtBooking: 40,
          totalPrice: 80,
          status: 'CONFIRMED',
        },
      });

      const res = await request(app)
        .delete(`/api/events/${event.id}`)
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(409);

      const stillExists = await prisma.event.findUnique({ where: { id: event.id } });
      expect(stillExists).not.toBeNull();
    });

    it('rejects invalid event ID with 400 and nonexistent ID with 404', async () => {
      const badIdRes = await request(app)
        .delete('/api/events/invalid-uuid')
        .set('Authorization', `Bearer ${adminToken}`);
      expect(badIdRes.status).toBe(400);

      const missingRes = await request(app)
        .delete('/api/events/00000000-0000-4000-8000-000000000000')
        .set('Authorization', `Bearer ${adminToken}`);
      expect(missingRes.status).toBe(404);
    });

    it('handles referential integrity safely (409) when historical CANCELLED bookings exist', async () => {
      const event = await prisma.event.create({
        data: {
          eventCode: 'DEL-HIST',
          name: 'Historical Event',
          venue: 'Arena',
          category: 'Concert',
          eventDateTime: new Date(futureDate(10)),
          ticketPrice: 40,
          totalSeats: 50,
          availableSeats: 50,
        },
      });

      await prisma.booking.create({
        data: {
          userId,
          eventId: event.id,
          ticketCount: 2,
          unitPriceAtBooking: 40,
          totalPrice: 80,
          status: 'CANCELLED',
          cancelledAt: new Date(),
        },
      });

      const res = await request(app)
        .delete(`/api/events/${event.id}`)
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(409);
      expect(res.body).toEqual({
        error: 'Cannot delete event because booking history exists',
      });
    });
  });

  describe('POST /api/events/:id/add-seats', () => {
    it('allows ADMIN to add seats atomically while preserving booked seats and booking records', async () => {
      const event = await prisma.event.create({
        data: {
          eventCode: 'ADD-001',
          name: 'Expandable Event',
          venue: 'Grand Hall',
          category: 'Concert',
          eventDateTime: new Date(futureDate(10)),
          ticketPrice: 50,
          totalSeats: 100,
          availableSeats: 40, // 60 booked
        },
      });

      const booking = await prisma.booking.create({
        data: {
          userId,
          eventId: event.id,
          ticketCount: 60,
          unitPriceAtBooking: 50,
          totalPrice: 3000,
          status: 'CONFIRMED',
        },
      });

      const res = await request(app)
        .post(`/api/events/${event.id}/add-seats`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ additionalSeats: 20 });

      expect(res.status).toBe(200);
      expect(res.body.totalSeats).toBe(120);
      expect(res.body.availableSeats).toBe(60);

      const dbEvent = await prisma.event.findUnique({ where: { id: event.id } });
      expect(dbEvent?.totalSeats).toBe(120);
      expect(dbEvent?.availableSeats).toBe(60);

      const dbBooking = await prisma.booking.findUnique({ where: { id: booking.id } });
      expect(dbBooking?.ticketCount).toBe(60);
      expect(Number(dbBooking?.totalPrice)).toBe(3000);
    });

    it('rejects unauthenticated (401) and USER (403) requests', async () => {
      const event = await prisma.event.create({
        data: {
          eventCode: 'ADD-AUTH',
          name: 'Auth Event',
          venue: 'Hall',
          category: 'Concert',
          eventDateTime: new Date(futureDate(10)),
          ticketPrice: 30,
          totalSeats: 50,
          availableSeats: 50,
        },
      });

      const unauthRes = await request(app)
        .post(`/api/events/${event.id}/add-seats`)
        .send({ additionalSeats: 10 });
      expect(unauthRes.status).toBe(401);

      const userRes = await request(app)
        .post(`/api/events/${event.id}/add-seats`)
        .set('Authorization', `Bearer ${userToken}`)
        .send({ additionalSeats: 10 });
      expect(userRes.status).toBe(403);
    });

    it('rejects invalid additionalSeats, non-object bodies, invalid UUID, and nonexistent event', async () => {
      const event = await prisma.event.create({
        data: {
          eventCode: 'ADD-VAL',
          name: 'Validation Event',
          venue: 'Hall',
          category: 'Concert',
          eventDateTime: new Date(futureDate(10)),
          ticketPrice: 30,
          totalSeats: 50,
          availableSeats: 50,
        },
      });

      const badIdRes = await request(app)
        .post('/api/events/not-a-uuid/add-seats')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ additionalSeats: 5 });
      expect(badIdRes.status).toBe(400);

      const missingRes = await request(app)
        .post(`/api/events/${event.id}/add-seats`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({});
      expect(missingRes.status).toBe(400);

      for (const badValue of [0, -5, 2.5, '10']) {
        const res = await request(app)
          .post(`/api/events/${event.id}/add-seats`)
          .set('Authorization', `Bearer ${adminToken}`)
          .send({ additionalSeats: badValue });
        expect(res.status).toBe(400);
      }

      const arrayBodyRes = await request(app)
        .post(`/api/events/${event.id}/add-seats`)
        .set('Authorization', `Bearer ${adminToken}`)
        .set('Content-Type', 'application/json')
        .send('[]');
      expect(arrayBodyRes.status).toBe(400);

      const notFoundRes = await request(app)
        .post('/api/events/00000000-0000-4000-8000-000000000000/add-seats')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ additionalSeats: 10 });
      expect(notFoundRes.status).toBe(404);
    });

    it('serializes concurrent add-seats requests without losing updates', async () => {
      const event = await prisma.event.create({
        data: {
          eventCode: 'ADD-RACE',
          name: 'Concurrent Add Seats',
          venue: 'Arena',
          category: 'Concert',
          eventDateTime: new Date(futureDate(10)),
          ticketPrice: 40,
          totalSeats: 50,
          availableSeats: 20,
        },
      });

      const responses = await Promise.all([
        request(app)
          .post(`/api/events/${event.id}/add-seats`)
          .set('Authorization', `Bearer ${adminToken}`)
          .send({ additionalSeats: 10 }),
        request(app)
          .post(`/api/events/${event.id}/add-seats`)
          .set('Authorization', `Bearer ${adminToken}`)
          .send({ additionalSeats: 15 }),
        request(app)
          .post(`/api/events/${event.id}/add-seats`)
          .set('Authorization', `Bearer ${adminToken}`)
          .send({ additionalSeats: 5 }),
      ]);

      expect(responses.every((r) => r.status === 200)).toBe(true);

      const dbEvent = await prisma.event.findUnique({ where: { id: event.id } });
      expect(dbEvent?.totalSeats).toBe(80);
      expect(dbEvent?.availableSeats).toBe(50);
    });

    it('serializes concurrent add-seats and booking while maintaining seat consistency', async () => {
      const event = await prisma.event.create({
        data: {
          eventCode: 'ADD-BOOK-RACE',
          name: 'Add Seats + Book Race',
          venue: 'Arena',
          category: 'Concert',
          eventDateTime: new Date(futureDate(10)),
          ticketPrice: 40,
          totalSeats: 50,
          availableSeats: 10,
        },
      });

      const [addRes, bookRes] = await Promise.all([
        request(app)
          .post(`/api/events/${event.id}/add-seats`)
          .set('Authorization', `Bearer ${adminToken}`)
          .send({ additionalSeats: 20 }),
        request(app)
          .post(`/api/events/${event.id}/book`)
          .set('Authorization', `Bearer ${userToken}`)
          .send({ ticketCount: 5 }),
      ]);

      expect(addRes.status).toBe(200);
      expect(bookRes.status).toBe(201);

      const dbEvent = await prisma.event.findUnique({ where: { id: event.id } });
      expect(dbEvent?.totalSeats).toBe(70);
      expect(dbEvent?.availableSeats).toBe(25);
    });
  });
});
