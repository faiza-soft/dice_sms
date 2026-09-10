import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      // Fires ~12x on the same benign pattern: a fetch-on-mount effect
      // whose fetch helper flips a `loading` flag synchronously. The
      // one-extra-render cost is negligible here; the real cleanup is the
      // shared `usePaginatedList` hook (docs/CODE_REVIEW.md A-2) that
      // replaces all of them. Warning, not error, until then.
      "react-hooks/set-state-in-effect": "warn",
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
