// Autenticació amb «GitHub»: sense configurar-la, push falla, i pull només en els privats.
import assert from 'node:assert/strict';
import { MemFS } from '../src/memfs.js';
import { Shell, stripAnsi } from '../src/shell/shell.js';

let out = '';
const write = (t) => { out += stripAnsi(t); };
const shell = new Shell({ fs: new MemFS(), io: { write, error: write, clear: () => {} } });

async function run(line, status = 0, pattern = null) {
  out = '';
  assert.equal(await shell.run(line), status, `${line}\n${out}`);
  if (pattern) assert.match(out, pattern, line);
}

const NO_HTTPS = /could not read Username for 'https:\/\/github\.com'/;
const NO_SSH = /Permission denied \(publickey\)/;

await run('gh repo list', 4, /gh auth login/);
await run('gh auth status', 1, /not logged into/);
await run('gh auth login -p ftp', 1, /valid values are/);

// HTTPS
await run('gh auth login', 0, /Logged in as alumne/);
await run('gh auth status', 0, /protocol: https/);
await run('gh repo create r --public');
await run('git config --global user.name A && git config --global user.email a@a');
await run('git clone https://github.com/alumne/r.git && cd r');
await run('echo a > a.txt && git add . && git commit -m a');
await run('git push -u origin main');
await run('gh auth logout');
await run('git push', 128, NO_HTTPS);
await run('git pull');
await run('git fetch');
await run('git clone https://github.com/alumne/r.git ../public');

// SSH
await run('git remote set-url origin git@github.com:alumne/r.git');
await run('git push', 128, NO_SSH);
await run('git pull', 128, NO_SSH);
await run('git clone git@github.com:alumne/r.git ../ssh', 128, NO_SSH);
await run('gh auth login --git-protocol=ssh', 0, /Uploaded the SSH key/);
await run('git push');
await run('git pull');

// La sessió SSH no configura HTTPS fins a `gh auth setup-git`.
await run('git remote set-url origin https://github.com/alumne/r.git');
await run('git push', 128, NO_HTTPS);
await run('gh auth setup-git');
await run('git push');

// Canviar de protocol desconfigura l'anterior.
await run('gh auth login');
await run('git pull');
await run('git remote set-url origin git@github.com:alumne/r.git');
await run('git push', 128, NO_SSH);
await run('git pull', 128, NO_SSH);
await run('gh auth login -p ssh');
await run('git pull');
await run('git remote set-url origin https://github.com/alumne/r.git');
await run('git push', 128, NO_HTTPS);
await run('git pull');

// Repositori privat: també cal autenticació per a baixar canvis.
await run('gh auth login');
await run('gh repo create p --private');
await run('git remote add privat https://github.com/alumne/p.git && git push privat main');
await run('gh auth logout');
await run('git fetch privat', 128, NO_HTTPS);
await run('git pull privat main', 128, NO_HTTPS);
await run('gh auth login -p ssh');

// Les claus SSH continuen funcionant després de tancar la sessió.
await run('gh auth logout');
await run('git clone git@github.com:alumne/r.git ../ssh');

// Configuració manual: ssh-keygen, gh ssh-key add i ssh -T.
const manual = new Shell({ fs: new MemFS(), io: { write, error: write, clear: () => {} } });
shell.fs = manual.fs;
shell.cwd = '/home/alumne';
await run('ssh -T git@github.com', 255, NO_SSH);
await run('ssh -T git@example.com', 255, /Could not resolve hostname/);
await run('ssh-keygen -t ed25519 -C a@a', 0, /public key has been saved/);
await run('cat ~/.ssh/id_ed25519.pub', 0, /^ssh-ed25519 .* a@a$/m);
await run('ssh-keygen', 1, /already exists/);
await run('ssh -T git@github.com', 255, NO_SSH);
await run('gh ssh-key add ~/.ssh/id_ed25519.pub', 4, /gh auth login/);
await run('gh auth login');
await run('gh ssh-key add ~/.ssh/id_ed25519', 1, /key is invalid/);
await run('gh ssh-key add ~/.ssh/id_ed25519.pub', 0, /added to your account/);
await run('ssh -T git@github.com', 1, /Hi alumne!/);

// gh auth login interactiu: les respostes es donen en ordre.
async function interactive(line, answers, status = 0) {
  const asked = [];
  const answer = async (q) => { asked.push(q); assert.ok(answers.length, `sense resposta: ${q}`); return answers.shift(); };
  shell.io = { write, error: write, clear: () => {}, prompt: answer, select: answer };
  await run(line, status);
  assert.deepEqual(answers, [], line);
  return asked;
}

shell.fs = new MemFS();
shell.fs.mkdirSync('/home/alumne', true);
await interactive('gh auth login', [null], 130);
await interactive('gh auth status', [], 1);
// SSH, genera la clau, sense frase de pas, navegador i Retorn.
await interactive('gh auth login', [1, '', '', 0, '']);
await interactive('ssh -T git@github.com', [], 1);
// HTTPS sense configurar Git.
await interactive('gh auth login', [0, 'n', 0, '']);
assert.ok(!shell.fs.isFile('/home/alumne/.gitconfig'));
// ssh-keygen: sobreescriu, i les frases de pas han de coincidir.
await interactive('ssh-keygen', ['', 'y', 'a', 'b', 'c', 'c']);

// Clau RSA: es guarda en id_rsa i també dona accés.
shell.io = { write, error: write, clear: () => {} };
shell.fs = new MemFS();
shell.fs.mkdirSync('/home/alumne', true);
await run('ssh-keygen -t rsa -b 4096 -C a@a', 0, /id_rsa\.pub/);
await run('cat ~/.ssh/id_rsa.pub', 0, /^ssh-rsa .* a@a$/m);
await run('gh auth login');
await run('gh ssh-key add ~/.ssh/id_rsa.pub', 0, /added to your account/);
await run('gh ssh-key add ~/.ssh/id_rsa.pub', 0, /already exists/);
await run('ssh -T git@github.com', 1, /Hi alumne!/);
await run('ssh-keygen -t dsa', 1, /unknown key type/);

// Amb el protocol SSH, `gh repo create --clone` clona amb la URL SSH.
await run('gh auth login -p ssh');
await run('gh repo create c --public --clone');
await run('cd c && git remote get-url origin', 0, /^git@github\.com:alumne\/c\.git$/m);

// Inici de sessió amb un testimoni: buit falla i no canvia res.
await run('gh auth logout');
await interactive('gh auth login', [0, 'y', 1, ''], 1);
await interactive('gh auth status', [], 1);
await interactive('gh auth login', [0, 'y', 1, 'gho_prova']);
await interactive('gh auth status', []);
