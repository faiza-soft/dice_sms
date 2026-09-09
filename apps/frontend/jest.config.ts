import type { Config } from 'jest';
import nextJest from 'next/jest.js';

// next/jest handles the SWC transform, CSS/image mocking, and env-file
// loading that a hand-rolled ts-jest config would otherwise have to
// duplicate — same reasoning as the backend's plain ts-jest setup, just the
// Next.js-specific equivalent.
const createJestConfig = nextJest({ dir: './' });

const config: Config = {
  testEnvironment: 'jsdom',
  setupFilesAfterEnv: ['<rootDir>/jest.setup.ts'],
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/src/$1',
  },
  // e2e/ is Playwright's own suite (`npm run test:e2e`), driven by a real
  // browser against the running dev stack — a different `test`/`expect`
  // than Jest's, so it has to be excluded here rather than picked up as a
  // (broken) unit test.
  testPathIgnorePatterns: ['<rootDir>/.next/', '<rootDir>/node_modules/', '<rootDir>/e2e/'],
  // Without this, jest-haste-map also scans .next/standalone's bundled copy
  // of package.json (left over from `next build`) and collides with the
  // real one on the "@odosms/frontend" name — this is what actually
  // silences that, testPathIgnorePatterns alone doesn't cover module
  // resolution scanning.
  modulePathIgnorePatterns: ['<rootDir>/.next/'],
};

export default createJestConfig(config);
