import { execFileSync } from "node:child_process";
import { assess } from "../m627/ci-evidence.mjs";

// Independent local admission preflight; never emits a hosted required check.
export function assessCurrentMain(input, repository) {
  const main = input.expected?.currentMain;
  if (!/^[a-f0-9]{40}$/.test(main || ""))
    return { verdict: "FAIL", failures: ["CURRENT_MAIN_IDENTITY_REQUIRED"] };
  try {
    execFileSync(
      "git",
      ["merge-base", "--is-ancestor", main, input.expected.head],
      {
        cwd: repository,
        stdio: "pipe",
      },
    );
  } catch {
    return { verdict: "FAIL", failures: ["OUTDATED_OR_UNRELATED_BASE"] };
  }
  return assess(input, repository);
}
