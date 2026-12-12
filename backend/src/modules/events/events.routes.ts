import { Role } from '@prisma/client';
import { NextFunction, Request, Response, Router } from 'express';
import { authenticate, authorize } from '../../middleware/authMiddleware';
import {
  createEvent,
  deleteEvent,
  listUpcomingEvents,
  searchEvents,
  updateEvent,
} from './events.service';
import {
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
