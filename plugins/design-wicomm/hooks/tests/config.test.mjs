// The project configuration: the file under both names, the plugin options, what is a screen and the reminder that only reminds.
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { readFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import { PLUGIN_OPTIONS, projectConfig, projectFile, isScreenCode, option, projectScreens } from '../config.mjs';
import { decide as reminder } from '../design-reminder.mjs';

const PLUGIN_JSON = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '.claude-plugin', 'plugin.json');

const temporaries = [];
after(() => temporaries.forEach((d) => rmSync(d, { recursive: true, force: true })));
const folder = () => {
  const d = realpathSync(mkdtempSync(join(tmpdir(), 'design-wicomm-config-')));
  temporaries.push(d);
  return d;
};
const write = (root, rel, obj) => {
  mkdirSync(join(root, rel, '..'), { recursive: true });
  writeFileSync(join(root, rel), typeof obj === 'string' ? obj : JSON.stringify(obj));
};
/** An account with nothing saved, so the machine settings do not leak into the test. */
const account = () => {
  const home = folder();
  return { home, env: { CLAUDE_CONFIG_DIR: join(home, '.claude') } };
};

describe('the project file, under both names', () => {
  it('without a file, the name is the new one (it is what gets created)', () => {
    const r = folder();
    assert.equal(projectFile(r), join(r, 'design', 'design-system.json'));
  });

  it('with only the old one, the old one counts — a project that already has it does not need to rename', () => {
    const r = folder();
    write(r, 'design/wicomm.json', { pasta: 'web', densidade: 'site' });
    assert.equal(projectFile(r), join(r, 'design', 'wicomm.json'));
    const c = projectConfig(r);
    assert.equal(c.pasta, 'web');
    assert.equal(c.hasFile, true);
  });

  it('with both, the new one counts, and the old one sits under it: the new file does not erase what the old one says', () => {
    const r = folder();
    write(r, 'design/wicomm.json', { pasta: 'old', densidade: 'site', pecas: ['button'] });
    write(r, 'design/design-system.json', { pasta: 'new', pecas: ['button', 'card'] });
    const c = projectConfig(r);
    assert.equal(c.pasta, 'new');
    assert.equal(c.densidade, 'site');
    assert.deepEqual(c.pecas, ['button', 'card']);
    assert.equal(projectFile(r), join(r, 'design', 'design-system.json'));
  });
});

describe('the plugin options', () => {
  it('the list in the code and the userConfig of plugin.json agree', () => {
    const userConfig = JSON.parse(readFileSync(PLUGIN_JSON, 'utf-8')).userConfig ?? {};
    assert.deepEqual(Object.keys(userConfig).sort(), [...PLUGIN_OPTIONS].sort());
  });

  it('the app variable wins over what is saved in settings; with neither, undefined', () => {
    const { home, env } = account();
    write(home, '.claude/settings.json', { pluginConfigs: { 'design-wicomm@ichikawa-plugins': { options: { largura: 1440 } } } });
    assert.equal(option('largura', { home, env }), 1440);
    assert.equal(option('largura', { home, env: { ...env, CLAUDE_PLUGIN_OPTION_LARGURA: '1600' } }), '1600');
    assert.equal(option('pasta_do_front', { home, env }), undefined);
  });

  it('does not read .claude/kit.json: the plugin does not depend on the old kit', () => {
    const r = folder();
    const { home, env } = account();
    write(r, '.claude/kit.json', { design: { pasta: 'web' } });
    assert.equal(projectScreens(r, { home, env }), null);
  });
});

describe('what is a screen', () => {
  it('without visual, it comes from the front folder: screens by extension, without tests', () => {
    const r = folder();
    const { home, env } = account();
    write(r, 'design/design-system.json', { pasta: './web/' });
    const { visual } = projectScreens(r, { home, env });
    assert.equal(isScreenCode(join(r, 'web/src/Screen.tsx'), visual), true);
    assert.equal(isScreenCode('web/src/Screen.test.tsx', visual), false);
    assert.equal(isScreenCode('docs/design/revisoes/x.md', visual), false);
  });

  it('the pasta_do_front option counts when the project does not say', () => {
    const r = folder();
    const { home, env } = account();
    const t = projectScreens(r, { home, env: { ...env, CLAUDE_PLUGIN_OPTION_PASTA_DO_FRONT: 'app' } });
    assert.equal(isScreenCode('app/a.css', t.visual), true);
  });

  it('an explicit visual wins over the folder', () => {
    const r = folder();
    const { home, env } = account();
    write(r, 'design/design-system.json', { pasta: 'web', visual: ['front/**/*.tsx'] });
    assert.deepEqual(projectScreens(r, { home, env }).visual, ['front/**/*.tsx']);
  });
});

describe('the design reminder only reminds', () => {
  const screens = (project) => ({ screens: () => ({ visual: ['web/**/*.tsx'], project }) });
  const ev = (prompt) => ({ hook_event_name: 'UserPromptSubmit', prompt, cwd: '/r' });

  it('a design request in a project with a front: extra context, no blocking decision', () => {
    const d = reminder(ev('redesign the orders screen'), screens({ hasFile: true }));
    assert.equal(d.hookSpecificOutput.hookEventName, 'UserPromptSubmit');
    assert.match(d.hookSpecificOutput.additionalContext, /mandatory for a new screen/);
    assert.match(d.hookSpecificOutput.additionalContext, /the critique is optional/);
    assert.equal(d.decision, undefined);
  });

  it('a Portuguese prompt triggers it too: the operator writes in their own language', () => {
    assert.notEqual(reminder(ev('redesenha a tela de pedidos'), screens({ hasFile: true })), null);
  });

  it('silent: a prompt that is not about design, a project without a front, or the reminder turned off', () => {
    assert.equal(reminder(ev('fix the backend test'), screens({})), null);
    assert.equal(reminder(ev('change the layout'), { screens: () => null }), null);
    assert.equal(reminder(ev('change the layout'), screens({ lembrete: false })), null);
  });
});
