// Which scanning tools are on the machine, and how to install the missing ones.
//   node tools.mjs [platform]  → JSON
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

// No shell, so it works on Windows too.
export function hasCommand(name) {
  return spawnSync(name, ['--version'], { stdio: 'ignore' }).error?.code !== 'ENOENT'
}

// shortcut: on Windows, `winget install <name>` searches by name; exact ids were not checked on a Windows machine.
const TOOLS = [
  { name: 'gitleaks', purpose: 'keys, tokens and passwords in the code and in the history', win: 'winget install gitleaks' },
  { name: 'trufflehog', purpose: 'tells whether a leaked key still works', win: 'winget install trufflehog' },
  { name: 'semgrep', alternatives: ['opengrep'], purpose: 'house rules without a model', win: 'pip install semgrep' },
  { name: 'osv-scanner', purpose: 'dependencies with a known vulnerability', win: 'winget install osv-scanner' },
]

export function checkTools(platform = process.platform) {
  return TOOLS.map(({ name, alternatives = [], purpose, win }) => {
    const found = [name, ...alternatives].find(hasCommand)
    return {
      name,
      installed: Boolean(found),
      command: found ?? null,
      purpose,
      install: platform === 'win32' ? win : `brew install ${name}`,
    }
  })
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  console.log(JSON.stringify(checkTools(process.argv[2]), null, 2))
}
