import type { NextFunction, Request, RequestHandler, Response } from 'express';

/**
 * Express 4's RequestHandler type expects a function returning void, not a
 * Promise — passing an async function directly compiles but throws inside it
 * become an unhandled rejection instead of reaching error-handling
 * middleware. This wraps the async handler in a synchronous one and routes
 * any rejection that escapes its own try/catch to `next`.
 */
export function asyncHandler(
  // `Promise<unknown>`, not `Promise<void>` — several handlers `return
  // res.status(...).json(...)` as an early-exit, which makes their own
  // return type `Promise<Response>`, not `Promise<void>`.
  fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>,
): RequestHandler {
  return (req, res, next) => {
    void fn(req, res, next).catch(next);
  };
}
