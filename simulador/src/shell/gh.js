// Ordre `gh` simulada: gestiona els repositoris del «GitHub» del simulador.
//
// Els repositoris són directoris --bare en /srv/github.com/<usuari>/<repo>.git, i s'hi
// accedeix amb les URL https://github.com/<usuari>/<repo>.git o git@github.com:<usuari>/<repo>.git.

import * as git from 'isomorphic-git';
import { GITHUB_ROOT } from '../git/remote.js';
import { ansi } from '../util/ansi.js';
import { ConfigFile } from '../git/config.js';
import { authPaths, loggedIn, registerKey, HELPER_KEY } from '../git/auth.js';
import { writeKey, isInteractive, confirm } from './ssh.js';

const USAGE = `Work seamlessly with GitHub from the command line.

USAGE
  gh <command> <subcommand> [flags]

COMMANDS
  auth login            Inicia sessió (--git-protocol https, per defecte, o ssh)
  auth status           Mostra la sessió activa
  auth setup-git        Fa que Git use la sessió de gh amb les URL HTTPS
  auth logout           Tanca la sessió
  ssh-key add <fitxer>  Registra una clau pública SSH en el compte
  repo create <nom>     Crea un repositori buit (cal --public o --private)
  repo list             Llista els teus repositoris
  repo view [<nom>]     Mostra els fitxers i les branques d'un repositori
  repo delete <nom>     Elimina un repositori (cal --yes)

Les URL del repositori són https://github.com/<usuari>/<nom>.git
i git@github.com:<usuari>/<nom>.git.
`;

