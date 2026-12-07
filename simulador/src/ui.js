// Interfície del simulador: terminal, editor, panell i passos de l'exercici.

import { MemFS, normalize, dirname, basename } from './memfs.js';
import { Shell, COMMAND_NAMES, HOME, USER } from './shell/shell.js';
import { GIT_COMMANDS, gitCommandOptions } from './git/main.js';
import { ConfigFile, formatKey } from './git/config.js';
import { ansiToHtml, ansi } from './util/ansi.js';
import { buildHelpers, parseRepos, evaluate } from './checks.js';
import { GraphView } from './graph-view.js';
import { Pager } from './pager.js';
import { GITHUB_ROOT } from './git/remote.js';
import { tgz } from './util/tar.js';
import { authPaths } from './git/auth.js';
import { confetti } from './confetti.js';
import { installTooltips } from './tooltip.js';
import { Checkpoints } from './checkpoints.js';

const STORE = 'gitsim:v1';
const GITCONFIG_KEY = 'gitconfig';
const GITCONFIG = `${HOME}/.gitconfig`;
const AUTH_KEY = 'auth';
const { hosts, registered, keys } = authPaths(HOME, USER);
const AUTH_FILES = [hosts, registered, ...keys.flatMap((k) => [k, `${k}.pub`])];
// Autocompletat de git config: claus que llig el simulador.
const CONFIG_KEYS = [
  'user.name', 'user.email', 'init.defaultBranch', 'core.editor', 'core.pager',
  'pull.rebase', 'pull.ff', 'merge.ff', 'push.default', 'push.autoSetupRemote',
  'fetch.prune', 'branch.autoSetupMerge', 'checkout.guess', 'alias.',
];
const ICONS = {
  graph: '<svg viewBox="0 0 24 24"><path d="M7 3a3 3 0 0 0-1 5.83v6.34A3 3 0 1 0 8 18.17V17a3 3 0 0 1 3-3h2a5 5 0 0 0 5-5v-.17A3 3 0 1 0 16 8.83V9a3 3 0 0 1-3 3h-2c-1.1 0-2.14.3-3 .82V8.83A3 3 0 0 0 7 3m0 2a1 1 0 1 1 0 2 1 1 0 0 1 0-2m10 0a1 1 0 1 1 0 2 1 1 0 0 1 0-2M7 19a1 1 0 1 1 0 2 1 1 0 0 1 0-2Z"/></svg>',
  terminal: '<svg viewBox="0 0 24 24"><path d="M20 19V7H4v12h16m0-16a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h16m-7 14v-2h5v2h-5m-3.42-4L5.57 9H8.4l3.3 3.3c.39.39.39 1.03 0 1.42L8.42 17H5.59l3.99-4Z"/></svg>',
  plus: '<svg viewBox="0 0 24 24"><path d="M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2Z"/></svg>',
  minimize: '<svg viewBox="0 0 24 24"><path d="M7.41 8.58 12 13.17l4.59-4.59L18 10l-6 6-6-6 1.41-1.42Z"/></svg>',
  reset: '<svg viewBox="0 0 24 24"><path d="M12 4C14.1 4 16.1 4.8 17.6 6.3C20.7 9.4 20.7 14.5 17.6 17.6C15.8 19.5 13.3 20.2 10.9 19.9L11.4 17.9C13.1 18.1 14.9 17.5 16.2 16.2C18.5 13.9 18.5 10.1 16.2 7.7C15.1 6.6 13.5 6 12 6V10.6L7 5.6L12 .6V4M6.3 17.6C3.7 15 3.3 11 5.1 7.9L6.6 9.4C5.5 11.6 5.9 14.4 7.8 16.2C8.3 16.7 8.9 17.1 9.6 17.4L9 19.4C8 19 7.1 18.4 6.3 17.6Z"/></svg>',
  download: '<svg viewBox="0 0 24 24"><path d="M5 20h14v-2H5m14-9h-4V3H9v6H5l7 7 7-7Z"/></svg>',
  rewind: '<svg viewBox="0 0 24 24"><path d="M13.5 8H12v5l4.28 2.54.72-1.21-3.5-2.08V8M13 3a9 9 0 0 0-9 9H1l3.96 4.03L9 12H6a7 7 0 0 1 7-7 7 7 0 0 1 7 7 7 7 0 0 1-7 7c-1.93 0-3.68-.79-4.94-2.06l-1.42 1.42A8.896 8.896 0 0 0 13 21a9 9 0 0 0 9-9 9 9 0 0 0-9-9"/></svg>',
  dockRight: '<svg viewBox="0 0 24 24"><path d="M20 4H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2m0 14h-6V6h6v12M4 6h8v12H4V6Z"/></svg>',
  dockBottom: '<svg viewBox="0 0 24 24"><path d="M20 4H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2m0 14H4v-5h16v5M4 6h16v5H4V6Z"/></svg>',
  close: '<svg viewBox="0 0 24 24"><path d="M19 6.41 17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12 19 6.41Z"/></svg>',
};

const DEFAULT_ERROR = 'Aquest pas no s\'ha fet correctament.';

function escapeHtml(text) {
  return text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
}

// Errors d'un pas, en ordre: els blocs /// error del pas i, per compatibilitat, l'atribut
// data-error del marcador. Cada error té una condició i un missatge en HTML i en text.
function stepErrors(marker, li) {
  const errors = [...li.querySelectorAll(':scope > [data-error]')]
    .filter((e) => e !== marker)
    .map((e) => ({ expr: e.dataset.error, html: e.innerHTML.trim() }));
  if (marker.dataset.error) {
    errors.unshift({ expr: marker.dataset.error, html: escapeHtml(marker.dataset.errorMsg || '') });
  }
  return errors.map((e) => {
    const html = e.html || escapeHtml(DEFAULT_ERROR);
    const text = plainText(el('div', {}, html));
    return { expr: e.expr, html, text, line: text.replace(/\s+/g, ' ').trim() };
  });
}

// Text del missatge per a la terminal: un paràgraf per línia i els elements de llista numerats.
function plainText(root) {
  const lines = [];
  const walk = (node, prefix) => {
    for (const child of node.children) {
      if (child.tagName === 'OL' || child.tagName === 'UL') {
        [...child.children].forEach((li, i) => {
          lines.push(`${prefix}  ${child.tagName === 'OL' ? `${i + 1}.` : '-'} ${inline(li)}`);
          walk(li, `${prefix}  `);
        });
      } else if (child.tagName !== 'LI') {
        if (child.querySelector('p, ol, ul')) walk(child, prefix);
        else lines.push(prefix + inline(child));
      }
    }
  };
  // Text propi d'un element, sense les llistes niades.
  const inline = (node) => {
    const copy = node.cloneNode(true);
    copy.querySelectorAll('ol, ul').forEach((l) => l.remove());
    return copy.textContent.replace(/\s+/g, ' ').trim();
  };
  if (root.querySelector('p, ol, ul')) walk(root, '');
  else lines.push(inline(root));
  return lines.filter((l) => l.trim()).join('\n');
}

function el(tag, attrs = {}, html = '') {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') e.className = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v);
  }
  if (html) e.innerHTML = html;
  return e;
}

function load(key, fallback) {
  try {
    const v = localStorage.getItem(`${STORE}:${key}`);
    return v ? JSON.parse(v) : fallback;
  } catch {
    return fallback;
  }
}

function remove(key) {
  try {
    localStorage.removeItem(`${STORE}:${key}`);
  } catch {
    // Sense localStorage no hi ha res a esborrar.
  }
}

function save(key, value) {
  try {
    localStorage.setItem(`${STORE}:${key}`, JSON.stringify(value));
  } catch (e) {
    console.warn('[gitsim] no s\'ha pogut guardar', key, e);
  }
}

// ------------------------------------------------------------------ editor

const SIMPLE_HELP = '<kbd>Ctrl</kbd>+<kbd>S</kbd> desa · <kbd>Esc</kbd> cancel·la';
const VIM_HELP = '<kbd>i</kbd> escriu · <kbd>Esc</kbd> mode normal · <kbd>:wq</kbd> desa i ix · <kbd>:q!</kbd> ix sense desar';

// L'editor Vim (CodeMirror) és un paquet a part que es baixa la primera vegada que cal.
const SCRIPT_SRC = document.currentScript ? document.currentScript.src : '';
let vimLoading = null;

function loadVim() {
  if (window.GitSimVim) return Promise.resolve(window.GitSimVim);
  if (!vimLoading) {
    vimLoading = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = SCRIPT_SRC.replace(/gitsim\.js(\?.*)?$/, 'gitsim-vim.js');
      s.async = true;
      s.onload = () => (window.GitSimVim ? resolve(window.GitSimVim) : reject(new Error('gitsim-vim.js')));
      s.onerror = () => { vimLoading = null; reject(new Error('gitsim-vim.js')); };
      document.head.append(s);
    });
  }
  return vimLoading;
}

