// Which scanning tools are on the machine, and how to install the missing ones.
//   node tools.mjs [platform]  → JSON
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

// No shell, so it works on Windows too.
export function hasCommand(name) {
  return spawnSync(name, ['--version'], { stdio: 'ignore' }).error?.code !== 'ENOENT'
}

// winget ids checked with `winget search` on Windows 11 on 16/12/2026. TruffleHog and Semgrep are not on winget:
// TruffleHog's is a download instruction (not a command to run), and Semgrep goes through pip.
// Linux (a cloud thread has no brew): the binary from the project's GitHub release, also an instruction and not a command.
const release = (repo, asset) => `no brew here: download ${asset} from https://github.com/${repo}/releases and put the binary in a PATH folder (arm64 machine: the arm64 file)`

const TOOLS = [
  { name: 'gitleaks', purpose: 'keys, tokens and passwords in the code and in the history', win: 'winget install --id Gitleaks.Gitleaks -e', linux: release('gitleaks/gitleaks', 'gitleaks_<version>_linux_x64.tar.gz') },
  { name: 'trufflehog', purpose: 'tells whether a leaked key still works', win: 'no winget: download trufflehog_<version>_windows_amd64.tar.gz from https://github.com/trufflesecurity/trufflehog/releases and put trufflehog.exe in a PATH folder', linux: release('trufflesecurity/trufflehog', 'trufflehog_<version>_linux_amd64.tar.gz') },
  { name: 'semgrep', alternatives: ['opengrep'], purpose: 'house rules without a model', win: 'pip install semgrep', linux: 'pip install semgrep' },
  { name: 'osv-scanner', purpose: 'dependencies with a known vulnerability', win: 'winget install --id Google.OSVScanner -e', linux: release('google/osv-scanner', 'osv-scanner_linux_amd64') },
]

export function checkTools(platform = process.platform) {
  return TOOLS.map(({ name, alternatives = [], purpose, win, linux }) => {
    const found = [name, ...alternatives].find(hasCommand)
    return {
      name,
      installed: Boolean(found),
      command: found ?? null,
      purpose,
      install: platform === 'win32' ? win : platform === 'linux' ? linux : `brew install ${name}`,
    }
  })
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  console.log(JSON.stringify(checkTools(process.argv[2]), null, 2))
}
