import { Role } from '@prisma/client';
import { NextFunction, Request, Response, Router } from 'express';
import { authenticate, authorize } from '../../middleware/authMiddleware';
import { bookEvent } from '../bookings/bookings.service';
import { validateBookEventInput, validateUuid } from '../bookings/bookings.validation';
import {
  addSeatsToEvent,
  createEvent,
  deleteEvent,
  listUpcomingEvents,
  searchEvents,
  updateEvent,
} from './events.service';
import {
  validateAddSeatsInput,
  validateCreateEventInput,
  validateEventId,
  validateSearchEventsQuery,
  validateUpdateEventInput,
} from './events.validation';

export const eventsRouter = Router();

eventsRouter.post(
  '/',
  authenticate,
  authorize(Role.ADMIN),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const input = validateCreateEventInput(req.body);
      const created = await createEvent(input);
      res.status(201).json(created);
    } catch (err) {
      next(err);
    }
  }
);

eventsRouter.get(
  '/',
  authenticate,
  async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const events = await listUpcomingEvents();
      res.status(200).json(events);
    } catch (err) {
      next(err);
    }
  }
);

eventsRouter.get(
  '/search',
  authenticate,
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const filters = validateSearchEventsQuery(req.query as Record<string, unknown>);
      const events = await searchEvents(filters);
      res.status(200).json(events);
    } catch (err) {
      next(err);
    }
  }
);

eventsRouter.put(
  '/:id',
  authenticate,
  authorize(Role.ADMIN),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = validateEventId(req.params.id);
      const input = validateUpdateEventInput(req.body);
      const updated = await updateEvent(id, input);
      res.status(200).json(updated);
    } catch (err) {
      next(err);
    }
  }
);

eventsRouter.delete(
  '/:id',
  authenticate,
  authorize(Role.ADMIN),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = validateEventId(req.params.id);
      await deleteEvent(id);
      res.status(200).json({ message: 'Event deleted successfully' });
    } catch (err) {
      next(err);
    }
  }
);

eventsRouter.post(
  '/:id/book',
  authenticate,
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const eventId = validateUuid(req.params.id, 'event');
      const { ticketCount } = validateBookEventInput(req.body);
      const booking = await bookEvent(req.user!.userId, eventId, ticketCount);
      res.status(201).json(booking);
    } catch (err) {
      next(err);
    }
  }
);

eventsRouter.post(
  '/:id/add-seats',
  authenticate,
  authorize(Role.ADMIN),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const eventId = validateEventId(req.params.id);
      const { additionalSeats } = validateAddSeatsInput(req.body);
      const updated = await addSeatsToEvent(eventId, additionalSeats);
      res.status(200).json(updated);
    } catch (err) {
      next(err);
    }
  }
);
