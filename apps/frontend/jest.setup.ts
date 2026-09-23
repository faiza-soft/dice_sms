import '@testing-library/jest-dom';

// NEXT_PUBLIC_GOOGLE_CLIENT_ID isn't set in local dev (Google OAuth isn't
// configured — GoogleSignInButton renders null without it), but
// GoogleSignInButton.spec.tsx needs it set to exercise the button's real
// error-handling logic. A .env.test file doesn't reliably reach here: Jest
// runs each test file in its own worker process, and env mutations
// next/jest's loadEnvConfig makes while resolving the config in the main
// process don't propagate to already-spawned workers. setupFilesAfterEnv
// scripts, by contrast, run inside each worker before that worker's test
// file is required, so this is the one that actually takes effect.
// Unconditional, not `??=`: next/jest's own env loading sets this to an
// empty string (not undefined) per-worker, which `??=` would not overwrite.
if (!process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID) {
  process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID = 'test-google-client-id';
}
