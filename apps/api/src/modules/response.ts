import type { Response } from "express";

export function success<T>(res: Response, data: T, status = 200) {
  res.status(status).json({
    data,
    meta: { requestId: res.locals.requestId },
  });
}

export function paginated<T>(
  res: Response,
  data: T[],
  page: number,
  limit: number,
  total: number,
) {
  res.json({
    data,
    meta: {
      requestId: res.locals.requestId,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    },
  });
}