function split(user, arg) {
  const clean = arg.replace(/^https?:\/\/github\.com\//, '').replace(/\.git$/, '').replace(/\/$/, '');
  const [owner, name] = clean.includes('/') ? clean.split('/') : [user, clean];
  return { owner, name, full: `${owner}/${name}`, gitdir: `${GITHUB_ROOT}/${owner}/${name}.git` };
}

const NOT_LOGGED_IN = 'You are not logged into any GitHub hosts. To log in, run: gh auth login\n';

function setupGit(shell) {
  new ConfigFile(shell.fs, `${shell.env.HOME}/.gitconfig`).set(HELPER_KEY, '!gh auth git-credential');
}

const gitProtocol = (shell) => (
  /git_protocol: ssh/.test(shell.fs.readFileSync(authPaths(shell.env.HOME, shell.env.USER).hosts, 'utf8')) ? 'ssh' : 'https'
);

// Registra la clau pública en el compte i ho indica.
function uploadKey(shell, pubPath, io) {
  const added = registerKey(shell, shell.fs.readFileSync(pubPath, 'utf8').trim());
  io.write(`${ansi.green('✓')} ${added ? 'Uploaded the SSH key to your GitHub account' : 'SSH key already exists on your GitHub account'}: ${pubPath}\n`);
}

// Pregunta (o decideix, si no és interactiu) quina clau SSH es puja.
// Torna { path, passphrase } (amb path null si no se'n puja cap) o null si es cancel·la.
async function chooseKey(shell, io) {
  const { keys } = authPaths(shell.env.HOME, shell.env.USER);
  const existing = keys.filter((k) => shell.fs.isFile(k) && shell.fs.isFile(`${k}.pub`));
  const none = { path: null };
  if (!isInteractive(io)) return { path: existing[0] ?? keys[0], generate: !existing.length };
  if (existing.length) {
    const i = await io.select('Upload your SSH public key to your GitHub account?', [...existing.map((k) => `${k}.pub`), 'Skip']);
    if (i === null) return null;
    return i < existing.length ? { path: existing[i] } : none;
  }
  const yes = await confirm(io, 'Generate a new SSH key to add to your GitHub account?');
  if (yes === null) return null;
  if (!yes) return none;
  const passphrase = await io.prompt('? Enter a passphrase for your new SSH key (Optional): ', { secret: true });
  return passphrase === null ? null : { path: keys[0], generate: true };
}

// Passos de l'autorització. Torna 0, o el codi d'eixida si es cancel·la o falla.
async function authorize(args, io) {
  const code = '! First copy your one-time code: F0F0-CAFE\n';
  const url = 'https://github.com/login/device';
  if (!isInteractive(io)) {
    io.write(`${code}Open this URL to continue in your web browser: ${url}\n`);
    return 0;
  }
  const method = args.includes('--web') || args.includes('-w') ? 0
    : await io.select('How would you like to authenticate GitHub CLI?', ['Login with a web browser', 'Paste an authentication token']);
  if (method === null) return 130;
  if (method === 1) {
    const token = await io.prompt('? Paste your authentication token: ', { secret: true });
    if (token === null) return 130;
    if (!token.trim()) {
      io.error('error validating token: HTTP 401: Bad credentials (https://api.github.com/)\n');
      return 1;
    }
    return 0;
  }
  io.write(code);
  return (await io.prompt(`Press Enter to open ${url} in your browser... `)) === null ? 130 : 0;
}

async function login(shell, args, io, protocol) {
  const user = shell.env.USER;
  const { hosts, registered } = authPaths(shell.env.HOME, user);
  if (protocol === undefined) {
    protocol = 'https';
    if (isInteractive(io)) {
      const i = await io.select('What is your preferred protocol for Git operations on this host?', ['HTTPS', 'SSH']);
      if (i === null) return 130;
      protocol = ['https', 'ssh'][i];
    }
  }
  if (!['https', 'ssh'].includes(protocol)) {
    io.error(`invalid argument "${protocol}" for "-p, --git-protocol" flag: valid values are {ssh|https}\n`);
    return 1;
  }

  // Primer les preguntes: si es cancel·la, no es canvia res.
  let git = true;
  let key = { path: null };
  if (protocol === 'https') {
    if (isInteractive(io)) git = await confirm(io, 'Authenticate Git with your GitHub credentials?');
    if (git === null) return 130;
  } else if (!args.includes('--skip-ssh-key')) {
    key = await chooseKey(shell, io);
    if (!key) return 130;
  }
  const status = await authorize(args, io);
  if (status) return status;

  shell.fs.mkdirSync(hosts.slice(0, hosts.lastIndexOf('/')), true);
  shell.fs.writeFileSync(hosts, `github.com:\n    user: ${user}\n    git_protocol: ${protocol}\n`);
  io.write(`${ansi.dim('(en el simulador, l\'autorització en el navegador es fa automàticament)')}
${ansi.green('✓')} Authentication complete.
- gh config set -h github.com git_protocol ${protocol}
${ansi.green('✓')} Configured git protocol
`);
  // Només queda configurat l'últim protocol: les URL de l'altre deixen de funcionar.
  if (protocol === 'https') {
    if (shell.fs.isFile(registered)) shell.fs.unlinkSync(registered);
    if (git) setupGit(shell);
  } else {
    new ConfigFile(shell.fs, `${shell.env.HOME}/.gitconfig`).unset(HELPER_KEY);
    if (key.generate) {
      writeKey(shell, key.path, 'ed25519', `${user}@fp`);
      io.write(`${ansi.green('✓')} Generated a new SSH key: ${key.path}.pub\n`);
    }
    if (key.path) uploadKey(shell, `${key.path}.pub`, io);
  }
  io.write(`${ansi.green('✓')} Logged in as ${ansi.bold(user)}\n`);
  return 0;
}

function sshKey(shell, cmd, args, io) {
  if (cmd !== 'add') {
    io.error(`unknown command "${cmd}" for "gh ssh-key"\n\nEl simulador només admet: gh ssh-key add <fitxer.pub>\n`);
    return 1;
  }
  if (!loggedIn(shell)) {
    io.error('To get started with GitHub CLI, please run:  gh auth login\n');
    return 4;
  }
  const file = args.find((a, i) => !a.startsWith('-') && !['-t', '--title', '--type'].includes(args[i - 1]));
  if (!file) {
    io.error('error: cal indicar la clau pública. Exemple: gh ssh-key add ~/.ssh/id_ed25519.pub\n');
    return 1;
  }
  const path = shell.resolve(file);
  if (!shell.fs.isFile(path)) {
    io.error(`open ${file}: no such file or directory\n`);
    return 1;
  }
  const pub = shell.fs.readFileSync(path, 'utf8').trim();
  if (!/^ssh-(ed25519|rsa) [^\n]+$/.test(pub)) {
    io.error('HTTP 422: Validation Failed (https://api.github.com/user/keys)\nkey is invalid. You must supply a key in OpenSSH public key format\n');
    return 1;
  }
  io.write(`${ansi.green('✓')} Public key ${registerKey(shell, pub) ? 'added to' : 'already exists on'} your account\n`);
  return 0;
}

function auth(shell, cmd, args, io) {
  const user = shell.env.USER;
  const { hosts } = authPaths(shell.env.HOME, user);
  // Valor d'una opció, en les formes `-p ssh` i `--git-protocol=ssh`.
  const option = (short, long) => {
    const i = args.findIndex((a) => a === short || a === long || a.startsWith(`${long}=`));
    if (i < 0) return undefined;
    return args[i].includes('=') ? args[i].slice(long.length + 1) : args[i + 1] ?? '';
  };
  const host = option('-h', '--hostname');
  if (host !== undefined && host !== 'github.com') {
    io.error(`error: el simulador només admet github.com, no "${host}"\n`);
    return 1;
  }

  switch (cmd) {
    case 'login':
      return login(shell, args, io, option('-p', '--git-protocol'));
    case 'status': {
      if (!loggedIn(shell)) {
        io.error(NOT_LOGGED_IN);
        return 1;
      }
      io.write(`github.com
  ${ansi.green('✓')} Logged in to github.com account ${ansi.bold(user)} (${hosts})
  - Active account: true
  - Git operations protocol: ${gitProtocol(shell)}
  - Token: gho_************************************
`);
      return 0;
    }
    case 'setup-git': {
      if (!loggedIn(shell)) {
        io.error(NOT_LOGGED_IN);
        return 1;
      }
      setupGit(shell);
      return 0;
    }
    case 'logout': {
      if (!loggedIn(shell)) {
        io.error('not logged in to any hosts\n');
        return 1;
      }
      shell.fs.unlinkSync(hosts);
      io.write(`${ansi.green('✓')} Logged out of github.com account ${user}\n`);
      return 0;
    }
    default:
      io.error(`unknown command "${cmd}" for "gh auth"\n`);
      return 1;
  }
}

export async function gh(shell, args, io) {
  const user = shell.env.USER;
  const fs = shell.fs;
  const [group, cmd, ...rest] = args;
  if (!group || group === 'help' || group === '--help' || (['repo', 'auth', 'ssh-key'].includes(group) && !cmd)) {
    io.write(USAGE);
    return 0;
  }
  if (group === 'auth') return auth(shell, cmd, rest, io);
  if (group === 'ssh-key') return sshKey(shell, cmd, rest, io);
  if (group !== 'repo') {
    io.error(`unknown command "${group}" for "gh"\n\nEl simulador només admet: gh auth login | status | setup-git | logout, gh ssh-key add i gh repo create | list | view | delete\n`);
    return 1;
  }
  if (!loggedIn(shell)) {
    io.error('To get started with GitHub CLI, please run:  gh auth login\n');
    return 4;
  }
  const flags = rest.filter((a) => a.startsWith('-'));
  const pos = rest.filter((a, i) => !a.startsWith('-') && !['-d', '--description'].includes(rest[i - 1]));

  switch (cmd) {
    case 'create': {
      if (!pos[0]) {
        io.error('error: cal indicar el nom del repositori. Exemple: gh repo create bloc3_exercici --public\n');
        return 1;
      }
      if (!flags.includes('--public') && !flags.includes('--private')) {
        io.error('`--public` or `--private` required when not running interactively\n');
        return 1;
      }
      const r = split(user, pos[0]);
      if (r.owner !== user) {
        io.error(`GraphQL: ${user} cannot create a repository for ${r.owner}. (createRepository)\n`);
        return 1;
      }
      if (!/^[A-Za-z0-9._-]+$/.test(r.name)) {
        io.error(`GraphQL: New repository name is invalid (createRepository)\n`);
        return 1;
      }
      if (fs.exists(r.gitdir)) {
        io.error('GraphQL: Name already exists on this account (createRepository)\n');
        return 1;
      }
      fs.mkdirSync(r.gitdir, true);
      // GitHub crea els repositoris amb main com a branca per defecte.
      await git.init({ fs, gitdir: r.gitdir, bare: true, defaultBranch: 'main' });
      const visibility = flags.includes('--private') ? 'private' : 'public';
      fs.writeFileSync(`${r.gitdir}/gitsim-visibility`, visibility);
      io.write(`${ansi.green('✓')} Created repository ${r.full} on GitHub\n  https://github.com/${r.full}\n`);
      if (flags.includes('--clone') || flags.includes('-c')) {
        const url = gitProtocol(shell) === 'ssh' ? `git@github.com:${r.full}.git` : `https://github.com/${r.full}.git`;
        return shell.execLine(`git clone ${url}`);
      }
      return 0;
    }
    case 'list': {
      const dir = `${GITHUB_ROOT}/${user}`;
      const repos = fs.isDir(dir) ? fs.readdirSync(dir).filter((n) => n.endsWith('.git')) : [];
      if (!repos.length) {
        io.write(`\nThere are no repositories in @${user}\n\n`);
        return 0;
      }
      io.write(`\nShowing ${repos.length} of ${repos.length} repositories in @${user}\n\n`);
      for (const n of repos) {
        const vis = fs.isFile(`${dir}/${n}/gitsim-visibility`) ? fs.readFileSync(`${dir}/${n}/gitsim-visibility`, 'utf8') : 'public';
        io.write(`${user}/${n.slice(0, -4)}\t${vis}\n`);
      }
      io.write('\n');
      return 0;
    }
    case 'view': {
      const r = pos[0] ? split(user, pos[0]) : null;
      if (!r) {
        io.error('error: cal indicar el nom del repositori. Exemple: gh repo view bloc3_exercici\n');
        return 1;
      }
      if (!fs.isDir(r.gitdir)) {
        io.error(`GraphQL: Could not resolve to a Repository with the name '${r.full}'. (repository)\n`);
        return 1;
      }
      const opts = { fs, gitdir: r.gitdir };
      const branches = (await git.listBranches(opts)).sort();
      let out = `${ansi.bold(r.full)}\nhttps://github.com/${r.full}\n\n`;
      if (!branches.length) {
        out += "Aquest repositori està buit: encara no s'hi ha publicat cap branca.\n";
        io.write(out);
        return 0;
      }
      const headRaw = fs.readFileSync(`${r.gitdir}/HEAD`, 'utf8').trim();
      const def = headRaw.startsWith('ref: refs/heads/') && branches.includes(headRaw.slice(16)) ? headRaw.slice(16) : branches[0];
      const oid = await git.resolveRef({ ...opts, ref: `refs/heads/${def}` });
      const log = await git.log({ ...opts, ref: oid });
      const { commit } = await git.readCommit({ ...opts, oid });
      out += `Branca per defecte: ${ansi.bold(def)} · ${branches.length} branca${branches.length === 1 ? '' : 'ques'}`;
      out += ` (${branches.join(', ')}) · ${log.length} commit${log.length === 1 ? '' : 's'}\n`;
      out += `Últim commit: ${ansi.yellow(oid.slice(0, 7))} ${commit.message.split('\n')[0]} - ${commit.author.name}\n\n`;
      const walk = async (treeOid, prefix) => {
        const { tree } = await git.readTree({ ...opts, oid: treeOid });
        for (const e of tree) {
          if (e.type === 'tree') {
            out += `  ${ansi.blue(prefix + e.path + '/')}\n`;
            await walk(e.oid, prefix + e.path + '/');
          } else out += `  ${prefix}${e.path}\n`;
        }
      };
      await walk(commit.tree, '');
      io.write(out);
      return 0;
    }
    case 'delete': {
      const r = pos[0] ? split(user, pos[0]) : null;
      if (!r) {
        io.error('error: cal indicar el nom del repositori. Exemple: gh repo delete bloc3_exercici --yes\n');
        return 1;
      }
      if (!flags.includes('--yes') && !flags.includes('-y')) {
        io.error('--yes required when not running interactively\n');
        return 1;
      }
      if (!fs.isDir(r.gitdir)) {
        io.error(`GraphQL: Could not resolve to a Repository with the name '${r.full}'. (repository)\n`);
        return 1;
      }
      fs.rmRecursive(r.gitdir);
      io.write(`${ansi.green('✓')} Deleted repository ${r.full}\n`);
      return 0;
    }
    default:
      io.error(`unknown command "${cmd}" for "gh repo"\n`);
      return 1;
  }
}
