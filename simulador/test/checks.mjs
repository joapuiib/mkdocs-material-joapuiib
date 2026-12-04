// Executa un escenari i avalua els passos d'un exercici (data-check) després de cada ordre.
// L'escenari és el camí correcte: si un error del pas actual es compleix, la prova falla.
// Els repositoris es lligen de l'element .gitsim de l'exercici (data-repo i data-repos).
import { MemFS } from '../src/memfs.js';
import { Shell } from '../src/shell/shell.js';
import { buildHelpers, parseRepos, evaluate } from '../src/checks.js';
import { readFileSync } from 'node:fs';

const [,, scriptPath, mdPath, repoArg] = process.argv;
const md = readFileSync(mdPath, 'utf8');
const HOME = '/home/alumne';
// Passos en ordre: marcadors <i data-check="..."> i blocs /// check | ... (o ///> check | ...).
const STEP_RE = /data-check="([^"]*)"|^[ \t]*\/{3,}[^\s\w/]?[ \t]*check[ \t]*\|[ \t]*(.*?)[ \t]*$/gm;
const unescape = (t) => t.replace(/&quot;/g, '"').replace(/&gt;/g, '>').replace(/&lt;/g, '<').replace(/&amp;/g, '&');
const checks = [];
const errors = [];
// Errors de cada pas: blocs /// error | cond, en una línia (///# error | cond # missatge) o en diverses.
// La condició acaba en el primer delimitador, com en l'extensió inline_blocks (':' per defecte).
const ERROR_RE = /^[ \t]*\/{3,}([^\s\w/])?[ \t]*error[ \t]*\|[ \t]*(.*?)[ \t]*$/;
for (const line of md.split('\n')) {
  const step = [...line.matchAll(STEP_RE)][0];
  if (step) {
    checks.push(step[1] !== undefined ? unescape(step[1]) : step[2]);
    const legacy = line.match(/data-error="([^"]*)"/);
    errors.push(legacy ? [unescape(legacy[1])] : []);
    continue;
  }
  const err = line.match(ERROR_RE);
  if (err && errors.length) {
    const delim = err[1] || ':';
    errors[errors.length - 1].push(err[2].split(delim)[0].trim());
  }
}
const repo = ((md.match(/data-repo="([^"]*)"/) || md.match(/^\s+repo:\s*(\S+)/m)) || [])[1] || `~/${repoArg}`;
const extra = parseRepos(((md.match(/data-repos="([^"]*)"/) || md.match(/^\s+repos:\s*(\S+)/m)) || [])[1], HOME);
const dir = repo.replace(/^~/, HOME);
const fs = new MemFS();
const io = { write() {}, error() {}, clear() {}, editor: async (_p, c) => c };
const shell = new Shell({ fs, io });
let next = 0;
for (const line of readFileSync(scriptPath, 'utf8').split('\n')) {
  if (line.startsWith('@file ')) { const [, dest, src] = line.split(/\s+/); fs.writeFileSync(dest.replace(/^~/, HOME), readFileSync(src)); continue; }
  if (!line.trim() || line.startsWith('#') || line.startsWith('@')) continue;
  await shell.run(line);
  const h = await buildHelpers(fs, HOME, dir, extra);
  while (next < checks.length) {
    const failed = errors[next].find((e) => evaluate(e, h));
    if (failed) {
      console.log(`✗ ${String(next + 1).padStart(2)} error: ${failed}   ← ${line}`);
      process.exit(1);
    }
    if (!evaluate(checks[next], h)) break;
    console.log(`✔ ${String(next + 1).padStart(2)} ${checks[next]}   ← ${line}`);
    next++;
  }
}
console.log(`\n${next}/${checks.length} passos completats`);
if (next < checks.length) console.log('Primer pendent:', checks[next]);
process.exit(next === checks.length ? 0 : 1);
