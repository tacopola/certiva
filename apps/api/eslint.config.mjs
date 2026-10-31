import js from "@eslint/js";
import globals from "globals";
import tseslint from "typescript-eslint";
import { defineConfig, globalIgnores } from "eslint/config";

export default defineConfig([
  globalIgnores(["node_modules/**", "uploads/**", "uploads-test/**"]),
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: { globals: globals.node },
    rules: {
      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_" },
      ],
      // All database access goes through @certiva/db
      "no-restricted-imports": [
        "error",
        {
          paths: [
            { name: "pg", message: "Use @certiva/db." },
            { name: "drizzle-orm", message: "Import query helpers from @certiva/db." },
          ],
          patterns: [{ group: ["drizzle-orm/*"], message: "Use @certiva/db." }],
        },
      ],
    },
  },
]);