class Editor {
  constructor(container) {
    this.root = el('div', { class: 'gs-editor', hidden: '' });
    this.title = el('div', { class: 'gs-editor__title' });
    this.area = el('textarea', { class: 'gs-editor__area', spellcheck: 'false', autocapitalize: 'off', autocomplete: 'off' });
    this.vimHost = el('div', { class: 'gs-editor__vim', hidden: '' });
    const save = el('button', { class: 'gs-button gs-button--primary', type: 'button' }, 'Desa i tanca');
    const cancel = el('button', { class: 'gs-button', type: 'button' }, 'Cancel·la');
    this.help = el('span', { class: 'gs-editor__help' }, SIMPLE_HELP);
    const head = el('div', { class: 'gs-editor__head' });
    head.append(this.title, this.help);
    this.foot = el('div', { class: 'gs-editor__foot' });
    this.foot.append(cancel, save);
    this.root.append(head, this.area, this.vimHost, this.foot);
    container.append(this.root);
    save.addEventListener('click', () => this.close(this.area.value));
    cancel.addEventListener('click', () => this.close(null));
    this.area.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && (e.key === 's' || e.key === 'o' || e.key === 'x')) { e.preventDefault(); this.close(this.area.value); }
      else if (e.key === 'Escape') { e.preventDefault(); this.close(null); }
      else if (e.key === 'Tab') {
        e.preventDefault();
        const { selectionStart: s, selectionEnd: en, value } = this.area;
        this.area.value = value.slice(0, s) + '\t' + value.slice(en);
        this.area.selectionStart = this.area.selectionEnd = s + 1;
      }
    });
  }

  async open(path, content, { mode = 'simple' } = {}) {
    let vimApi = null;
    if (mode === 'vim') {
      try {
        vimApi = await loadVim();
      } catch (e) {
        console.warn("[gitsim] no s'ha pogut carregar l'editor Vim; s'usa el senzill", e);
      }
    }
    this.title.textContent = path;
    this.help.innerHTML = vimApi ? VIM_HELP : SIMPLE_HELP;
    this.area.hidden = !!vimApi;
    this.foot.hidden = !!vimApi;
    this.vimHost.hidden = !vimApi;
    this.root.hidden = false;
    const done = new Promise((resolve) => { this.resolve = resolve; });
    if (vimApi) {
      this.vimHost.replaceChildren();
      vimApi.openVimEditor(this.vimHost, { name: path, content, onClose: (value) => this.close(value) });
    } else {
      this.area.value = content;
      this.area.focus();
      this.area.setSelectionRange(0, 0);
      this.area.scrollTop = 0;
    }
    return done;
  }

  close(value) {
    this.root.hidden = true;
    this.vimHost.replaceChildren();
    const r = this.resolve;
    this.resolve = null;
    if (r) r(value);
  }
}

// ------------------------------------------------------------------ terminal

// Maj+Inser enganxa el text seleccionat (com la selecció primària de X11) en l'última terminal
// utilitzada. Un sol listener per a totes les terminals de la pàgina.
let lastTerminal = null;
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Insert' || !e.shiftKey || e.ctrlKey || e.altKey || e.metaKey) return;
  const term = lastTerminal;
  if (!term || !term.root.getClientRects().length || term.busy) return;
  const active = document.activeElement;
  const editable = active && (active.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName));
  // En un altre camp de text, o amb text seleccionat dins de la línia d'ordres, fa el de sempre.
  if (editable && active !== term.input) return;
  if (active === term.input && term.input.selectionStart !== term.input.selectionEnd) return;
  const text = window.getSelection()?.toString().replace(/\r?\n/g, ' ').trim();
  if (!text) return;
  e.preventDefault();
  term.insert(text);
}, true);

class Terminal {
  constructor(container, { onCommand, onComplete, getPrompt }) {
    this.onCommand = onCommand;
    this.onComplete = onComplete;
    this.getPrompt = getPrompt;
    this.root = el('div', { class: 'gs-term', role: 'log', 'aria-live': 'polite' });
    this.output = el('pre', { class: 'gs-term__out' });
    this.line = el('div', { class: 'gs-term__line' });
    this.prompt = el('span', { class: 'gs-term__prompt' });
    // Un <textarea> d'una fila que creix: les ordres llargues continuen en la línia següent.
    this.input = el('textarea', {
      class: 'gs-term__input', rows: '1', spellcheck: 'false', autocomplete: 'off',
      autocapitalize: 'off', autocorrect: 'off', 'aria-label': 'Ordre',
    });
    this.line.append(this.prompt, this.input);
    // Espai buit baix del prompt després de Ctrl+L (vegeu clearScreen).
    this.filler = el('div', { class: 'gs-term__filler', 'aria-hidden': 'true' });
    this.root.append(this.output, this.line, this.filler);
    container.append(this.root);
    this.history = [];
    this.historyIndex = 0;
    this.busy = false;

    this.root.addEventListener('mouseup', () => {
      if (!window.getSelection().toString()) this.input.focus({ preventScroll: true });
    });
    this.input.addEventListener('keydown', (e) => {
      // En escriure (o enganxar), la terminal torna avall, on és la línia d'ordres.
      if (!['Shift', 'Control', 'Alt', 'Meta', 'PageUp', 'PageDown'].includes(e.key) && !((e.ctrlKey || e.metaKey) && e.key === 'c' && this.hasSelection())) this.scroll();
      const done = this.onKey(e);
      this.autosize();
      Promise.resolve(done).finally(() => this.autosize());
    });
    this.input.addEventListener('focus', () => { lastTerminal = this; });
    this.input.addEventListener('paste', (e) => {
      this.scroll();
      // Durant la cerca, el text enganxat s'afig a la cerca.
      if (this.search) {
        e.preventDefault();
        this.searchFor(this.search.query + (e.clipboardData?.getData('text') || '').replace(/\r?\n/g, ' '));
      }
    });
    this.input.addEventListener('input', () => {
      // Una ordre és una sola línia: els salts de línia enganxats passen a ser espais.
      if (this.input.value.includes('\n')) {
        const pos = this.input.selectionStart;
        this.input.value = this.input.value.replace(/\r?\n/g, ' ');
        this.input.selectionStart = this.input.selectionEnd = pos;
      }
      this.autosize();
    });
    // Si la terminal estava avall, hi continua quan canvia d'alçària (per exemple, en obrir el graf).
    this.atBottom = true;
    this.root.addEventListener('scroll', () => {
      this.atBottom = this.root.scrollTop + this.root.clientHeight >= this.root.scrollHeight - 4;
    });
    new ResizeObserver(() => {
      this.autosize();
      this.fitScreen();
      if (this.atBottom) this.root.scrollTop = this.root.scrollHeight;
    }).observe(this.root);
  }

  // El prompt va davant de la primera línia i el text continua davall, com en una terminal.
  autosize() {
    this.input.style.textIndent = `${this.prompt.offsetWidth}px`;
    this.input.style.height = 'auto';
    this.input.style.height = `${this.input.scrollHeight}px`;
  }

  write(text) {
    this.output.insertAdjacentHTML('beforeend', ansiToHtml(text));
    this.scroll();
  }

  // Línia d'ordre ja executada: es talla per caràcters, com quan s'escrivia, i no per paraules.
  echo(line) {
    this.output.insertAdjacentHTML('beforeend', `<span class="gs-term__cmd">${ansiToHtml(line)}</span>\n`);
    this.scroll();
  }

  clear() {
    this.output.innerHTML = '';
    this.mark = null;
    this.filler.style.height = '';
  }

  // Mostra una eixida llarga amb el paginador (vegeu pager.js).
  // Per defecte com LESS=FRX: si cap s'escriu directament i en eixir es queda l'última pàgina.
  // Amb `always` (l'ordre less) s'obri sempre i, en eixir, no es deixa res escrit.
  async page(text, { always = false, keep = true } = {}) {
    if (!this.pager || (!always && this.pager.fits(text))) {
      this.write(text);
      return;
    }
    const shown = await this.pager.open(text);
    if (keep && shown.length) this.write(shown.join('\n') + '\n');
    this.focus();
  }

  // Ctrl+L: com en una terminal real, el contingut puja fins que el prompt queda dalt de tot,
  // però continua en l'historial de desplaçament i s'hi pot tornar amb la roda del ratolí.
  // Es marca on comença la «pantalla» nova i, baix del prompt, s'afig l'espai que falta
  // per omplir-la: en baixar fins al final, el prompt queda dalt. L'espai es redueix a
  // mesura que s'escriu eixida nova, fins que la pantalla s'omple.
  clearScreen() {
    // La marca ocupa el mateix espai que el marge superior de la terminal: la pantalla
    // comença just en la marca i el prompt queda a la mateixa altura que en una terminal buida.
    const top = parseFloat(getComputedStyle(this.root).paddingTop) || 0;
    this.mark = el('span', { class: 'gs-term__mark', 'aria-hidden': 'true', style: `height: ${top}px` });
    this.output.append(this.mark);
    this.scroll();
  }

  fitScreen() {
    if (!this.mark) return;
    // Des de la marca fins al final hi ha d'haver exactament una pantalla: la marca, l'eixida
    // nova, el prompt, l'espai buit i el marge inferior.
    const bottom = parseFloat(getComputedStyle(this.root).paddingBottom) || 0;
    const used = this.line.offsetTop + this.line.offsetHeight - this.mark.offsetTop;
    const free = this.root.clientHeight - bottom - used;
    if (free > 0) this.filler.style.height = `${free}px`;
    else {
      // La pantalla ja és plena: la terminal torna a funcionar com sempre.
      this.filler.style.height = '';
      this.mark = null;
    }
  }

  // Afig text en la posició del cursor de la línia d'ordres (o a la cerca, si n'hi ha una).
  insert(text) {
    this.scroll();
    if (this.search) {
      this.searchFor(this.search.query + text);
      return;
    }
    const { selectionStart: start, selectionEnd: end } = this.input;
    this.input.setRangeText(text, start, end, 'end');
    this.focus();
    this.autosize();
  }

