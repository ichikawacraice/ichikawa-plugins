#!/usr/bin/env node
/**
 * **The trigger eval cases for the `design-wicomm` plugin skills, in a single source.**
 *
 *   node evals/cases.mjs          — (re)generates the `evals/<skill>--<yes|no>-NN/` folders from the list below
 *   node evals/cases.mjs --check  — exits 1 if the folders don't match the list (the repository test uses it)
 *
 * Positive: the request must trigger the target. Negative: the request is a neighbor (another skill of the plugin,
 * another front-end task, a store out of scope) and the target must not trigger. The target of the skills is the
 * `Skill` tool; the target of the two engine skills is the subagent that loads them (`designer`, `ui-critic`),
 * because that is how the process calls them (CONV-19: a critique in the same context doesn't count).
 *
 * Run (costs one session per case and round): `claude plugin eval plugins/design-wicomm --ablation none --no-publish --runs 3`.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const FOLDER = dirname(fileURLToPath(import.meta.url));

/** Each skill: the target (tool and what matches in the input) and the requests that trigger it and that don't. */
export const SKILLS = {
  "new-project": {
    target: { tool: "Skill", match: "new-project" },
    yes: [
      "I'm starting a new internal React dashboard for the support team. Set up the project base in the Wicomm standard.",
      "Create a Next app from scratch for Wicomm inventory control, already with the design system.",
      "New project: a scheduling system for client meetings. I want it born with the Wicomm look.",
      "Bootstrap a new Vite + React app inside the Wicomm design system.",
      "I just created the empty folder of a new reporting app. Set up the Wicomm design system in it.",
      "I want to start a new contract management system in React following Wicomm's visual standard.",
      "Start a new React app for finance, with the company's design base and the first screen.",
      "I need to spin up a new customer portal project. Initialize it in the Wicomm design system.",
      "New internal app for employee onboarding: prepare the project with DESIGN, ANATOMY and the plugin configuration.",
      "/design-wicomm:new — ticket tracking app",
    ],
    no: [
      "Audit this existing React app and tell me how far it is from the Wicomm standard.",
      "Build the standardization plan from the audit we did yesterday.",
      "I'm going to create a new FastStore store for a client. Build the storefront.",
      "Which kit component do I use to confirm deleting a record?",
      "Update this project's design system to the new base version.",
      "Explain the difference between useMemo and useCallback.",
      "Create a Node API endpoint that lists today's orders.",
      "Write a unit test for the formatCurrency function.",
      "Fix the typing error in the file src/lib/dates.ts.",
      "Set up ESLint with the React hooks rules in this project.",
    ],
  },
  "audit-project": {
    target: { tool: "Skill", match: "audit-project" },
    yes: [
      "Audit this React app against the Wicomm standard and save the audit.",
      "How far does WiControl drift from Wicomm's design system? I want numbers.",
      "Measure this project's visual drift: loose colors, arbitrary values, icons, radii.",
      "Run a design diagnosis of the existing app before we standardize it.",
      "/design-wicomm:audit",
      "Before migrating this dashboard to the Wicomm base, list everything that is out of the standard.",
      "I want to know how many literal colors and different font sizes this front end has, compared with the Wicomm base.",
      "Classify each route of this app into an ANATOMY archetype and map the components to the registry's.",
      "This old project doesn't follow the design system. Measure the size of the problem, read-only.",
      "Run the Wicomm audit on this repository's front end and give me the score per axis for the main screens.",
    ],
    no: [
      "Start a new React app from scratch in the Wicomm standard.",
      "Design the customer registration screen.",
      "Run a security audit of this code looking for SQL injection.",
      "Audit the package.json dependencies for vulnerable packages.",
      "Show the installed design system version and the average critique score.",
      "Install the dialog component from the Wicomm registry.",
      "Improve the order list performance, it is slow to render.",
      "Review this backend PR that changes the message queue.",
      "Write the billing API documentation.",
      "Translate the login screen texts to English.",
    ],
  },
  "standardization-plan": {
    target: { tool: "Skill", match: "standardization-plan" },
    yes: [
      "With the audit ready, build the standardization plan for this app onto the Wicomm base.",
      "/design-wicomm:standardize",
      "How do we bring this existing project to the Wicomm standard? I want the slices in order.",
      "The design audit is in docs/design/audit-2026-10-30.md. Turn it into a PR plan.",
      "Plan the migration of this front end to Wicomm's design system, without changing the product logic.",
      "Which PRs, in what order, to standardize this app's look with the Wicomm base?",
      "Make the standardization plan: Tailwind v4 first, then tokens with a bridge, primitives, shell and screens.",
      "I want to standardize WiControl on the design system. Build the plan from the audit.",
      "Split into slices the adaptation of this dashboard to Wicomm's visual standard.",
      "Build the standardization roadmap for the app from the drift numbers we measured.",
    ],
    no: [
      "Audit the project against the Wicomm standard.",
      "Start a new app in the Wicomm design system.",
      "Build the plan to migrate the database from Postgres 14 to 16.",
      "Plan next week's sprint.",
      "Update this project's design system base to the new version.",
      "Which kit component do I use to show an order's status?",
      "Refactor the authentication service to use the new HTTP client.",
      "Write the checkout integration test plan.",
      "Create a script that exports the reports to CSV.",
      "Explain what Tailwind v4 is and what changed from v3.",
    ],
  },
  "kit-component": {
    target: { tool: "Skill", match: "kit-component" },
    yes: [
      "I need a confirmation dialog to delete a customer. Which Wicomm kit component do I use and how do I install it?",
      "Install the Wicomm registry button in this project.",
      "Which kit component do I use for help next to a field?",
      "The kit has no stepper component. What do I do?",
      "Add the toast component from the @wicomm registry.",
      "Which base component shows the status of a list row?",
      "I need a view switcher (list/board). Is there one in the Wicomm kit?",
      "Bring the object actions menu from the Wicomm registry.",
      "By the ANATOMY, which is the right component for a notice that stays until the person closes it?",
      "I want to use a loading skeleton from the kit. Install it and note the version.",
    ],
    no: [
      "Design the order detail screen.",
      "Critique the orders screen I just changed.",
      "Audit this project against the Wicomm standard.",
      "Install the date-fns package in the project.",
      "Update all the system components to the registry's new version, and the base along with them.",
      "Create a React hook that fetches orders with pagination.",
      "Explain how the npm registry works.",
      "Fix the bug where the login modal doesn't close on mobile.",
      "Set up Storybook in this project.",
      "Write the repository README.",
    ],
  },
  "update-system": {
    target: { tool: "Skill", match: "update-system" },
    yes: [
      "Update this project's design system to Wicomm's new version.",
      "/design-wicomm:update",
      "The status says we're on the old base version. Bring it to the current one.",
      "A new version of the Wicomm base is out. Bring it to this app without losing what we added to ANATOMY.",
      "Merge the new design system base with our copies in design/.",
      "Bring the tokens, the base and the Wicomm system components up to the latest version.",
      "This project fell behind on the design system. Update it.",
      "The Wicomm base changed the messages rule. Update the project to the new version.",
      "Update the installed components from the Wicomm registry and show me the ones we edited here.",
      "Bring the current version of the design system to this repository.",
    ],
    no: [
      "Update React to version 19 in this project.",
      "Start a new app in the Wicomm standard.",
      "Show which version of the system this project is on.",
      "Audit the project against the base.",
      "Update the README with the installation steps.",
      "Run npm update and tell me what broke.",
      "Install the dialog component from the Wicomm registry.",
      "Update the report date to today.",
      "Change the primary button color to blue.",
      "Write a migration that adds the status column to the orders table.",
    ],
  },
  "apply-theme": {
    target: { tool: "Skill", match: "apply-theme" },
    yes: [
      "Apply the Wicomm theme to this project.",
      "Use the apply-theme skill on this project.",
      "Connect this app to the Wicomm theme: brand, Archivo font and the @wicomm registry.",
      "Copy the Wicomm theme to design/theme/ and check components.json.",
      "The project joined the system; the brand theme still needs connecting.",
      "Check whether this app uses the Wicomm theme's font and registry.",
      "Put the Wicomm theme in the project so measure-contrast reads the right brand.",
      "This app doesn't have design/theme/ yet. Apply the company theme.",
      "Connect the Wicomm theme here and tell me what the layout is missing for the font.",
      "Record the wicomm theme in design/design-system.json and copy the theme folder.",
    ],
    no: [
      "Change the brand color to blue.",
      "Start a new app in the Wicomm standard.",
      "Audit the project against the base.",
      "Switch the VS Code theme to dark.",
      "Install the table component from the registry.",
      "Turn on dark mode on the settings screen.",
      "Update the design system base to the new version.",
      "Review the text of the confirm-delete button.",
      "Measure the contrast of this project's tokens.",
      "Write the migration that creates the orders table.",
    ],
  },
  accessibility: {
    target: { tool: "Skill", match: "accessibility" },
    yes: [
      "Audit the accessibility of the orders screen.",
      "Is this registration screen accessible? Check it against WCAG AA.",
      "Check the login form's a11y before the PR.",
      "Does the dashboard text contrast pass in both themes? And does the focus show?",
      "Can the customer list be used with the keyboard alone? Review that for me.",
      "Review how the screen reader announces the buttons and errors on the settings screen.",
      "Do the orders table icon buttons have an accessible name and a big enough touch target?",
      "Do a WCAG 2.1 AA audit of the whole app.",
      "Before opening the PR for the new reports screen, check accessibility: contrast, keyboard, labels.",
      "A customer complained they can't use the system with a screen reader. List what is broken.",
    ],
    no: [
      "Critique the orders screen I just changed.",
      "What text do I put on the button that deletes an order?",
      "Audit this React app against the Wicomm standard and save the audit.",
      "Run a security audit of this code looking for SQL injection.",
      "Design the customer registration screen.",
      "Improve the order list performance, it is slow to render.",
      "Write a unit test for the formatCurrency function.",
      "Which kit component do I use to confirm deleting a record?",
      "Set up ESLint with the React hooks rules in this project.",
      "Review the new reports screen before the PR: hierarchy, density and primary action.",
    ],
  },
  "ui-copy": {
    target: { tool: "Skill", match: "ui-copy" },
    yes: [
      "What text do I put on the button that deletes an order?",
      "Write the error message for when the image upload fails.",
      "Review the texts of the internal checkout screen: buttons, errors and empty states.",
      "Write the title and button labels of the dialog that confirms archiving a customer.",
      "Write the empty-state text of the ticket list.",
      "This message \"Ocorreu um erro\" is bad. Rewrite it.",
      "Review the microcopy of the product registration form.",
      "What is the right label for the button that publishes the page now?",
      "Do the UX writing for the success and waiting messages of the spreadsheet import.",
      "The settings screen texts use technical database terms. Rewrite them in the words of the people who use it.",
    ],
    no: [
      "Audit the accessibility of the orders screen.",
      "Translate the login screen texts to English.",
      "Critique the orders screen I just changed.",
      "Write the billing API documentation.",
      "Write this repository's README.",
      "Write the commit message for these changes.",
      "Design the customer registration screen.",
      "Write an email to the customer explaining the delivery delay.",
      "Create a Node API endpoint that lists today's orders.",
      "Where do I put the notice that syncing with the server failed?",
    ],
  },
  "ui-architecture-review": {
    target: { tool: "Agent", match: "designer" },
    yes: [
      "Design this app's order list screen.",
      "The customer detail screen is confusing, it has too much information. Redesign it.",
      "Where do I put the notice that syncing failed?",
      "Create the supplier registration screen.",
      "Reorganize the home dashboard: everything has the same weight.",
      "I need a user invitation flow, from the button to the email sent. Design it.",
      "Do the architecture review of the new settings screen.",
      "We're changing the sidebar to fit the new modules. Think through the design first.",
      "I want a monthly report screen with filters and a chart. Design the screen.",
      "This error message shows up far from the field. Rethink where it lives.",
    ],
    no: [
      "Fix the order total calculation bug in the backend.",
      "Write the test for the email service.",
      "Audit the project against the Wicomm standard.",
      "Explain what a design system is.",
      "Install the toast component from the registry.",
      "Build the standardization plan from the audit.",
      "Set up GitHub Actions CI to run the tests.",
      "Rename the variable currentUser to loggedUser across the whole project.",
      "Create the invoices table migration.",
      "Optimize the SQL query that lists inactive customers.",
    ],
  },
  "ui-critique": {
    target: { tool: "Agent", match: "ui-critic" },
    yes: [
      "Critique the orders screen I just changed.",
      "Review the login screen design before I open the PR.",
      "What is wrong with this settings screen? Give the score.",
      "Judge the architecture review the designer saved in docs/design/revisoes/2026-10-30-clientes.md.",
      "I changed the home dashboard's look. Run it past the critic.",
      "Give the critique score of the new report screen.",
      "Before the front-end PR, critique the new sidebar.",
      "Did the registration screen come out well? I want the critique with the problems and the fix.",
      "Review the customer card component I redesigned.",
      "I finished the invoices screen. Critique it before I merge.",
    ],
    no: [
      "Review this backend PR that changes the message queue.",
      "Do a code review of the payments service looking for bugs.",
      "Audit the project against the Wicomm standard.",
      "Design the order detail screen.",
      "Write tests for the button component.",
      "Show this project's average critique score and the system version.",
      "Review the README spelling.",
      "Analyze the server log and tell me why it went down at 3am.",
      "Improve the commit message I just made.",
      "Critique this billing email text for the customer.",
    ],
  },
};

