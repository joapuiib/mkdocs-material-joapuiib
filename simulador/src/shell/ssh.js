// Ordres `ssh` i `ssh-keygen` simulades. Les claus no són reals.

import { authPaths, hasSshAccess } from '../git/auth.js';

// Es poden fer preguntes: hi ha una terminal i l'eixida no està redirigida.
export const isInteractive = (io) => !!io.prompt && !!io.select && io.tty !== false;

// Pregunta de sí o no, amb sí per defecte. Torna null si es cancel·la.
export async function confirm(io, question) {
  const answer = await io.prompt(`? ${question} (Y/n) `);
  return answer === null ? null : !/^n/i.test(answer.trim());
}

const random = (length) => Array.from({ length }, () => 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'[Math.floor(Math.random() * 62)]).join('');

// Escriu la parella de claus en `path` i `path.pub`.
export function writeKey(shell, path, type, comment) {
  const dir = path.slice(0, path.lastIndexOf('/'));
  if (dir === `${shell.env.HOME}/.ssh`) shell.fs.mkdirSync(dir, true);
  const prefix = type === 'rsa' ? 'AAAAB3NzaC1yc2EAAAADAQABAAAB' : 'AAAAC3NzaC1lZDI1NTE5AAAAI';
  shell.fs.writeFileSync(path, 'Clau privada simulada: no és una clau real.\n');
  shell.fs.writeFileSync(`${path}.pub`, `ssh-${type} ${prefix}${random(43)} ${comment}\n`);
}

export async function sshKeygen(shell, args, io) {
  const opts = {};
  for (let i = 0; i < args.length; i++) {
    if (['-t', '-C', '-f', '-N', '-b'].includes(args[i])) opts[args[i][1]] = args[++i] ?? '';
    else if (args[i] !== '-q') {
      io.error(`ssh-keygen: el simulador només admet -t, -C, -f, -N, -b i -q, no "${args[i]}"\n`);
      return 1;
    }
  }
  const type = opts.t ?? 'ed25519';
  if (!['ed25519', 'rsa'].includes(type)) {
    io.error(`unknown key type ${type}\n`);
    return 1;
  }
  const ask = isInteractive(io);
  const fallback = authPaths(shell.env.HOME, shell.env.USER).keys[type === 'rsa' ? 1 : 0];
  io.write(`Generating public/private ${type} key pair.\n`);

  let file = opts.f;
  if (file === undefined && ask) {
    file = await io.prompt(`Enter file in which to save the key (${fallback}): `);
    if (file === null) return 130;
  }
  const path = file ? shell.resolve(file.trim()) : fallback;
  if (shell.fs.exists(path)) {
    io.write(`${path} already exists.\n`);
    if (!ask) return 1;
    const answer = await io.prompt('Overwrite (y/n)? ');
    if (answer === null) return 130;
    if (!/^y/i.test(answer.trim())) return 1;
  }
  if (opts.N === undefined && ask) {
    for (;;) {
      const first = await io.prompt('Enter passphrase (empty for no passphrase): ', { secret: true });
      if (first === null) return 130;
      const second = await io.prompt('Enter same passphrase again: ', { secret: true });
      if (second === null) return 130;
      if (first === second) break;
      io.write('Passphrases do not match.  Try again.\n');
    }
  }

  const comment = opts.C ?? `${shell.env.USER}@fp`;
  const dir = path.slice(0, path.lastIndexOf('/'));
  if (shell.fs.isDir(path) || (dir !== `${shell.env.HOME}/.ssh` && !shell.fs.isDir(dir))) {
    io.error(`Saving key "${path}" failed: No such file or directory\n`);
    return 1;
  }
  writeKey(shell, path, type, comment);
  io.write(`Your identification has been saved in ${path}
Your public key has been saved in ${path}.pub
The key fingerprint is:
SHA256:${random(43)} ${comment}
`);
  return 0;
}

export function ssh(shell, args, io) {
  const target = args.find((a) => !a.startsWith('-'));
  if (!target) {
    io.error('usage: ssh [-T] destination\n');
    return 255;
  }
  const [user, host] = target.includes('@') ? target.split('@') : [shell.env.USER, target];
  if (host !== 'github.com') {
    io.error(`ssh: Could not resolve hostname ${host}: Name or service not known\n`);
    return 255;
  }
  if (user !== 'git' || !hasSshAccess(shell)) {
    io.error(`${user}@github.com: Permission denied (publickey).\n`);
    return 255;
  }
  io.error(`Hi ${shell.env.USER}! You've successfully authenticated, but GitHub does not provide shell access.\n`);
  return 1;
}
