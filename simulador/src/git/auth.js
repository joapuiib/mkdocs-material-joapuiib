// Autenticació simulada amb «GitHub».
//
// - HTTPS: cal una sessió de gh (~/.config/gh/hosts.yml) i que Git la use com a credential helper.
// - SSH: cal una clau en ~/.ssh i que la part pública estiga registrada en el compte.

import { ConfigFile } from './config.js';

export const HELPER_KEY = 'credential.https://github.com.helper';

export function authPaths(home, user) {
  return {
    hosts: `${home}/.config/gh/hosts.yml`,
    // Claus que prova `ssh` per defecte. La part pública és el mateix nom amb .pub.
    keys: [`${home}/.ssh/id_ed25519`, `${home}/.ssh/id_rsa`],
    // Claus públiques registrades en el compte de GitHub.
    registered: `/srv/github.com/${user}.keys`,
  };
}

const paths = (shell) => authPaths(shell.env.HOME, shell.env.USER);

export const loggedIn = (shell) => shell.fs.isFile(paths(shell).hosts);

const registeredKeys = (shell) => {
  const { registered } = paths(shell);
  return shell.fs.isFile(registered) ? shell.fs.readFileSync(registered, 'utf8') : '';
};

// Registra una clau pública en el compte. Torna false si ja hi era.
export function registerKey(shell, pub) {
  const keys = registeredKeys(shell);
  if (keys.split('\n').includes(pub)) return false;
  const { registered } = paths(shell);
  shell.fs.mkdirSync(registered.slice(0, registered.lastIndexOf('/')), true);
  shell.fs.writeFileSync(registered, `${keys}${pub}\n`);
  return true;
}

export function hasSshAccess(shell) {
  const { fs } = shell;
  const registered = registeredKeys(shell).split('\n');
  return paths(shell).keys.some((key) => fs.isFile(key) && fs.isFile(`${key}.pub`)
    && registered.includes(fs.readFileSync(`${key}.pub`, 'utf8').trim()));
}

function hasHttpsAccess(shell) {
  const config = new ConfigFile(shell.fs, `${shell.env.HOME}/.gitconfig`);
  return loggedIn(shell) && config.get(HELPER_KEY) === '!gh auth git-credential';
}

// Missatge d'error de Git si no es pot accedir al remot, o null.
// `required`: l'operació demana autenticació encara que el repositori siga públic.
export function authError(shell, info, required) {
  if (info.ssh) {
    return hasSshAccess(shell) ? null : `git@github.com: Permission denied (publickey).
fatal: Could not read from remote repository.

Please make sure you have the correct access rights
and the repository exists.
hint: Configura l'accés amb: gh auth login --git-protocol ssh`;
  }
  const visibility = `${info.gitdir}/gitsim-visibility`;
  const isPrivate = shell.fs.isFile(visibility) && shell.fs.readFileSync(visibility, 'utf8') === 'private';
  if ((!required && !isPrivate) || hasHttpsAccess(shell)) return null;
  return `fatal: could not read Username for 'https://github.com': No such device or address
hint: Configura l'accés amb: gh auth login`;
}