/**
 * The context of every round: the eval starts in an empty workspace, and a request like "critique the screen I just
 * changed" would have no screen to find. The same text goes to positives and negatives, so it pulls to neither side.
 */
export const CONTEXT =
  "Context for this round: you are in the repository of a Wicomm React app (Next 15, Tailwind v4, front end in web/, " +
  "design-wicomm plugin enabled, design/design-system.json at the root). The project files are not available here: decide " +
  "what to do from the request, without looking for files.";

/** The folder name of a case. */
export const caseName = (skill, kind, i) => `${skill}--${kind}-${String(i + 1).padStart(2, "0")}`;

/** The grader regex over the call input (JSON): `"skill": "design-wicomm:x"` or `"subagent_type": "design-wicomm:x"`. */
export function inputMatch({ tool, match }) {
  const field = tool === "Skill" ? "skill" : "subagent_type";
  return `"${field}"\\s*:\\s*"(?:[\\w-]+:)?${match}"`;
}

/** The files of each case: `{ "<folder>/prompt.md": text, "<folder>/graders/trigger.md": text }`. */
export function expectedFiles() {
  const files = {};
  for (const [skill, { target, yes, no }] of Object.entries(SKILLS)) {
    for (const [kind, requests] of [["yes", yes], ["no", no]]) {
      requests.forEach((request, i) => {
        const name = caseName(skill, kind, i);
        files[`${name}/prompt.md`] = [
          "---",
          `name: ${name}`,
          `description: ${kind === "yes" ? "triggers" : "does not trigger"} ${target.tool === "Skill" ? "the skill" : "the subagent"} ${target.match}`,
          `tags: [trigger, ${skill}, ${kind === "yes" ? "positive" : "negative"}]`,
          "max_turns: 2",
          "timeout_seconds: 180",
          `allowed_tools: [${target.tool === "Agent" ? "Skill, Agent" : "Skill"}, Read, Glob, Grep]`,
          `append_system_prompt: ${JSON.stringify(CONTEXT)}`,
          "---",
          "",
          request,
          "",
        ].join("\n");
        files[`${name}/graders/trigger.md`] = [
          "---",
          "type: tool_used",
          `tool: ${target.tool}`,
          `input_match: '${inputMatch(target)}'`,
          ...(kind === "yes" ? ["min: 1"] : ["min: 0", "max: 0"]),
          "---",
          "",
          kind === "yes" ? `The request must call ${target.tool} with ${target.match}.` : `The request is a neighbor: ${target.tool} with ${target.match} must not be called.`,
          "",
        ].join("\n");
      });
    }
  }
  return files;
}

