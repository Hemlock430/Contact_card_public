import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      // Standard convention: identifiers prefixed with `_` are intentionally
      // unused (e.g. function params kept for signature compatibility, ignored
      // catch bindings, etc.). Honor that convention instead of flagging them.
      "@typescript-eslint/no-unused-vars": [
        "warn",
        {
          argsIgnorePattern: "^_",
          varsIgnorePattern: "^_",
          caughtErrorsIgnorePattern: "^_",
          destructuredArrayIgnorePattern: "^_",
          ignoreRestSiblings: true,
        },
      ],
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Archive / backup / scaffold directories that are not part of the live
    // Next.js app. Linting these produces hundreds of false errors that
    // don't reflect the actual shipping codebase.
    "workdir/**",
    "skills/**",
    "download/**",
    "upload/**",
    "_quarantine/**",
    "examples/**",
    "mini-services/**",
    "scripts/**",
  ]),
]);

export default eslintConfig;
