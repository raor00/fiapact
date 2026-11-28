/**
 * Extension resolution for the rail unit tests.
 *
 * The app imports `./config` without an extension (TypeScript "bundler"
 * resolution, which is what Next itself uses), while Node's ESM loader requires
 * an explicit one. Registering a single sync resolve hook lets the same source
 * files run unchanged under `node --test` — no build step, no dependency, no
 * second copy of the code.
 *
 * Usage (from `apps/web`): `node --import ./lib/rails/coco/__tests__/resolve-ts.mjs --test ...`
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