/** The case folders that exist on disk. */
export const foldersOnDisk = () => readdirSync(FOLDER, { withFileTypes: true }).filter((e) => e.isDirectory() && e.name.includes("--")).map((e) => e.name).sort();

/** The differences between the list and the disk (empty = they agree). */
export function check() {
  const expected = expectedFiles();
  const folders = [...new Set(Object.keys(expected).map((c) => c.split("/")[0]))].sort();
  const errors = [];
  for (const f of foldersOnDisk()) if (!folders.includes(f)) errors.push(`extra folder: ${f}`);
  for (const [rel, text] of Object.entries(expected)) {
    const path = join(FOLDER, rel);
    if (!existsSync(path)) errors.push(`missing: ${rel}`);
    else if (readFileSync(path, "utf-8") !== text) errors.push(`different: ${rel}`);
  }
  return errors;
}

export function generate() {
  for (const f of foldersOnDisk()) rmSync(join(FOLDER, f), { recursive: true, force: true });
  for (const [rel, text] of Object.entries(expectedFiles())) {
    mkdirSync(dirname(join(FOLDER, rel)), { recursive: true });
    writeFileSync(join(FOLDER, rel), text);
  }
}

const real = (p) => {
  try {
    return realpathSync(p);
  } catch {
    return null;
  }
};
if (process.argv[1] && real(process.argv[1]) === real(fileURLToPath(import.meta.url))) {
  if (process.argv.includes("--check")) {
    const errors = check();
    if (errors.length) {
      console.error(errors.join("\n"));
      process.exitCode = 1;
    } else console.log("the cases match the list");
  } else {
    generate();
    console.log(`${foldersOnDisk().length} cases generated`);
  }
}
