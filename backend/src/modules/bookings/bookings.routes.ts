import { NextFunction, Request, Response, Router } from 'express';
import { authenticate } from '../../middleware/authMiddleware';
import { cancelBooking, getMyBookings } from './bookings.service';
import { validateUuid } from './bookings.validation';

export const bookingsRouter = Router();

bookingsRouter.get(
  '/me',
  authenticate,
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const bookings = await getMyBookings(req.user!.userId);
      res.status(200).json(bookings);
    } catch (err) {
      next(err);
    }
  }
);

bookingsRouter.post(
  '/:id/cancel',
  authenticate,
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const bookingId = validateUuid(req.params.id, 'booking');
      const cancelled = await cancelBooking(req.user!.userId, bookingId);
      res.status(200).json(cancelled);
    } catch (err) {
      next(err);
    }
  }
);
