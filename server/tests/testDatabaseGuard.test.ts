import { describe, expect, it } from 'vitest';
import { assertTestDatabaseUrl } from '../src/utils/testDatabaseGuard';

describe('test database seed safety', () => {
  it('allows a database whose name ends in _test', () => {
    expect(() => assertTestDatabaseUrl('postgresql://user:pass@localhost:5432/po_builder_test')).not.toThrow();
  });

  it('refuses a database whose name does not end in _test', () => {
    expect(() => assertTestDatabaseUrl('postgresql://user:pass@localhost:5432/po_builder')).toThrow(
      'must end with "_test"'
    );
  });

  it('refuses a missing or malformed database URL', () => {
    expect(() => assertTestDatabaseUrl(undefined)).toThrow('DATABASE_URL is not set');
    expect(() => assertTestDatabaseUrl('not-a-url')).toThrow('not a valid PostgreSQL URL');
  });
});
