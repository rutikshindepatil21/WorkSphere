import type { Request, Response, NextFunction } from "express";

export type ApiErrorCode =
  | "VALIDATION_ERROR"
  | "UNAUTHENTICATED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "CONFLICT"
  | "RATE_LIMITED"
  | "PROVIDER_ERROR"
  | "INTERNAL_ERROR";

export class HttpError extends Error {
  constructor(
    public status: number,
    public code: ApiErrorCode,
    message: string,
  ) {
    super(message);
  }
}

export function requestId(req: Request, res: Response, next: NextFunction) {
  const incoming = req.header("x-request-id");
  const id = incoming && /^[a-zA-Z0-9._-]{1,128}$/.test(incoming)
    ? incoming
    : crypto.randomUUID();
  req.headers["x-request-id"] = id;
  res.setHeader("x-request-id", id);
  res.locals.requestId = id;
  next();
}

export function notFound(req: Request, _res: Response, next: NextFunction) {
  next(new HttpError(404, "NOT_FOUND", `Route ${req.method} ${req.path} was not found`));
}

export function errorHandler(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction,
) {
  const httpError = err instanceof HttpError
    ? err
    : new HttpError(500, "INTERNAL_ERROR", "An unexpected error occurred");
  if (httpError.status >= 500) {
    console.error(JSON.stringify({
      level: "error",
      requestId: res.locals.requestId,
      method: req.method,
      path: req.path,
      message: err instanceof Error ? err.message : "unknown",
    }));
  }
  res.status(httpError.status).json({
    error: {
      code: httpError.code,
      message: httpError.message,
      requestId: res.locals.requestId,
    },
  });
}
