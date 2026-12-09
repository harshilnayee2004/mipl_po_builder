/** Fail closed before a seed/reset helper can touch a non-test database. */
export function assertTestDatabaseUrl(databaseUrl: string | undefined, source = 'test data script'): void {
  if (!databaseUrl) {
    throw new Error(`[Seed safety] Refusing to run ${source}: DATABASE_URL is not set.`);
  }

  let databaseName = '';
  try {
    databaseName = decodeURIComponent(new URL(databaseUrl).pathname.replace(/^\//, ''));
  } catch {
    throw new Error(`[Seed safety] Refusing to run ${source}: DATABASE_URL is not a valid PostgreSQL URL.`);
  }

  if (!databaseName.endsWith('_test')) {
    throw new Error(
      `[Seed safety] Refusing to run ${source}: database name "${databaseName || '(empty)'}" must end with "_test".`
    );
  }
}