  hasSelection() {
    const sel = window.getSelection();
    return !!sel && !sel.isCollapsed;
  }

  scroll() {
    this.fitScreen();
    this.root.scrollTop = this.root.scrollHeight;
  }

  refreshPrompt() {
    this.prompt.innerHTML = ansiToHtml(this.getPrompt());
    this.autosize();
  }

  setBusy(busy) {
    this.busy = busy;
    this.line.style.visibility = busy ? 'hidden' : '';
    if (!busy) {
      this.refreshPrompt();
      this.scroll();
    }
  }

  focus() {
    this.input.focus({ preventScroll: true });
  }

  // ---- Preguntes d'una ordre interactiva ----

  // Pregunta un text. Torna la resposta, o null amb Ctrl+C. `secret`: no es mostra.
  ask(question, { secret = false } = {}) {
    return this.startAsking({ question, secret });
  }

  // Menú que es recorre amb les fletxes. Torna l'índex triat, o null amb Ctrl+C.
  select(question, options) {
    const node = el('span');
    this.output.append(node);
    return this.startAsking({ question, options, node, index: 0 });
  }

  startAsking(asking) {
    return new Promise((resolve) => {
      this.asking = { ...asking, resolve };
      this.input.value = '';
      this.input.readOnly = !!asking.options;
      this.input.classList.toggle('gs-term__input--hidden', !!(asking.secret || asking.options));
      this.prompt.innerHTML = asking.options ? '' : ansiToHtml(asking.question);
      this.line.style.visibility = '';
      if (asking.options) this.renderMenu();
      this.autosize();
      this.scroll();
      this.focus();
    });
  }

  renderMenu() {
    const { question, options, index, node } = this.asking;
    const lines = options.map((o, i) => (i === index ? ansi.blue(`> ${o}`) : `  ${o}`));
    node.innerHTML = ansiToHtml(`? ${question}  ${ansi.dim('[fletxes i Retorn]')}\n${lines.join('\n')}\n`);
    this.scroll();
  }

  onAskKey(e) {
    const a = this.asking;
    const cancel = e.ctrlKey && (e.key === 'd' || (e.key === 'c' && !this.hasSelection() && this.input.selectionStart === this.input.selectionEnd));
    if (a.options && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
      e.preventDefault();
      a.index = (a.index + (e.key === 'ArrowUp' ? -1 : 1) + a.options.length) % a.options.length;
      this.renderMenu();
      return;
    }
    if (e.key !== 'Enter' && !cancel) {
      if (['Tab', 'ArrowUp', 'ArrowDown'].includes(e.key) || (e.ctrlKey && ['l', 'r'].includes(e.key))) e.preventDefault();
      return;
    }
    e.preventDefault();
    const { value } = this.input;
    this.asking = null;
    this.input.value = '';
    this.input.readOnly = false;
    this.input.classList.remove('gs-term__input--hidden');
    this.line.style.visibility = 'hidden';
    if (a.options) {
      a.node.remove();
      this.write(`? ${a.question} ${cancel ? '^C' : ansi.blue(a.options[a.index])}\n`);
    } else this.write(`${a.question}${a.secret ? '' : value}${cancel ? '^C' : ''}\n`);
    a.resolve(cancel ? null : a.options ? a.index : value);
  }

  async onKey(e) {
    if (this.asking) return this.onAskKey(e);
    if (this.busy) { e.preventDefault(); return; }
    if (this.search && this.onSearchKey(e)) return;
    if (e.key === 'r' && e.ctrlKey && !e.altKey && !e.metaKey) {
      e.preventDefault();
      this.startSearch();
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      const cmd = this.input.value;
      this.input.value = '';
      this.echo(this.getPrompt() + cmd);
      if (cmd.trim()) {
        this.history.push(cmd);
      }
      this.historyIndex = this.history.length;
      this.setBusy(true);
      try {
        await this.onCommand(cmd);
      } finally {
        this.setBusy(false);
        this.focus();
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (this.historyIndex > 0) this.input.value = this.history[--this.historyIndex];
      this.moveEnd();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (this.historyIndex < this.history.length - 1) this.input.value = this.history[++this.historyIndex];
      else { this.historyIndex = this.history.length; this.input.value = ''; }
      this.moveEnd();
    } else if (e.key === 'Tab') {
      e.preventDefault();
      const pos = this.input.selectionStart;
      const before = this.input.value.slice(0, pos);
      const result = await this.onComplete(before);
      if (!result) return;
      if (result.insert) {
        this.input.value = before + result.insert + this.input.value.slice(pos);
        this.input.selectionStart = this.input.selectionEnd = pos + result.insert.length;
      }
      if (result.options) {
        this.echo(this.getPrompt() + this.input.value);
        this.write(result.options.join('  ') + '\n');
      }
    } else if (e.key === 'l' && e.ctrlKey) {
      e.preventDefault();
      this.clearScreen();
    } else if (e.key === 'c' && e.ctrlKey && !this.input.value.slice(this.input.selectionStart, this.input.selectionEnd)) {
      e.preventDefault();
      this.echo(this.getPrompt() + this.input.value + '^C');
      this.input.value = '';
    } else if (e.key === 'd' && e.ctrlKey && !e.altKey && !e.metaKey) {
      // Com en bash: amb la línia buida és `exit`; si no, esborra el caràcter del cursor.
      e.preventDefault();
      const { value, selectionStart: start, selectionEnd: end } = this.input;
      if (!value) {
        this.write(this.getPrompt() + 'exit\n');
        await this.onCommand('exit');
        return;
      }
      this.input.value = value.slice(0, start) + value.slice(start === end ? end + 1 : end);
      this.input.selectionStart = this.input.selectionEnd = start;
    } else if (e.key === 'u' && e.ctrlKey) {
      e.preventDefault();
      this.input.value = this.input.value.slice(this.input.selectionStart);
      this.input.selectionStart = this.input.selectionEnd = 0;
    } else if (e.key === 'Backspace' && e.altKey) {
      // Com en bash (readline): esborra la paraula anterior al cursor
      e.preventDefault();
      const { value, selectionStart: start, selectionEnd: end } = this.input;
      const from = start !== end ? start : value.slice(0, start).search(/[A-Za-z0-9À-ÿ]*[^A-Za-z0-9À-ÿ]*$/);
      this.input.value = value.slice(0, from) + value.slice(end);
      this.input.selectionStart = this.input.selectionEnd = from;
    }
  }

  // ---- Cerca en l'historial (Ctrl+R), com en bash ----

  startSearch() {
    this.search = { query: '', index: this.history.length, saved: this.input.value, failed: false };
    this.renderSearch();
  }

  // Busca `query` cap arrere des de `from` (inclòs). Torna l'índex o -1.
  findBack(query, from, skip = null) {
    for (let i = Math.min(from, this.history.length - 1); i >= 0; i--) {
      const h = this.history[i];
      if (h.includes(query) && h !== skip) return i;
    }
    return -1;
  }

  findForward(query, from, skip = null) {
    for (let i = Math.max(from, 0); i < this.history.length; i++) {
      const h = this.history[i];
      if (h.includes(query) && h !== skip) return i;
    }
    return -1;
  }

  // Canvia el text buscat: es busca des de la coincidència actual cap arrere.
  searchFor(query) {
    const s = this.search;
    s.query = query;
    if (!query) {
      s.failed = false;
      s.index = this.history.length;
      this.input.value = s.saved;
    } else {
      const i = this.findBack(query, s.index < this.history.length ? s.index : this.history.length - 1);
      s.failed = i < 0;
      if (i >= 0) s.index = i;
    }
    this.renderSearch();
  }

  renderSearch() {
    const s = this.search;
    const label = `(${s.failed ? 'failed ' : ''}${s.dir === 'forward' ? 'i-search' : 'reverse-i-search'})\`${s.query}': `;
    this.prompt.textContent = label;
    this.prompt.classList.add('gs-term__prompt--search');
    if (s.query && s.index < this.history.length) {
      const text = this.history[s.index];
      this.input.value = text;
      const at = text.indexOf(s.query);
      this.input.selectionStart = this.input.selectionEnd = at >= 0 ? at : text.length;
    }
    this.autosize();
  }

  // Ix de la cerca. `keep`: es queda l'ordre trobada; si no, es recupera el que hi havia.
  endSearch(keep) {
    const s = this.search;
    this.search = null;
    this.prompt.classList.remove('gs-term__prompt--search');
    if (!keep) this.input.value = s.saved;
    this.historyIndex = keep && s.query && s.index < this.history.length ? s.index : this.history.length;
    this.refreshPrompt();
  }

  // Tecles durant la cerca. Torna true si la tecla ja s'ha gestionat.
  onSearchKey(e) {
    const s = this.search;
    if (e.ctrlKey && (e.key === 'r' || e.key === 's')) {
      e.preventDefault();
      s.dir = e.key === 'r' ? 'back' : 'forward';
      if (!s.query) {
        // Ctrl+R dues vegades seguides repeteix l'última cerca, com en bash.
        if (this.lastSearch) this.searchFor(this.lastSearch);
        else this.renderSearch();
        return true;
      }
      const cur = this.history[s.index];
      const i = e.key === 'r' ? this.findBack(s.query, s.index - 1, cur) : this.findForward(s.query, s.index + 1, cur);
      s.failed = i < 0;
      if (i >= 0) s.index = i;
      this.renderSearch();
      return true;
    }
    if ((e.ctrlKey && (e.key === 'g' || e.key === 'c')) || e.key === 'Escape') {
      e.preventDefault();
      if (s.query) this.lastSearch = s.query;
      this.endSearch(e.key === 'Escape');
      return true;
    }
    if (e.key === 'Backspace' && !e.ctrlKey && !e.altKey) {
      e.preventDefault();
      s.index = this.history.length;
      this.searchFor(s.query.slice(0, -1));
      return true;
    }
    if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      this.searchFor(s.query + e.key);
      return true;
    }
    if (['Shift', 'Control', 'Alt', 'Meta', 'CapsLock'].includes(e.key)) return true;
    // Qualsevol altra tecla accepta l'ordre trobada: Enter l'executa i les fletxes
    // (o Tab, Ctrl+E...) la deixen en la línia per editar-la.
    if (s.query) this.lastSearch = s.query;
    this.endSearch(true);
    if (e.key === 'Enter') return false;
    if (['ArrowLeft', 'ArrowRight', 'Home', 'End', 'Tab'].includes(e.key) || e.ctrlKey) {
      e.preventDefault();
      if (e.key === 'Home' || (e.ctrlKey && e.key === 'a')) this.input.selectionStart = this.input.selectionEnd = 0;
      else this.moveEnd();
      return true;
    }
    return false;
  }

