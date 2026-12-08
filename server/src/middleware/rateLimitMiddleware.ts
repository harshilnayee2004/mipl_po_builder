import rateLimit from 'express-rate-limit';

/**
 * Phase 6A step 2: rate limiting for sensitive endpoints.
 * Default: 10 requests per 15 minutes per IP.
 *
 * In the automated test environment the limiters are skipped (the existing
 * suites log in many times from one IP) unless RATE_LIMIT_IN_TESTS=true —
 * the hardening tests set that flag to prove the limit triggers. In real
 * runs (NODE_ENV !== 'test') the limits always apply.
 */
function skipInTests(): boolean {
  return process.env.NODE_ENV === 'test' && process.env.RATE_LIMIT_IN_TESTS !== 'true';
}

const tooManyMessage = {
  success: false,
  error: 'Too many attempts. Please try again later.',
};

export const loginRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: () => {
    const parsed = parseInt(process.env.LOGIN_RATE_LIMIT_MAX || '10', 10);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 10;
  },
  standardHeaders: true,
  legacyHeaders: false,
  skip: skipInTests,
  message: tooManyMessage,
});

export const passwordRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  skip: skipInTests,
  message: tooManyMessage,
});

export const emailRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  skip: skipInTests,
  message: tooManyMessage,
});
