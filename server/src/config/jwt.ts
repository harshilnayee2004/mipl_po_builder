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
