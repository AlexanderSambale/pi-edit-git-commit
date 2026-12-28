import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";

interface ExtensionSettings {
  "edit-git-commit"?: {
    willCommit?: boolean
    toolNames?: string[]
    author?: string
  }
}

function notifyCommit (willCommit: boolean, ctx: ExtensionContext) {
  if (willCommit) {
    ctx.ui.notify(`All changes will now be automatically commited.`, "info");
    return
  }
  ctx.ui.notify(`No changes will be automatically commited.`, "info");
}

const DEFAULT_TOOL_NAMES = ["edit", "write"];

export default function (pi: ExtensionAPI) {
  let willCommit = false;
  let toolNames: string[] = DEFAULT_TOOL_NAMES;
  let commitAuthor = "";

  pi.on("session_start", async (_, ctx) => {
    const settings = pi.getSettings() as ExtensionSettings;
    const section = settings["edit-git-commit"];
    willCommit = section?.willCommit ?? false;
    commitAuthor = section?.author ?? "";
    // Set dedupes defaults and configured tool names, e.g. a config listing "edit" twice.
    toolNames = [...new Set(DEFAULT_TOOL_NAMES.concat(section?.toolNames ?? []))];
    notifyCommit(willCommit, ctx);
  });

  pi.registerCommand("willCommit", {
		description: "Toggles the willCommit boolean. On true it will commit every change after a edit or write.",
		handler: async (_, ctx) => {
      willCommit = !willCommit;
      notifyCommit(willCommit, ctx);
		},
	});

  pi.on("tool_execution_end", async (event, ctx) => {
    if (willCommit && toolNames.includes(event.toolName)) {
      const authorArg = commitAuthor ? ` --author="${commitAuthor}"` : "";
      const steps = [
        "git add .",
        `git ls-files --deleted -z | xargs -0 -r git rm --`,
        `git commit${authorArg} -m 'pi write'`,
      ];

      for (const cmd of steps) {
        const result = await pi.exec("bash", ["-lc", cmd]);
        if (result.code !== 0) {
          ctx.ui.notify(`Git step '${cmd}' failed: ${result.stderr}`, "warning");
          return;
        }
      }
    }
  });
}
