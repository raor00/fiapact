/**
 * Which program source the SDK checks are allowed to trust.
 *
 * Other lanes work in the same repository at the same time, and `lib.rs` /
 * `state.rs` are routinely dirty for hours while a handler is being written. The
 * SDK, however, may only claim to mirror what is **committed**: a check that reads
 * the working tree turns every in-progress edit into a false failure for this lane,
 * and a check that trusts it could also bless a layout that never landed.
 *
 * So every check reads `HEAD:<path>` when git can resolve it, and falls back to the
 * working tree only when it cannot (no git, no commit yet). When the two differ,
 * the scripts print an informational note naming the divergence, so nobody mistakes
 * silence for agreement.
 *
 * Dependency-free: `node:child_process` and `node:fs` are builtins.
 */

import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

/**
 * Read one repository file at `HEAD` and in the working tree.
 *
 * Returns `{ committed, workingTree, diverged }`, where `committed` is the HEAD
 * content (or the working tree when git cannot answer) and `diverged` says whether
 * HEAD and the working tree actually differ.
 */
export async function readProgramSource(repoRoot, relativePath) {
  const workingTree = await readFile(join(repoRoot, relativePath), "utf8");
  let committed = null;
  try {
    committed = execFileSync("git", ["show", `HEAD:${relativePath}`], {
      cwd: repoRoot,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
  } catch {
    committed = null;
  }
  if (committed === null) {
    return { committed: workingTree, workingTree, diverged: false, source: "worktree" };
  }
  return {
    committed,
    workingTree,
    diverged: committed !== workingTree,
    source: "HEAD",
  };
}

/** One-line note for the console when the working tree is ahead of HEAD. */
export function divergenceNote(relativePath, result) {
  if (!result.diverged) return null;
  return `note ${relativePath} differs from HEAD — checks use the committed source; uncommitted program edits are not covered yet`;
}