  moveEnd() {
    requestAnimationFrame(() => {
      this.input.selectionStart = this.input.selectionEnd = this.input.value.length;
    });
  }
}

// ------------------------------------------------------------------ simulador

export class Simulator {
  constructor(anchor) {
    this.anchor = anchor;
    // Mode en línia: la terminal va dins del bloc i només comprova els passos del bloc,
    // amb un sistema de fitxers propi. El mode de pàgina usa el panell fix inferior.
    this.inline = anchor.dataset.mode === 'inline';
    // Amb data-hide-checks es comproven els passos però no es mostra el resultat (exàmens).
    this.hideChecks = anchor.hasAttribute('data-hide-checks');
    this.id = anchor.dataset.id || (this.inline ? `${location.pathname}#${inlineIndex(anchor)}` : location.pathname);
    // Sistema de fitxers (amb l'historial i el directori actual): per defecte, el de l'exercici.
    // Els exercicis encadenats indiquen el mateix data-fs per continuar el mateix repositori.
    this.fsId = anchor.dataset.fs || this.id;
    this.repoPath = anchor.dataset.repo || null;
    // Altres repositoris que comproven els passos: data-repos="clone=~/b3_clone;github=/srv/..."
    this.extraRepos = parseRepos(anchor.dataset.repos, HOME);
    this.title = anchor.dataset.title || 'Terminal de Git';
    // Fitxers que es copien en la carpeta personal: data-files="~/setup.sh=../../files/setup.sh"
    this.files = (anchor.dataset.files || '').split(';').map((p) => p.trim()).filter(Boolean)
      .map((p) => p.split('=').map((x) => x.trim()));
    this.steps = [];
    this.progress = new Set(load(`progress:${this.id}`, []));
    this.checkpoints = new Checkpoints(load(`checkpoints:${this.id}`, null));
    // Registre de l'exercici: ordres executades i passos completats, per incloure'l en la descàrrega.
    this.log = load(`log:${this.id}`, []);
    this.queue = Promise.resolve();

    this.initFs();
    // El contingut del bloc es manté: la targeta o la terminal s'afigen al final.
    this.mount = el('div', { class: 'gs-mount' });
    this.anchor.append(this.mount);
    if (!this.inline) this.buildCard();
    this.buildPanel();
    this.collectSteps();
    this.renderSteps();
    if (this.inline) this.open(false);
    else if (load('open', false) && load('open-id', null) === this.id) this.open();
    // Avisa del primer estat (p. ex. l'examen marca la pregunta com a contestada).
    queueMicrotask(() => this.notify());
  }

  // Clau de localStorage del sistema de fitxers, l'historial i el directori actual.
  key(name) {
    return `fs:${this.fsId}:${name}`;
  }

  // Clau de les versions anteriors: un sistema de fitxers compartit per totes les pàgines
  // i un de propi per a cada bloc en línia.
  legacyKey(name) {
    return this.inline ? `inline:${this.id}:${name}` : name;
  }

  loadState(name, fallback) {
    const value = load(this.key(name), undefined);
    return value === undefined ? load(this.legacyKey(name), fallback) : value;
  }

  // Primera vegada amb la clau nova: el bloc en línia recupera el seu sistema de fitxers i el
  // mode de pàgina copia només els directoris de l'exercici del sistema de fitxers compartit.
  migrateFs() {
    const data = load(this.legacyKey('fs'), null);
    if (!data) return null;
    if (this.inline) {
      this.legacy = true;
      return data;
    }
    let old;
    try {
      old = MemFS.fromJSON(data);
    } catch {
      return null;
    }
    const fs = new MemFS();
    const dirs = [
      ...(this.repoPath ? this.allDirs() : []),
      ...this.files.map(([dest]) => normalize(dest.replace(/^~/, HOME))),
      GITCONFIG,
    ];
    for (const dir of dirs) {
      const tree = old.exportTree(dir);
      if (tree) fs.importTree(dir, tree);
    }
    fs.mkdirSync(HOME, true);
    return fs.toJSON();
  }

  // Esdeveniment per a qui integra el simulador (l'examen): l'estat ha canviat.
  notify() {
    this.anchor.dispatchEvent(new CustomEvent('gitsim:change', { bubbles: true }));
  }

