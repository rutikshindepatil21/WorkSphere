import type { Request, Response, NextFunction } from "express";
import type { ZodType } from "zod";
import { HttpError } from "../lib/http.js";

export function validateBody(schema: ZodType) {
  return (req: Request, _res: Response, next: NextFunction) => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      const message = result.error.issues.map((issue) =>
        `${issue.path.join(".") || "body"}: ${issue.message}`
      ).join("; ");
      return next(new HttpError(400, "VALIDATION_ERROR", message));
    }
    req.body = result.data;
    next();
  };
}

export function validateParams(schema: ZodType) {
  return (req: Request, _res: Response, next: NextFunction) => {
    const result = schema.safeParse(req.params);
    if (!result.success) {
      return next(new HttpError(400, "VALIDATION_ERROR", "Invalid route parameters"));
    }
    req.params = result.data as Request["params"];
    next();
  };
}
