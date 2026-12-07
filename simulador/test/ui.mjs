// Proves de la interfície en un Chrome sense finestra: preguntes interactives i sessió
// compartida entre terminals. Cal Google Chrome o Chromium (variable CHROME per indicar-lo).
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const templates = new URL('../../material_joapuiib/templates/', import.meta.url);
const dir = mkdtempSync(join(tmpdir(), 'gitsim-ui-'));
const page = join(dir, 'page.html');
writeFileSync(page, `<!doctype html><meta charset="utf-8">
<link rel="stylesheet" href="${new URL('stylesheets/gitsim.css', templates)}">
<div class="gitsim" data-mode="inline" data-id="a"></div>
<div class="gitsim" data-mode="inline" data-id="b"></div>
<script src="${new URL('javascript/gitsim.js', templates)}"></script>`);

const chrome = spawn(process.env.CHROME || 'google-chrome', [
  '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${dir}/profile`,
  '--allow-file-access-from-files', `file://${page}`,
], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function until(fn, what) {
  let last;
  for (let i = 0; i < 100; i++) {
    try {
      const value = await fn();
      if (value) return value;
    } catch (e) { last = e; }
    await sleep(100);
  }
  throw new Error(`temps esgotat: ${what}${last ? ` (${last.message})` : ''}`);
}

try {
  await new Promise((resolve, reject) => { chrome.once('spawn', resolve); chrome.once('error', reject); });
  const portFile = `${dir}/profile/DevToolsActivePort`;
  const port = await until(() => existsSync(portFile) && readFileSync(portFile, 'utf8').split('\n')[0], 'port de Chrome');
  const target = await until(async () => (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page'), 'pàgina');
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r) => { ws.onopen = r; });
  let id = 0;
  const pending = new Map();
  ws.onmessage = (m) => { const d = JSON.parse(m.data); pending.get(d.id)?.(d.result); };
  const send = (method, params = {}) => new Promise((r) => { pending.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  const evaluate = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true })).result.value;

  const CODES = { Enter: 13, ArrowDown: 40, c: 67, t: 84 };
  const CTRL = 2;
  const ALT = 1;
  async function key(k, modifiers = 0) {
    const p = { key: k, code: k.length === 1 ? `Key${k.toUpperCase()}` : k, windowsVirtualKeyCode: CODES[k], modifiers };
    await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...p });
    await send('Input.dispatchKeyEvent', { type: 'keyUp', ...p });
  }
  const type = (text) => send('Input.insertText', { text });

  // Estat de la terminal `n` (0 o 1).
  const term = (n) => evaluate(`(() => {
    const t = document.querySelectorAll('.gs-term')[${n}];
    const input = t.querySelector('textarea');
    return {
      out: t.querySelector('.gs-term__out').innerText,
      prompt: t.querySelector('.gs-term__prompt').innerText,
      value: input.value,
      color: getComputedStyle(input).color,
      ready: t.querySelector('.gs-term__line').style.visibility === '' && !input.classList.contains('gs-term__input--hidden'),
    };
  })()`);
  const waitFor = (n, test, what) => until(async () => { const s = await term(n); return test(s) && s; }, what);
  const idle = (n) => waitFor(n, (s) => s.ready && s.prompt.includes('alumne@fp'), `terminal ${n} lliure`);
  const focus = (n) => evaluate(`document.querySelectorAll('.gs-term textarea')[${n}].focus()`);

  async function command(n, line) {
    await idle(n);
    await focus(n);
    const before = (await term(n)).out.length;
    await type(line);
    await key('Enter');
    return before;
  }
  // Executa una ordre no interactiva i torna la seua eixida.
  async function run(n, line) {
    const before = await command(n, line);
    await sleep(100);
    await idle(n);
    return (await term(n)).out.slice(before);
  }
  const asks = (n, text) => waitFor(n, (s) => s.prompt.includes(text), text);
  const shows = (n, text) => waitFor(n, (s) => s.out.includes(text), text);

  await until(() => evaluate("document.querySelectorAll('.gs-term textarea').length === 2"), 'dos terminals');

  // Menú amb les fletxes, i les pestanyes bloquejades mentre hi ha una pregunta.
  await command(0, 'gh auth login');
  await shows(0, '> HTTPS');
  await key('t', ALT);
  await sleep(200);
  assert.equal(await evaluate("document.querySelectorAll('.gs-term').length"), 2, 'Alt+T durant una pregunta');
  await key('ArrowDown');
  await shows(0, '> SSH');
  await key('Enter');
  await asks(0, 'Generate a new SSH key');
  await key('Enter');

  // La frase de pas no es veu, ni mentre s'escriu ni després.
  await asks(0, 'passphrase');
  await type('secret');
  const hidden = await term(0);
  assert.equal(hidden.value, 'secret');
  assert.equal(hidden.color, 'rgba(0, 0, 0, 0)');
  await key('Enter');
  await shows(0, '> Login with a web browser');
  await key('Enter');
  await asks(0, 'Press Enter');
  await key('Enter');
  await shows(0, 'Logged in as alumne');
  assert.ok(!(await idle(0)).out.includes('secret'));

  // La sessió i la clau són comunes a totes les terminals.
  assert.match(await run(1, 'gh auth status'), /protocol: ssh/);
  assert.match(await run(1, 'ssh -T git@github.com'), /Hi alumne!/);
  assert.match(await run(1, 'gh auth logout'), /Logged out/);
  assert.match(await run(0, 'gh auth status'), /not logged into/);

  // Es conserva en recarregar la pàgina.
  await send('Page.reload');
  await sleep(500);
  await until(() => evaluate("document.querySelectorAll('.gs-term textarea').length === 2"), 'recàrrega');
  assert.match(await run(1, 'ssh -T git@github.com'), /Hi alumne!/);

  // Ctrl+C cancel·la una pregunta i torna al prompt.
  await command(0, 'gh auth login');
  await shows(0, '> HTTPS');
  await key('c', CTRL);
  await idle(0);
  assert.match(await run(0, 'gh auth status'), /not logged into/);
  ws.close();
} finally {
  const closed = new Promise((r) => chrome.once('close', r));
  if (chrome.kill()) await closed;
  rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
}
