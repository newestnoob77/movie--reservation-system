import { ValidationError } from "../middleware/ApplicationErrorHandler.js";

/**
 * Validates input against a Zod schema and returns the parsed data,
 * or throws a ValidationError formatted for applicationErrorHandler.
 */
export function validate(schema, data) {
  const parsed = schema.safeParse(data);
  if (!parsed.success) {
    throw ValidationError.fromZodError(parsed.error);
  }
  return parsed.data;
}
