export class AppError extends Error {
  constructor(message, statusCode = 500) {
    super(message);
    this.statusCode = statusCode;
    this.isOperational = true;
    this.name = this.constructor.name;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

function formatZodIssues(issues = []) {
  return issues.map((issue) => ({
    field: issue.path.join(".") || "body",
    message: issue.message,
  }));
}

export class ValidationError extends AppError {
  constructor(message = "Validation Error", details = null) {
    super(message, 400);
    if (details) {
      this.details = details;
    }
  }

  static fromZodError(zodError) {
    const details = formatZodIssues(zodError?.issues);
    return new ValidationError(details[0]?.message || "Validation Error", details);
  }
}

export class AuthError extends AppError {
  constructor(message = "Authentication Error") {
    super(message, 401);
  }
}

export class ForbiddenError extends AppError {
  constructor(message = "Forbidden") {
    super(message, 403);
  }
}

export class NotFoundError extends AppError {
  constructor(message = "Resource not found") {
    super(message, 404);
  }
}

export class ConflictError extends AppError {
  constructor(message = "Resource already exists") {
    super(message, 409);
  }
}

const PG_ERROR_MAP = {
  "23505": { statusCode: 409, message: "Resource already exists" },
  "23503": { statusCode: 400, message: "Invalid reference to related resource" },
  "23502": { statusCode: 400, message: "Missing required field" },
  "22P02": { statusCode: 400, message: "Invalid input format" },
};

const JWT_ERROR_NAMES = new Set([
  "JsonWebTokenError",
  "TokenExpiredError",
  "NotBeforeError",
]);

function normalizeError(err) {
  if (err instanceof AppError) {
    return {
      statusCode: err.statusCode,
      message: err.message,
      details: err.details,
      isOperational: true,
    };
  }

  if (err?.name === "ZodError" && Array.isArray(err.issues)) {
    const validationError = ValidationError.fromZodError(err);
    return {
      statusCode: validationError.statusCode,
      message: validationError.message,
      details: validationError.details,
      isOperational: true,
    };
  }

  if (err?.code && PG_ERROR_MAP[err.code]) {
    const mapped = PG_ERROR_MAP[err.code];
    return { statusCode: mapped.statusCode, message: mapped.message, isOperational: true };
  }

  if (JWT_ERROR_NAMES.has(err?.name)) {
    return { statusCode: 401, message: "Invalid or expired token", isOperational: true };
  }

  if (err instanceof SyntaxError && err.status === 400 && "body" in err) {
    return { statusCode: 400, message: "Invalid JSON payload", isOperational: true };
  }

  return { statusCode: 500, message: "Internal server error", isOperational: false };
}

/**
 * Middleware for unmatched routes; forwards a 404 error to applicationErrorHandler.
 */
export function notFoundHandler(req, res, next) {
  next(new NotFoundError(`Route ${req.method} ${req.originalUrl} not found`));
}

/**
 * Global Express error-handling middleware (must keep 4 parameters).
 */
export function applicationErrorHandler(err, req, res, next) {
  if (res.headersSent) {
    return next(err);
  }

  const { statusCode, message, details, isOperational } = normalizeError(err);

  if (!isOperational) {
    console.error("Unhandled error:", err);
  }

  res.status(statusCode).json({
    success: false,
    error: {
      message,
      statusCode,
      ...(details ? { details } : {}),
    },
  });
}