/**
 * Explicit safety guard ensuring tests never connect to production
 * or Atlas (mongodb+srv://) databases.
 *
 * - In CI (CI=true or GITHUB_ACTIONS=true), MONGODB_URI is required and must
 *   point to the ephemeral local MongoDB test database (petal_ci_test).
 * - Outside CI, running without MONGODB_URI is allowed so non-integration
 *   unit tests can run and DB tests skip cleanly; if MONGODB_URI is set
 *   (including in NODE_ENV=test), it must still point to the local ephemeral
 *   test database and never use mongodb+srv://.
 */
const uri = process.env.MONGODB_URI?.trim() ?? '';
const isCi = process.env.CI === 'true' || process.env.GITHUB_ACTIONS === 'true';

function assertLocalTestDbUri(rawUri: string): void {
  let parsed: URL | null = null;
  try {
    parsed = new URL(rawUri);
  } catch {
    parsed = null;
  }

  const isSrv =
    parsed?.protocol === 'mongodb+srv:' || rawUri.toLowerCase().startsWith('mongodb+srv://');
  const isLocalHost = parsed?.hostname === '127.0.0.1' || parsed?.hostname === 'localhost';
  const isExpectedDb = parsed?.pathname === '/petal_ci_test';

  if (!parsed || isSrv || parsed.protocol !== 'mongodb:' || !isLocalHost || !isExpectedDb) {
    throw new Error(
      'Refusing to run tests: MONGODB_URI must point to local ephemeral test DB mongodb://127.0.0.1:27017/petal_ci_test (mongodb+srv and non-local hosts are forbidden).',
    );
  }
}

if (isCi) {
  if (!uri) {
    throw new Error(
      'Refusing to run tests in CI: MONGODB_URI is missing. Expected mongodb://127.0.0.1:27017/petal_ci_test.',
    );
  }
  assertLocalTestDbUri(uri);
} else if (uri) {
  assertLocalTestDbUri(uri);
}