  // Resum per a l'examen: passos completats, registre i (amb `repo`) el repositori en .tgz
  // codificat en base64. null si encara no s'ha executat cap ordre.
  state({ repo: withRepo = true } = {}) {
    if (!this.log.some((l) => !/^\[[^\]]*\] # /.test(l))) return null;
    const dir = this.repoPath ? this.repoDir() : null;
    let repo = null;
    if (withRepo && dir && this.fs.isDir(dir)) {
      const bytes = tgz(this.fs, dir, basename(dir));
      let bin = '';
      for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      repo = btoa(bin);
    }
    return {
      done: this.steps.filter((st) => this.progress.has(st.key)).map((st) => st.key),
      total: this.steps.length,
      log: [...this.log],
      repo,
    };
  }

  initFs() {
    const data = load(this.key('fs'), null) || this.migrateFs();
    try {
      this.fs = data ? MemFS.fromJSON(data) : new MemFS();
    } catch {
      this.fs = new MemFS();
    }
    // Abans el creava l'intèrpret; ara n'hi ha un per pestanya i es creen més tard.
    if (!this.fs.exists(HOME)) this.fs.mkdirSync(HOME, true);
    // L'historial és el mateix en totes les pestanyes; el directori actual és de cada pestanya.
    this.history = this.loadState('history', []);
    this.savedCwds = load(this.key('tabs'), null) || [this.loadState('cwd', HOME)];
    this.savedTab = load(this.key('tab'), 0);
    // L'estat antic d'un bloc en línia només era seu: un cop llegit, ja no cal.
    if (this.legacy) for (const name of ['fs', 'history', 'cwd']) remove(this.legacyKey(name));
    this.seedConfig();
    this.seedFiles();
    this.persist();
  }

  // Copia els fitxers de l'exercici (p. ex. l'script de preparació) si encara no hi són.
  async seedFiles() {
    for (const [dest, url] of this.files) {
      const abs = normalize(dest.replace(/^~/, HOME));
      if (this.fs.exists(abs)) continue;
      try {
        const res = await fetch(new URL(url, document.baseURI));
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const bytes = new Uint8Array(await res.arrayBuffer());
        if (this.fs.exists(abs)) continue;
        this.fs.mkdirSync(dirname(abs), true);
        this.fs.writeFileSync(abs, bytes);
        this.persist();
      } catch (e) {
        console.warn(`[gitsim] no s'ha pogut copiar ${url} en ${dest}`, e);
      }
    }
  }

  // ~/.gitconfig és el mateix en totes les terminals (pàgines i blocs en línia): es guarda a
  // part i es copia en el sistema de fitxers de cada terminal abans de cada ordre.
  // La sessió de gh i les claus SSH també són comunes: només cal configurar-les una vegada.
  syncAuthIn() {
    const shared = load(AUTH_KEY, null);
    if (shared === null || JSON.stringify(shared) === this.authSeen) return;
    for (const path of AUTH_FILES) {
      if (typeof shared[path] === 'string') {
        this.fs.mkdirSync(dirname(path), true);
        this.fs.writeFileSync(path, shared[path]);
      } else if (this.fs.isFile(path)) this.fs.unlinkSync(path);
    }
    this.authSeen = JSON.stringify(shared);
  }

  syncAuthOut() {
    const current = Object.fromEntries(AUTH_FILES.map((p) => [p, this.fs.isFile(p) ? this.fs.readFileSync(p, 'utf8') : null]));
    if (JSON.stringify(current) === this.authSeen) return;
    save(AUTH_KEY, current);
    this.authSeen = JSON.stringify(current);
  }

  syncConfigIn() {
    this.syncAuthIn();
    const shared = load(GITCONFIG_KEY, null);
    if (shared === null || shared === this.configSeen) return;
    this.fs.mkdirSync(HOME, true);
    this.fs.writeFileSync(GITCONFIG, shared);
    this.configSeen = shared;
  }

  // Només es guarda si l'ha canviat aquesta terminal: una terminal amb una còpia antiga
  // no sobreescriu els canvis d'una altra.
  syncConfigOut() {
    this.syncAuthOut();
    const current = this.fs.isFile(GITCONFIG) ? this.fs.readFileSync(GITCONFIG, 'utf8') : null;
    if (current === this.configSeen) return;
    save(GITCONFIG_KEY, current);
    this.configSeen = current;
  }

  // Configuració inicial: els àlies lg i lga que s'expliquen en els apunts.
  seedConfig() {
    this.configSeen = undefined;
    this.authSeen = undefined;
    this.syncConfigIn();
    if (this.configSeen !== undefined) return;
    const path = GITCONFIG;
    if (this.fs.exists(path)) return;
    const cfg = new ConfigFile(this.fs, path);
    cfg.set('alias.lg1', "log --graph --abbrev-commit --decorate --format=format:'%C(bold blue)%h%C(reset) - %C(bold green)(%ar)%C(reset) %C(white)%s%C(reset) %C(dim white)- %an%C(reset)%C(bold yellow)%d%C(reset)'");
    cfg.set('alias.lg', '!git lg1');
    cfg.set('alias.lga', '!git lg --all');
  }

  persist() {
    this.syncConfigOut();
    save(this.key('fs'), this.fs.toJSON());
    save(this.key('history'), this.history.slice(-500));
    this.saveTabs();
  }

  saveTabs() {
    if (!this.tabs?.length) return;
    save(this.key('tabs'), this.tabs.map((t) => t.shell.cwd));
    save(this.key('tab'), this.tabs.indexOf(this.active));
  }

  // ---- Pestanyes ----

  // La terminal i l'intèrpret de la pestanya activa.
  get term() { return this.active.term; }
  get shell() { return this.active.shell; }

  addTab(cwd) {
    const tab = {};
    const io = {
      write: (t) => tab.term.write(t),
      error: (t) => tab.term.write(t),
      clear: () => tab.term.clear(),
      editor: (path, content, opts) => this.editor.open(path, content, opts),
      download: saveFile,
      pager: (text, opts) => tab.term.page(text, opts),
      prompt: (question, opts) => tab.term.ask(question, opts),
      select: (question, options) => tab.term.select(question, options),
      exit: () => this.closeTab(tab),
    };
    tab.shell = new Shell({ fs: this.fs, io, history: this.history });
    if (cwd && this.fs.isDir(cwd)) tab.shell.cwd = cwd;
    tab.term = new Terminal(this.stack, {
      onCommand: (cmd) => this.run(cmd, tab),
      onComplete: (before) => this.complete(before),
      getPrompt: () => tab.shell.prompt(),
    });
    tab.term.history = this.termHistory;
    tab.term.historyIndex = this.termHistory.length;
    // El paginador es col·loca damunt de la terminal: ha d'estar en el mateix contenidor.
    tab.term.pager = new Pager(this.stack, tab.term.root);
    tab.term.root.hidden = true;
    tab.button = el('button', { class: 'gs-termtab', type: 'button', role: 'tab' });
    tab.label = el('span', { class: 'gs-termtab__label' });
    const close = el('span', { class: 'gs-termtab__close', title: 'Tanca la pestanya (Alt+W)', 'aria-hidden': 'true' }, ICONS.close);
    tab.button.append(tab.label, close);
    tab.button.addEventListener('click', (e) => {
      if (e.target.closest('.gs-termtab__close')) this.closeTab(tab);
      else this.activate(tab);
    });
    this.tabList.insertBefore(tab.button, this.newTabButton);
    this.tabs.push(tab);
    tab.term.refreshPrompt();
    return tab;
  }

  newTab() {
    if (this.modalOpen()) return;
    this.activate(this.addTab(this.active?.shell.cwd));
  }

  // Amb l'editor o el paginador oberts, les tecles són seues: no es canvia de pestanya.
  modalOpen() {
    return !this.editor.root.hidden || (!!this.active && (!!this.active.term.asking || !this.active.term.pager.root.hidden));
  }

  activate(tab, focus = true) {
    if (this.active && this.active !== tab && this.modalOpen()) return;
    this.active = tab;
    for (const t of this.tabs) t.term.root.hidden = t !== tab;
    this.renderTabs();
    this.saveTabs();
    this.refreshGraph();
    if (focus) {
      tab.term.scroll();
      tab.term.focus();
    }
  }

  // L'última pestanya no es tanca: `exit` tanca el panell, com abans.
  closeTab(tab) {
    if (this.tabs.length === 1) {
      if (!this.inline) this.close();
      return;
    }
    if (tab === this.active && this.modalOpen()) return;
    const i = this.tabs.indexOf(tab);
    this.tabs.splice(i, 1);
    tab.term.root.remove();
    tab.term.pager.root.remove();
    tab.button.remove();
    if (tab === this.active) this.activate(this.tabs[Math.min(i, this.tabs.length - 1)]);
    else {
      this.renderTabs();
      this.saveTabs();
    }
  }

  renderTabs() {
    this.tabBar.hidden = this.tabs.length < 2;
    this.tabs.forEach((t, i) => {
      const on = t === this.active;
      t.label.textContent = `${i + 1}: ${t.shell.displayPath(t.shell.cwd)}`;
      t.button.setAttribute('aria-selected', on ? 'true' : 'false');
      t.button.title = i < 9 ? `Alt+${i + 1}` : '';
    });
  }

  // Els directoris que ja no existeixen (després de reiniciar o tornar a un pas) passen a `dir`.
  fixCwds(dir) {
    for (const t of this.tabs) if (!this.fs.isDir(t.shell.cwd)) t.shell.cwd = dir;
    this.renderTabs();
  }

  // ---- Targeta dins de la pàgina ----

  buildCard() {
    const card = el('div', { class: 'gs-card' });
    card.innerHTML = `
      <div class="gs-card__icon">${ICONS.terminal}</div>
      <div class="gs-card__body">
        <div class="gs-card__content"></div>
        <div class="gs-progress"><div class="gs-progress__bar"></div></div>
        <p class="gs-card__status"></p>
      </div>`;
    // El text de la targeta és el contingut del bloc.
    const content = card.querySelector('.gs-card__content');
    content.append(...[...this.anchor.childNodes].filter((n) => n !== this.mount));
    if (!content.textContent.trim()) content.remove();
    const btn = el('button', { class: 'md-button md-button--primary gs-card__button', type: 'button' }, 'Obri la terminal');
    btn.addEventListener('click', () => this.open());
    card.querySelector('.gs-card__body').append(btn);
    this.mount.replaceChildren(card);
    this.cardStatus = card.querySelector('.gs-card__status');
    this.cardBar = card.querySelector('.gs-progress__bar');
  }

  // ---- Panell inferior ----

  buildPanel() {
    const panel = el('section', { class: `gs-panel${this.inline ? ' gs-panel--inline' : ''}`, hidden: '', 'aria-label': this.title });
    const resizer = el('div', { class: 'gs-panel__resizer', title: 'Arrossega per canviar l\'alçària' });
    const head = el('header', { class: 'gs-panel__head' });
    const title = el('div', { class: 'gs-panel__title' }, `${ICONS.terminal}<span>${this.title}</span>`);
    this.panelProgress = el('div', { class: 'gs-panel__progress' });
    const actions = el('div', { class: 'gs-panel__actions' });
    const button = (icon, label, fn) => {
      const b = el('button', { class: 'gs-icon-button', type: 'button', title: label, 'aria-label': label }, icon);
      b.addEventListener('click', fn);
      return b;
    };
    actions.append(button(ICONS.plus, 'Nova pestanya (Alt+T)', () => this.newTab()));
    if (this.repoPath) {
      actions.append(
        button(ICONS.download, 'Descarrega el repositori (.tgz)', () => this.download()),
        button(ICONS.reset, "Reinicia l'exercici", () => this.reset()),
      );
    }
    // Posició del panell: a la dreta (per defecte) o avall. En línia no es mou ni s'amaga.
    if (!this.inline) {
      this.dockButton = button('', '', () => this.setDock(this.dock === 'right' ? 'bottom' : 'right'));
      this.dockButton.classList.add('gs-panel__dock');
      actions.append(this.dockButton, button(ICONS.minimize, 'Amaga la terminal', () => this.close()));
    }
    // La terminal sempre es veu; el graf de commits s'activa al costat.
    this.graphButton = el('button', {
      class: 'gs-switch', type: 'button', role: 'switch', 'aria-label': 'Graf de commits', 'aria-checked': 'false',
    }, `${ICONS.graph}<span class="gs-switch__label">Graf</span><span class="gs-switch__track" aria-hidden="true"></span>`);
    this.graphButton.addEventListener('click', () => this.setGraph(!this.graphOn));
    if (this.hideChecks) this.panelProgress.hidden = true;
    head.append(title, this.graphButton, this.panelProgress, actions);
    const body = el('div', { class: 'gs-panel__body' });
    panel.append(resizer, head, body);
    if (this.inline) resizer.hidden = true;
    (this.inline ? this.mount : document.body).append(panel);
    this.panel = panel;

    // Pestanyes de terminal: la barra només es veu quan n'hi ha més d'una.
    this.body = body;
    const pane = el('div', { class: 'gs-terms' });
    this.tabBar = el('div', { class: 'gs-termtabs', hidden: '' });
    this.tabList = el('div', { class: 'gs-termtabs__list', role: 'tablist', 'aria-label': 'Pestanyes de la terminal' });
    this.newTabButton = el('button', { class: 'gs-termtabs__new', type: 'button', title: 'Nova pestanya (Alt+T)', 'aria-label': 'Nova pestanya' }, ICONS.plus);
    this.newTabButton.addEventListener('click', () => this.newTab());
    this.tabList.append(this.newTabButton);
    this.tabBar.append(this.tabList);
    this.stack = el('div', { class: 'gs-terms__stack' });
    pane.append(this.tabBar, this.stack);
    body.append(pane);
    this.pane = pane;
    this.editor = new Editor(body);
    this.tabs = [];
    this.termHistory = [...this.history];
    for (const cwd of this.savedCwds) this.addTab(cwd);
    this.activate(this.tabs[Math.min(Math.max(0, this.savedTab), this.tabs.length - 1)], false);
    // Alt+T, Alt+W i Alt+1…9: Ctrl+Shift+T i Ctrl+T són del navegador i la pàgina no les rep.
    panel.addEventListener('keydown', (e) => {
      if (!e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      if (e.code === 'KeyT') {
        e.preventDefault();
        this.newTab();
      } else if (e.code === 'KeyW' && this.tabs.length > 1) {
        e.preventDefault();
        this.closeTab(this.active);
      } else if (/^Digit[1-9]$/.test(e.code) && this.tabs[Number(e.code.slice(5)) - 1]) {
        e.preventDefault();
        this.activate(this.tabs[Number(e.code.slice(5)) - 1]);
      }
    }, true);
    this.graph = new GraphView(body, {
      fs: this.fs,
      home: HOME,
      dirs: this.repoPath ? this.allDirs().map((path, i) => ({ path, label: this.dirLabels()[i] })) : [],
      getCwd: () => this.shell.cwd,
    });
    // Si s'escriu mentre es veu el graf, es torna a la terminal amb el que s'ha escrit.
    this.graph.root.addEventListener('keydown', (e) => {
      if (e.key.length !== 1 || e.ctrlKey || e.metaKey || e.altKey || e.target.tagName === 'SELECT' || e.key === ' ') return;
      e.preventDefault();
      this.term.focus();
      this.term.input.value += e.key;
      this.term.autosize();
    });
    // Separador de la vista dividida: es pot arrossegar.
    this.splitRatio = load('split', 0.5);
    this.splitter = el('div', { class: 'gs-split', role: 'separator', title: 'Arrossega per repartir l\'espai' });
    body.insertBefore(this.splitter, this.graph.root);
    this.splitter.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.splitter.setPointerCapture(e.pointerId);
      const move = (ev) => {
        const r = body.getBoundingClientRect();
        const ratio = this.splitRow() ? (ev.clientX - r.left) / r.width : (ev.clientY - r.top) / r.height;
        this.splitRatio = Math.max(0.2, Math.min(0.8, ratio));
        this.applySplit();
      };
      const up = () => {
        this.splitter.removeEventListener('pointermove', move);
        this.splitter.removeEventListener('pointerup', up);
        save('split', this.splitRatio);
        this.term.scroll();
      };
      this.splitter.addEventListener('pointermove', move);
      this.splitter.addEventListener('pointerup', up);
    });

    if (!this.inline) {
      this.fab = el('button', { class: 'gs-fab gs-button gs-button--primary', type: 'button', hidden: '', title: 'Obri la terminal' }, `${ICONS.terminal}<span>Terminal</span>`);
      this.fab.addEventListener('click', () => this.open());
      document.body.append(this.fab);
    }

    // Mida ajustable: alçària quan està avall i amplària quan està a la dreta.
    this.dock = load('dock', 'right');
    this.height = load('height', Math.round(window.innerHeight * 0.42));
    this.width = load('width', Math.round(window.innerWidth * 0.4));
    resizer.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      resizer.setPointerCapture(e.pointerId);
      const move = (ev) => {
        if (this.side() === 'right') this.width = window.innerWidth - ev.clientX;
        else this.height = window.innerHeight - ev.clientY;
        this.layout();
      };
      const up = () => {
        resizer.removeEventListener('pointermove', move);
        resizer.removeEventListener('pointerup', up);
        save('height', this.height);
        save('width', this.width);
      };
      resizer.addEventListener('pointermove', move);
      resizer.addEventListener('pointerup', up);
    });
    this.cleanup = new AbortController();
    window.addEventListener('resize', () => this.layout(), { signal: this.cleanup.signal });
    this.layout();
    this.setGraph(load('graph', load('view', 'terminal') !== 'terminal'), false);
  }

  // Vista dividida: costat a costat amb el panell avall, una damunt de l'altra a la dreta
  // o quan el panell és estret. En línia cal més amplària: el contingut de la pàgina és estret.
  splitRow() {
    const min = this.inline ? 960 : 720;
    return this.side() === 'bottom' && this.panel.getBoundingClientRect().width >= min;
  }

  applySplit() {
    const split = this.graphOn;
    const row = split && this.splitRow();
    this.body.classList.toggle('gs-panel__body--split', split);
    this.body.classList.toggle('gs-panel__body--row', row);
    this.splitter.hidden = !split;
    this.splitter.setAttribute('aria-orientation', row ? 'vertical' : 'horizontal');
    this.body.style.setProperty('--gs-split', `${Math.round(this.splitRatio * 1000) / 10}%`);
  }

  setGraph(on, focus = true) {
    this.graphOn = on;
    this.graphButton.setAttribute('aria-checked', on ? 'true' : 'false');
    this.graphButton.title = on ? 'Amaga el graf de commits' : 'Mostra el graf de commits al costat de la terminal';
    save('graph', on);
    this.graph.root.hidden = !on;
    this.applySplit();
    if (on) this.graph.refresh();
    if (focus) {
      this.term.scroll();
      this.term.focus();
    }
  }

  // Torna a dibuixar el graf si es veu (després d'una ordre, de tornar a un pas...).
  refreshGraph() {
    if (this.graph && this.graph.visible) this.graph.refresh();
  }

  // En pantalles estretes el panell sempre va avall.
  side() {
    if (this.inline) return 'bottom';
    return this.dock === 'right' && window.innerWidth >= 960 ? 'right' : 'bottom';
  }

  setDock(dock) {
    this.dock = dock;
    save('dock', dock);
    this.layout();
    this.term.scroll();
    this.term.focus();
  }

  // Col·loca el panell i deixa espai a la pàgina perquè no tape el contingut.
  layout() {
    if (this.inline) {
      if (this.splitter) this.applySplit();
      return;
    }
    const right = this.side() === 'right';
    this.height = Math.max(160, Math.min(window.innerHeight - 80, this.height));
    this.width = Math.max(320, Math.min(window.innerWidth - 320, this.width));
    this.panel.classList.toggle('gs-panel--right', right);
    if (this.splitter) this.applySplit();
    this.panel.style.height = right ? '' : `${this.height}px`;
    this.panel.style.width = right ? `${this.width}px` : '';
    this.panel.querySelector('.gs-panel__resizer').title = right ? "Arrossega per canviar l'amplària" : "Arrossega per canviar l'alçària";
    const label = right ? 'Mou la terminal avall' : 'Mou la terminal a la dreta';
    this.dockButton.innerHTML = right ? ICONS.dockBottom : ICONS.dockRight;
    this.dockButton.title = label;
    this.dockButton.setAttribute('aria-label', label);
    this.dockButton.hidden = window.innerWidth < 960;
    const open = !this.panel.hidden;
    document.body.style.paddingBottom = open && !right ? `${this.height}px` : '';
    document.body.style.paddingRight = open && right ? `${this.width}px` : '';
    // Material amaga les barres laterals segons l'amplària de la finestra, no segons l'espai
    // que li queda a la pàgina. Amb la terminal a la dreta s'apliquen els mateixos llindars
    // (76.25em per a la navegació i 60em per a la taula de continguts) a l'espai restant.
    const free = window.innerWidth - (open && right ? this.width : 0);
    document.body.classList.toggle('gs-hide-nav', open && right && free < 1220);
    document.body.classList.toggle('gs-hide-toc', open && right && free < 960);
  }

  open(focus = true) {
    this.panel.hidden = false;
    if (this.fab) this.fab.hidden = true;
    this.layout();
    if (!this.inline) {
      save('open', true);
      save('open-id', this.id);
    }
    if (!this.welcomed) {
      this.welcomed = true;
      this.term.write(
        ansi.bold('Simulador de Git') + ' — tot s\'executa en el teu navegador.\n' +
        `Escriu ${ansi.bold('help')} per vore les ordres disponibles i ${ansi.bold('git help')} per a les de Git.\n` +
        `El botó ${ansi.bold('Graf')} mostra els commits i les branques del repositori.\n` +
        (this.repoPath ? `Aquest exercici es comprova en ${this.dirLabels().map((l) => ansi.bold(l)).join(', ').replace(/, ([^,]*)$/, ' i $1')}.\n` : '') + '\n',
      );
      this.term.refreshPrompt();
    }
    if (this.graphOn) this.graph.refresh();
    if (focus) {
      this.term.focus();
      this.term.scroll();
    }
  }

  close() {
    this.panel.hidden = true;
    this.fab.hidden = false;
    this.layout();
    save('open', false);
  }

  // Afig una línia al registre de l'exercici, amb la data i l'hora.
  addLog(line) {
    if (!this.repoPath) return;
    const d = new Date();
    const p = (n) => String(n).padStart(2, '0');
    const stamp = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
    this.log.push(`[${stamp}] ${line}`);
    if (this.log.length > 5000) this.log.splice(0, this.log.length - 5000);
    save(`log:${this.id}`, this.log);
  }

  run(cmd, tab = this.active) {
    this.queue = this.queue.then(async () => {
      const { shell, term } = tab;
      if (cmd.trim()) this.addLog(`${shell.displayPath(shell.cwd)}$ ${cmd.trim()}`);
      this.syncConfigIn();
      const hadHomeRepo = this.fs.exists(`${HOME}/.git`);
      try {
        await shell.run(cmd);
      } catch (e) {
        console.error(e);
        term.write(`error intern del simulador: ${e.message}\n`);
      }
      if (!hadHomeRepo && this.fs.exists(`${HOME}/.git`)) this.warnHomeRepo(term);
      // Una altra pestanya pot haver esborrat el directori d'aquesta.
      if (this.tabs.includes(tab)) this.fixCwds(HOME);
      this.persist();
      await this.check();
      this.refreshGraph();
      this.notify();
    });
    return this.queue;
  }

  // Un error habitual: fer `git init` en la carpeta personal en lloc de la de l'exercici.
  warnHomeRepo(term) {
    const target = this.repoPath ? this.repoDir() : null;
    if (target === HOME) return;
    term.write(ansi.yellow(
      `\nAtenció: has creat el repositori en la carpeta personal (~)${target ? `, però l'exercici es comprova en ${target.replace(HOME, '~')}` : ''}.\n` +
      'Així, tots els fitxers de ~ formen part del repositori. Per desfer-ho, esborra la carpeta .git:\n\n',
    ) + '  rm -rf ~/.git\n\n');
  }

  // ---- Autocompletat ----

  async complete(before) {
    const m = before.match(/(?:^|[\s;&|])([^\s;&|]*)$/);
    const word = m ? m[1] : '';
    const words = before.trim().split(/\s+/);
    const atCommand = before.trimStart() === word && !before.endsWith(' ');
    let candidates = [];
    if (atCommand) {
      candidates = COMMAND_NAMES;
    } else if (words[0] === 'git' && (words.length === 1 || (words.length === 2 && !before.endsWith(' ')))) {
      const aliases = new ConfigFile(this.fs, `${HOME}/.gitconfig`).read().filter((e) => e.section === 'alias').map((e) => e.key);
      candidates = [...GIT_COMMANDS, ...aliases];
    } else if (words[0] === 'git' && GIT_COMMANDS.includes(words[1]) && word.startsWith('-')) {
      candidates = await gitCommandOptions(words[1]);
    } else if (words[0] === 'git' && words[1] === 'config') {
      candidates = this.configCandidates(before.endsWith(' ') ? words.slice(2) : words.slice(2, -1));
    } else {
      // `cd` només accepta directoris.
      candidates = this.pathCandidates(word, { dirsOnly: words[0] === 'cd' });
      const refCmds = ['switch', 'checkout', 'merge', 'rebase', 'branch', 'log', 'diff', 'reset', 'show', 'tag', 'push', 'pull', 'fetch', 'remote'];
      if (words[0] === 'git' && refCmds.includes(words[1])) {
        const repo = this.shell.findRepo();
        if (repo) {
          const list = [];
          const walk = (d, prefix) => {
            if (!this.fs.isDir(d)) return;
            for (const n of this.fs.readdirSync(d)) {
              if (this.fs.isDir(`${d}/${n}`)) walk(`${d}/${n}`, `${prefix}${n}/`);
              else if (n !== 'HEAD') list.push(prefix + n);
            }
          };
          walk(`${repo}/.git/refs/heads`, '');
          // Branques remotes (origin/main) i noms dels remots (origin)
          if (!['push', 'remote'].includes(words[1])) walk(`${repo}/.git/refs/remotes`, '');
          const remotes = new ConfigFile(this.fs, `${repo}/.git/config`).read()
            .filter((e) => e.section === 'remote' && e.key === 'url').map((e) => e.subsection);
          if (['push', 'pull', 'fetch', 'remote'].includes(words[1])) list.unshift(...remotes);
          candidates = [...list, ...candidates];
        }
      }
    }
    const matches = [...new Set(candidates)].filter((c) => c.startsWith(word)).sort();
    if (!matches.length) return null;
    if (matches.length === 1) {
      const full = matches[0];
      return { insert: full.slice(word.length) + (/[/.=]$/.test(full) ? '' : ' ') };
    }
    let prefix = matches[0];
    for (const c of matches) while (!c.startsWith(prefix)) prefix = prefix.slice(0, -1);
    if (prefix.length > word.length) return { insert: prefix.slice(word.length) };
    return { options: matches.map((c) => (c.endsWith('/') ? c.slice(0, -1).split('/').pop() + '/' : c.split('/').pop())) };
  }

  // git config: noms de clau en la primera posició després de les opcions.
  configCandidates(prev) {
    if (prev.some((a) => !a.startsWith('-'))) return [];
    const repo = this.shell.findRepo();
    const files = [`${HOME}/.gitconfig`, ...(repo ? [`${repo}/.git/config`] : [])];
    // Les claus dels fitxers es guarden en minúscules: no les repetim si ja estan en la llista.
    const known = new Set(CONFIG_KEYS.map((k) => k.toLowerCase()));
    const existing = files.flatMap((f) => new ConfigFile(this.fs, f).read().map(formatKey))
      .filter((k) => !known.has(k.toLowerCase()));
    return [...CONFIG_KEYS, ...existing];
  }

  pathCandidates(word, { dirsOnly = false } = {}) {
    const slash = word.lastIndexOf('/');
    const dirPart = slash >= 0 ? word.slice(0, slash + 1) : '';
    const dir = this.shell.resolve(dirPart || '.');
    if (!this.fs.isDir(dir)) return [];
    return this.fs.readdirSync(dir)
      .filter((n) => n !== '.git' || word.includes('.git'))
      .filter((n) => !dirsOnly || this.fs.isDir(`${dir}/${n}`))
      .map((n) => dirPart + n + (this.fs.isDir(`${dir}/${n}`) ? '/' : ''));
  }

  // ---- Passos de l'exercici ----

  collectSteps() {
    // En línia, els passos del bloc; en pàgina, els de l'article fora dels blocs en línia.
    const scope = this.inline ? this.anchor : this.anchor.closest('article') || document;
    const markers = [...scope.querySelectorAll('[data-check]')]
      .filter((m) => this.inline || !m.closest('.gitsim[data-mode="inline"]'));
    if (this.hideChecks) {
      // Es comproven igual, però sense icones ni marques en l'enunciat.
      this.steps = markers.map((m, i) => {
        const li = m.closest('li') || m.parentElement;
        return { li, icon: null, index: i, expr: m.dataset.check, key: m.dataset.key || String(i), errors: stepErrors(m, li) };
      });
      this.groups = [];
      return;
    }
    this.steps = markers.map((m, i) => {
      const li = m.closest('li') || m.parentElement;
      li.classList.add('gs-step');
      // En les llistes amb paràgrafs, la icona va dins del primer paràgraf.
      const target = li.firstElementChild && li.firstElementChild.tagName === 'P' ? li.firstElementChild : li;
      let icon = li.querySelector('.gs-step__icon');
      if (!icon) {
        icon = el('button', { class: 'gs-step__icon', type: 'button', disabled: '' });
        target.prepend(icon);
      }
      const step = {
        li, icon, index: i, expr: m.dataset.check, key: m.dataset.key || String(i),
        // Errors opcionals: el primer que es compleix en el pas actual el marca com a erroni.
        errors: stepErrors(m, li),
      };
      icon.addEventListener('click', () => this.rewind(step));
      return step;
    });
    // Elements de llista que agrupen subpassos
    this.groups = [...new Set(this.steps.map((s) => s.li.parentElement?.closest('li')).filter(Boolean))];
  }

  renderSteps() {
    if (this.hideChecks) return;
    let current = null;
    for (const s of this.steps) {
      const done = this.progress.has(s.key);
      s.li.classList.toggle('gs-step--done', done);
      s.li.classList.remove('gs-step--current');
      const rewindable = done && this.checkpoints.has(s.key);
      s.icon.disabled = !rewindable;
      s.icon.title = rewindable ? 'Torna a aquest pas' : '';
      if (rewindable) s.icon.setAttribute('aria-label', `Torna al pas ${s.index + 1}`);
      else s.icon.removeAttribute('aria-label');
      if (!done && !current) current = s;
    }
    if (current) current.li.classList.add('gs-step--current');
    for (const s of this.steps) {
      const error = s === current && this.failure?.key === s.key ? this.failure.error : null;
      s.li.classList.toggle('gs-step--failed', !!error);
      let note = s.li.querySelector(':scope > .gs-step__error');
      if (error) {
        if (!note) {
          note = el('div', { class: 'gs-step__error', role: 'alert' });
          const target = s.icon.parentElement === s.li ? s.icon.nextSibling : s.icon.parentElement.nextSibling;
          s.li.insertBefore(note, target);
        }
        note.innerHTML = error.html;
        s.icon.title = error.line;
      } else if (note) note.remove();
    }
    for (const g of this.groups) {
      const sub = this.steps.filter((s) => g.contains(s.li) && s.li !== g);
      g.classList.toggle('gs-group--done', sub.length > 0 && sub.every((s) => this.progress.has(s.key)));
    }
    const total = this.steps.length;
    const done = this.steps.filter((s) => this.progress.has(s.key)).length;
    const pct = total ? Math.round((done / total) * 100) : 0;
    const text = total
      ? done === total ? `Exercici completat: ${total} de ${total} passos 🎉` : `${done} de ${total} passos completats`
      : 'Aquest exercici no té passos amb comprovació automàtica.';
    if (this.cardStatus) {
      this.cardStatus.textContent = text;
      this.cardBar.style.width = `${pct}%`;
    }
    this.panelProgress.innerHTML = total
      ? `<div class="gs-progress"><div class="gs-progress__bar" style="width:${pct}%"></div></div><span>${done}/${total}</span>`
      : '';
  }

  async check() {
    if (!this.repoPath || !this.steps.length) return;
    const dir = this.repoDir();
    let helpers;
    try {
      helpers = await buildHelpers(this.fs, HOME, dir, this.extraRepos);
    } catch (e) {
      console.warn('[gitsim] no s\'ha pogut llegir el repositori', e);
      return;
    }
    const newlyDone = [];
    const failureOf = (s) => s.errors.find((e) => evaluate(e.expr, helpers)) || null;
    for (const s of this.steps) {
      if (this.progress.has(s.key)) continue;
      if (failureOf(s) || !evaluate(s.expr, helpers)) break;
      this.progress.add(s.key);
      newlyDone.push(s);
    }
    if (newlyDone.length) {
      save(`progress:${this.id}`, [...this.progress]);
      for (const s of newlyDone) this.checkpoints.save(s.key, this.fs, this.allDirs(), this.shell.cwd);
      for (const s of newlyDone) this.addLog(`# ✔ Pas ${s.index + 1} completat`);
      save(`checkpoints:${this.id}`, this.checkpoints);
      this.renderSteps();
      const current = this.steps.find((s) => !this.progress.has(s.key));
      if (this.hideChecks) {
        // Sense resultat visible: ni marques, ni desplaçament, ni missatges.
      } else {
        for (const s of newlyDone) {
          s.li.classList.add('gs-step--flash');
          setTimeout(() => s.li.classList.remove('gs-step--flash'), 1500);
        }
        if (current) this.scrollIntoView(current.li);
        else {
          this.term.write(ansi.boldGreen('\nHas completat tots els passos de l\'exercici!\n\n'));
          // Sense confeti en els exàmens, encara que mostren els passos.
          if (!this.anchor.closest('[data-exam-id]')) confetti();
        }
      }
    }
    // Error en el pas actual: es mostra mentre dure i s'avisa en el terminal només quan apareix.
    const current = this.steps.find((s) => !this.progress.has(s.key));
    const error = current ? failureOf(current) : null;
    const failure = error ? { key: current.key, error } : null;
    if (failure?.key !== this.failure?.key || failure?.error !== this.failure?.error) {
      this.failure = failure;
      this.renderSteps();
      if (failure) {
        this.addLog(`# ✗ Pas ${current.index + 1}: ${error.line}`);
        if (!this.hideChecks) {
          this.term.write(ansi.red(`\n✗ Pas ${current.index + 1}: ${error.text}\n\n`));
          this.scrollIntoView(current.li);
        }
      }
    }
  }

  scrollIntoView(node) {
    // En línia, la terminal és dins del contingut: moure la pàgina la trauria de la vista.
    if (this.inline) return;
    const rect = node.getBoundingClientRect();
    const visibleBottom = window.innerHeight - (this.panel.hidden || this.side() === 'right' ? 0 : this.height);
    if (rect.top < 80 || rect.bottom > visibleBottom) {
      window.scrollTo({ top: window.scrollY + rect.top - Math.max(100, (visibleBottom - rect.height) / 2), behavior: 'smooth' });
    }
  }

  // ---- Punts de control ----

  repoDir() {
    return normalize(this.repoPath.replace(/^~/, HOME));
  }

  // Tots els directoris de l'exercici: el repositori principal i els altres (clon, remot...).
  allDirs() {
    return [this.repoDir(), ...this.extraRepos.map(([, p]) => p)];
  }

  // Noms per mostrar: ~/bloc3_exercici, github.com/alumne/bloc3_exercici...
  dirLabels() {
    return this.allDirs().map((d) => (d.startsWith(GITHUB_ROOT + '/')
      ? `github.com/${d.slice(GITHUB_ROOT.length + 1).replace(/\.git$/, '')}`
      : d.replace(HOME, '~')));
  }

  labelList() {
    const l = this.dirLabels();
    return l.length > 1 ? `${l.slice(0, -1).join(', ')} i ${l[l.length - 1]}` : l[0];
  }

  // Torna el repositori a l'estat en què es va completar el pas i desmarca els següents.
  rewind(step) {
    if (!this.progress.has(step.key) || !this.checkpoints.has(step.key)) return;
    const n = step.index + 1;
    const many = this.extraRepos.length > 0;
    const ok = window.confirm(`Vols tornar al pas ${n}? ${many ? 'Els repositoris' : 'El directori'} ${this.labelList()} ${many ? 'tornaran' : 'tornarà'} a l'estat en què el vas completar i es perdrà el que hages fet després.`);
    if (!ok) return;
    this.queue = this.queue.then(() => {
      const dir = this.repoDir();
      let cwd;
      try {
        cwd = this.checkpoints.restore(step.key, this.fs, dir);
      } catch (e) {
        console.error(e);
        this.term.write(ansi.red(`\nNo s'ha pogut tornar al pas ${n}: ${e.message}\n\n`));
        this.term.refreshPrompt();
        return;
      }
      if (cwd && this.fs.isDir(cwd)) this.shell.cwd = cwd;
      this.fixCwds(this.fs.isDir(dir) ? dir : dirname(dir));
      const keep = this.steps.slice(0, step.index + 1).map((s) => s.key);
      this.progress = new Set(keep);
      this.checkpoints.keepOnly(keep);
      save(`progress:${this.id}`, keep);
      save(`checkpoints:${this.id}`, this.checkpoints);
      this.persist();
      this.failure = null;
      this.renderSteps();
      this.addLog(`# ↺ Torna al pas ${n}`);
      this.notify();
      const many = this.extraRepos.length > 0;
      this.term.write(ansi.yellow(`\nHas tornat al pas ${n}: ${this.labelList()} ${many ? 'estan' : 'està'} com quan el vas completar.\n\n`));
      this.refreshGraph();
      this.term.refreshPrompt();
      const current = this.steps.find((s) => !this.progress.has(s.key));
      if (current) this.scrollIntoView(current.li);
    });
  }

  // ---- Accions ----

  // `ask: false` reinicia sense confirmació ni missatge (l'examen, en entregar-lo).
  async reset({ ask = true } = {}) {
    const many = this.extraRepos.length > 0;
    if (ask && !window.confirm(`Vols esborrar ${many ? 'els repositoris' : 'el directori'} ${this.labelList()} i reiniciar el progrés d'aquest exercici?`)) return;
    for (const dir of this.allDirs()) {
      if (this.fs.exists(dir)) this.fs.rmRecursive(dir);
    }
    this.fixCwds(HOME);
    this.progress.clear();
    this.checkpoints.clear();
    save(`progress:${this.id}`, []);
    save(`checkpoints:${this.id}`, this.checkpoints);
    this.persist();
    this.failure = null;
    this.log = [];
    save(`log:${this.id}`, this.log);
    this.renderSteps();
    this.seedFiles();
    this.refreshGraph();
    this.notify();
    if (!ask) return;
    this.term.write(ansi.yellow(`\nS'ha esborrat ${this.labelList()} i s'ha reiniciat el progrés.\n\n`));
    this.term.refreshPrompt();
  }

  download() {
    const dir = this.repoDir();
    if (!this.fs.isDir(dir)) {
      this.term.write(ansi.yellow(`\nEncara no existeix el directori ${this.repoPath}.\n\n`));
      return;
    }
    const name = basename(dir);
    // L'historial va al costat del directori, no dins, perquè no aparega com a fitxer nou en git status.
    const historyText = this.log.length ? this.log.join('\n') + '\n' : '';
    saveFile(`${name}.tgz`, tgz(this.fs, dir, name, { [`${name}-historial.txt`]: historyText }), 'application/gzip');
  }

  // Treu el panell, el botó flotant i l'espai reservat a la pàgina.
  destroy() {
    this.cleanup.abort();
    this.panel.remove();
    if (this.fab) this.fab.remove();
    document.body.style.paddingBottom = '';
    document.body.style.paddingRight = '';
    document.body.classList.remove('gs-hide-nav', 'gs-hide-toc');
  }
}

