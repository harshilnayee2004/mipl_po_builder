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

/** Phase 6A step 2: token expiry from JWT_EXPIRES_IN (default 8h). */
export function getJwtExpiresIn(): string {
  const value = (process.env.JWT_EXPIRES_IN || '8h').trim();
  return value || '8h';
}

/** Approximate millisecond lifetime for the matching cookie maxAge. */
export function getJwtExpiryMs(): number {
  const match = /^(\d+)\s*([smhd])$/i.exec(getJwtExpiresIn());
  if (!match) return 8 * 60 * 60 * 1000;
  const amount = parseInt(match[1], 10);
  const unit = match[2].toLowerCase();
  const mult = unit === 's' ? 1000 : unit === 'm' ? 60 * 1000 : unit === 'h' ? 60 * 60 * 1000 : 24 * 60 * 60 * 1000;
  return amount * mult;
}
