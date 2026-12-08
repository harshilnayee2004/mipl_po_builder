import { Request, Response, NextFunction } from 'express';

export interface AppError extends Error {
  statusCode?: number;
}

export const errorHandler = (
  err: AppError & { type?: string },
  _req: Request,
  res: Response,
  _next: NextFunction
): void => {
  // Phase 6A step 3: never leak stack traces (or internal error details for
  // 5xx) in responses — stacks are only logged on the server.
  let statusCode = err.statusCode || 500;
  let message = err.message || 'Internal Server Error';

  if ((err as any).type === 'entity.parse.failed' || err instanceof SyntaxError) {
    statusCode = 400;
    message = 'Invalid JSON in request body';
  }

  console.error(`[Error] ${statusCode} - ${message}`);
  if (process.env.NODE_ENV !== 'production' && err.stack) {
    console.error(err.stack);
  }

  if (statusCode >= 500) {
    message =
      process.env.NODE_ENV === 'production' ? 'Internal Server Error' : message;
  }

  res.status(statusCode).json({
    success: false,
    error: message,
  });
};