// Fa que el navegador descarregue unes dades com a fitxer.
function saveFile(name, data, type) {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const a = el('a', { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const active = new Set();

// Posició d'un bloc en línia entre els de la pàgina: identificador per defecte.
function inlineIndex(anchor) {
  return [...document.querySelectorAll('.gitsim[data-mode="inline"]')].indexOf(anchor);
}

function find(anchor) {
  for (const sim of active) if (sim.anchor === anchor) return sim;
  return null;
}

// Estat d'un simulador per a l'examen (null si no s'ha carregat o no s'ha fet res).
export function state(anchor, opts) {
  return find(anchor)?.state(opts) ?? null;
}

// Esborra el repositori i el progrés d'un simulador sense preguntar.
export function clear(anchor) {
  return find(anchor)?.reset({ ask: false });
}

// Es crida en cada càrrega de pàgina, també amb la navegació instantània de Material,
// que canvia el contingut sense recarregar: els simuladors de la pàgina anterior es desmunten.
export function init() {
  installTooltips();
  for (const sim of active) {
    if (!sim.anchor.isConnected) {
      sim.destroy();
      active.delete(sim);
    }
  }
  for (const anchor of document.querySelectorAll('.gitsim:not([data-ready])')) {
    anchor.dataset.ready = '1';
    active.add(new Simulator(anchor));
  }
}
