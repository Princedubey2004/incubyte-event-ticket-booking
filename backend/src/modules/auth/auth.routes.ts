import { NextFunction, Request, Response, Router } from 'express';
import { loginUser, registerUser } from './auth.service';
import { validateLoginInput, validateRegisterInput } from './auth.validation';

export const authRouter = Router();

authRouter.post(
  '/register',
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const input = validateRegisterInput(req.body);
      const result = await registerUser(input);
      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  }
);

authRouter.post(
  '/login',
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const input = validateLoginInput(req.body);
      const result = await loginUser(input);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  }
);
