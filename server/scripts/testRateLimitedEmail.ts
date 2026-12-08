import dotenv from 'dotenv';
import path from 'path';

// Load .env
dotenv.config({ path: path.join(__dirname, '../.env') });

import {
  parseRecipientEmails,
  RateLimiter,
} from '../src/services/emailService';

async function runTests() {
  console.log('--- Testing Comma-Separated Email Parsing ---');

  const test1 = parseRecipientEmails(' user1@test.com, user2@test.com , user3@test.com ');
  console.log('Test 1 (comma-separated string):', test1);
  if (test1.length !== 3 || test1[0] !== 'user1@test.com' || test1[2] !== 'user3@test.com') {
    throw new Error('Test 1 failed!');
  }

  const test2 = parseRecipientEmails(['user1@test.com, user2@test.com', 'user3@test.com']);
  console.log('Test 2 (array of strings):', test2);
  if (test2.length !== 3) {
    throw new Error('Test 2 failed!');
  }

  const test3 = parseRecipientEmails('user1@test.com, user1@test.com, recipient_email@gmail.com');
  console.log('Test 3 (deduplication & placeholder filtering):', test3);
  if (test3.length !== 1 || test3[0] !== 'user1@test.com') {
    throw new Error('Test 3 failed!');
  }

  console.log('\n--- Testing Rate Limiter (Max 5/min limit) ---');
  process.env.EMAIL_RATE_LIMIT_PER_MINUTE = '5';
  const limiter = new RateLimiter();
  limiter.reset();

  const startTime = Date.now();
  console.log('Acquiring 5 slots (should be instant)...');
  for (let i = 1; i <= 5; i++) {
    const waitMs = await limiter.acquireSlot();
    console.log(`Slot ${i}: waited ${waitMs}ms, total elapsed: ${Date.now() - startTime}ms`);
  }

  console.log(`Active window count: ${limiter.getActiveWindowCount()}`);
  if (limiter.getActiveWindowCount() !== 5) {
    throw new Error(`Expected 5 active items in window, got ${limiter.getActiveWindowCount()}`);
  }

  console.log('\n✅ All tests passed successfully!');
}

runTests().catch((err) => {
  console.error('❌ Test failed:', err);
  process.exit(1);
});
