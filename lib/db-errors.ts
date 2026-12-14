/**
 * Safe, user-facing validation or business-rule error thrown inside transactional
 * mutations without exposing underlying database or driver errors.
 */
export class DomainValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DomainValidationError";
  }
}

/**
 * Extracts a PostgreSQL SQLSTATE error code (`23505`, `23503`, etc.) from
 * Drizzle/Neon driver errors or wrapped `cause` chains.
 */
export function getPgErrorCode(error: unknown): string | undefined {
  let current: unknown = error;
  for (
    let depth = 0;
    depth < 4 && current && typeof current === "object";
    depth++
  ) {
    const record = current as { code?: unknown; cause?: unknown };
    if (typeof record.code === "string") {
      return record.code;
    }
    current = record.cause;
  }
  return undefined;
}
