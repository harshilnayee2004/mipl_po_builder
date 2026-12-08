/**
 * Validate and return JWT_SECRET from environment.
 * Refuses to allow startup or token operations if missing or shorter than 32 characters.
 */
export function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.trim().length < 32) {
    throw new Error(
      '[Security] Fatal: JWT_SECRET environment variable must be set and at least 32 characters long.'
    );
  }
  return secret;
}

/**
 * Phase 6A step 1: fail-fast startup check. There is deliberately NO
 * hardcoded fallback secret anywhere in the server — if JWT_SECRET is
 * missing or shorter than 32 characters the process must not start,
 * connect to the database, or issue tokens.
 */
export function assertJwtSecretConfigured(): void {
  getJwtSecret();
}
