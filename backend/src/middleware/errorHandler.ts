import { Request, Response, NextFunction } from 'express';
import { env } from '../config/env';

export class AppError extends Error {
  statusCode: number;
  fieldErrors?: Record<string, string>;

  constructor(statusCode: number, message: string, fieldErrors?: Record<string, string>) {
    super(message);
    this.statusCode = statusCode;
    this.fieldErrors = fieldErrors;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export const notFound = (req: Request, _res: Response, next: NextFunction) => {
  const err = new AppError(404, `Not Found - ${req.originalUrl}`);
  next(err);
};

export const errorHandler = (err: any, _req: Request, res: Response, _next: NextFunction) => {
  const status = err.statusCode || 500;
  const rawMessage = err.message || 'Internal Server Error';
  if (status >= 500) {
    console.error(err);
  }
  const message = status >= 500 && env.NODE_ENV === 'production' ? 'Internal Server Error' : rawMessage;
  res.status(status).json({
    error: message,
    ...(err.fieldErrors ? { fieldErrors: err.fieldErrors } : {}),
  });
};
