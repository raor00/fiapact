/**
 * Extension resolution for the bolívar lane's unit tests.
 *
 * Why this file exists (audit finding, 2026-11-28): the lane imports `./config`,
 * `./amounts` and friends **without** an extension, because that is what TypeScript
 * "bundler" resolution and Next itself use. Node's ESM loader requires an explicit
 * extension, so `node --test lib/rails/bolivar/__tests__/*.test.ts` alone fails with
 * ERR_MODULE_NOT_FOUND, and `--experimental-specifier-resolution=node` does not help
 * (it does not add `.ts` candidates). Adding `.ts` to every import would force a
 * shared `tsconfig.json` edit (`allowImportingTsExtensions`) and still be rewritten by
 * the bundler: not worth it for a test runner.
 *
 * So the lane carries its own resolver. It is the same single sync hook already used
 * by the Coco rail tests, copied here so the bolívar suite has no dependency on
 * another lane's directory and remains runnable on its own.
 *
 * Exact command (from `apps/web`), no dependencies, no build step:
 *
 *   node --import ./lib/rails/bolivar/__tests__/resolve-ts.mjs \
 *     --test 'lib/rails/bolivar/__tests__/*.test.ts'
 *
 * Either the quoted glob (Node expands it) or the shell-expanded file list works.
 */

import { existsSync } from "node:fs";
import { registerHooks } from "node:module";
import { fileURLToPath } from "node:url";

const isRelative = (specifier) => specifier.startsWith("./") || specifier.startsWith("../");
const hasExtension = (specifier) => /\.[cm]?[jt]sx?$/.test(specifier);
const CANDIDATE_SUFFIXES = [".ts", ".tsx", "/index.ts"];

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (isRelative(specifier) && !hasExtension(specifier) && context.parentURL) {
      for (const suffix of CANDIDATE_SUFFIXES) {
        const candidate = new URL(`${specifier}${suffix}`, context.parentURL);
        if (existsSync(fileURLToPath(candidate))) {
          return nextResolve(candidate.href, context);
        }
      }
    }
    return nextResolve(specifier, context);
  },
});
