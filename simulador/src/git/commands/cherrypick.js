// git cherry-pick i git revert: copien (o desfan) els canvis d'uns commits en la branca actual.
//
// L'estat d'una operació aturada per un conflicte es guarda com en Git: CHERRY_PICK_HEAD o
// REVERT_HEAD (el commit que s'està aplicant), MERGE_MSG (el missatge) i sequencer/ (la resta).

import { GitError, subjectOf } from '../repo.js';
import { parseOpts } from '../args.js';
import { mergeTrees, applyMerge } from '../merge.js';
import { createCommit, askMessage, commitSummary } from './basic.js';
import { ansi } from '../../util/ansi.js';

const SEQ = 'sequencer';

const KINDS = {
  'cherry-pick': { name: 'cherry-pick', head: 'CHERRY_PICK_HEAD', doing: 'cherry-picking', apply: 'apply' },
  revert: { name: 'revert', head: 'REVERT_HEAD', doing: 'reverting', apply: 'revert' },
};

function loadTodo(repo) {
  return repo.hasGitFile(`${SEQ}/todo`) ? JSON.parse(repo.readGitFile(`${SEQ}/todo`)) : [];
}

function loadOpts(repo) {
  return repo.hasGitFile(`${SEQ}/opts`) ? JSON.parse(repo.readGitFile(`${SEQ}/opts`)) : {};
}

function saveTodo(repo, todo, origHead, seqOpts) {
  repo.writeGitFile(`${SEQ}/todo`, JSON.stringify(todo));
  if (origHead) repo.writeGitFile(`${SEQ}/head`, origHead + '\n');
  if (seqOpts) repo.writeGitFile(`${SEQ}/opts`, JSON.stringify(seqOpts));
}

function clearState(repo) {
  for (const k of Object.values(KINDS)) repo.removeGitFile(k.head);
  repo.removeGitFile('MERGE_MSG');
  repo.removeGitFile(SEQ);
}

// Operació en curs: 'cherry-pick', 'revert' o null.
function current(repo) {
  for (const k of Object.values(KINDS)) if (repo.hasGitFile(k.head)) return k.name;
  if (repo.hasGitFile(SEQ)) return loadOpts(repo).kind || 'cherry-pick';
  return null;
}

// Llista de commits a aplicar. Admet rangs A..B: cherry-pick els aplica del més antic al més
// recent; revert els desfà del més recent al més antic, com Git.
async function expand(repo, revs, newestFirst) {
  const out = [];
  for (const rev of revs) {
    const range = rev.match(/^(.*?)\.\.(.*)$/);
    if (!range) {
      out.push(await repo.resolveOrFail(rev));
      continue;
    }
    const from = await repo.resolveOrFail(range[1] || 'HEAD');
    const to = await repo.resolveOrFail(range[2] || 'HEAD');
    const exclude = await repo.collect([from]);
    const all = await repo.collect([to]);
    const order = [];
    const seen = new Set();
    const visit = (o) => {
      if (seen.has(o) || !all.has(o) || exclude.has(o)) return;
      seen.add(o);
      for (const p of all.get(o).parent) visit(p);
      order.push(o);
    };
    visit(to);
    out.push(...(newestFirst ? order.reverse() : order));
  }
  return out;
}

const conflictHint = (kind) => `hint: After resolving the conflicts, mark them with
hint: "git add/rm <pathspec>", then run
hint: "git ${kind.name} --continue".
hint: You can instead skip this commit with "git ${kind.name} --skip".
hint: To abort and get back to the state before "git ${kind.name}",
hint: run "git ${kind.name} --abort".
hint: Disable this message with "git config set advice.mergeConflict false"`;

function revertMessage(oid, c, parentOid) {
  const reason = c.parent.length > 1
    ? `This reverts commit ${oid}, reversing\nchanges made to ${parentOid}.`
    : `This reverts commit ${oid}.`;
  return `Revert "${subjectOf(c.message)}"\n\n${reason}\n`;
}

// Aplica els commits pendents. Torna 0 si acaba, 1 si s'atura.
async function run(ctx, kind, todo, { noCommit = false, mainline = 0, edit = false } = {}) {
  const { repo } = ctx;
  const stop = (oid, message) => {
    repo.writeGitFile(kind.head, oid + '\n');
    repo.writeGitFile('MERGE_MSG', message);
    saveTodo(repo, todo);
  };
  // Un commit que no es pot aplicar: si encara no s'ha aplicat cap, no queda cap operació en curs.
  const fail = async (msg) => {
    const orig = (repo.readGitFile(`${SEQ}/head`) || '').trim();
    if (orig && orig === (await repo.headOid())) clearState(repo);
    else saveTodo(repo, todo);
    throw new GitError(msg);
  };
  while (todo.length) {
    const oid = todo.shift();
    const c = await repo.readCommit(oid);
    const short = `${oid.slice(0, 7)}... ${subjectOf(c.message)}`;
    if (c.parent.length > 1 && !mainline) await fail(`error: commit ${oid} is a merge but no -m option was given.\nfatal: ${kind.name} failed`);
    if (c.parent.length < 2 && mainline) await fail(`error: mainline was specified but commit ${oid} is not a merge.\nfatal: ${kind.name} failed`);
    const parentOid = c.parent[(mainline || 1) - 1] || null;
    if (mainline && !parentOid) await fail(`error: commit ${oid} does not have parent ${mainline}\nfatal: ${kind.name} failed`);
    const headOid = await repo.headOid();
    const headMap = await repo.commitTreeMap(headOid);
    const commitMap = await repo.treeMap(c.tree);
    const parentMap = await repo.commitTreeMap(parentOid);
    const subject = subjectOf(c.message);
    // Cherry-pick aplica el canvi pare → commit; revert aplica el canvi contrari.
    const [baseMap, theirsMap, label] = kind.name === 'revert'
      ? [commitMap, parentMap, `parent of ${oid.slice(0, 7)} (${subject})`]
      : [parentMap, commitMap, `${oid.slice(0, 7)} (${subject})`];
    const message = kind.name === 'revert' ? revertMessage(oid, c, parentOid) : c.message;
    const m = await mergeTrees(repo, baseMap, headMap, theirsMap, 'HEAD', label);
    await applyMerge(repo, headMap, m, kind.name);
    if (m.messages.length) ctx.out(m.messages.join('\n') + '\n');

    if (m.conflicts.length || noCommit) {
      if (!noCommit) {
        stop(oid, message);
        ctx.err(`error: could not ${kind.apply} ${short}\n` + ansi.yellow(conflictHint(kind)) + '\n');
        return 1;
      }
      if (todo.length) continue;
      return m.conflicts.length ? 1 : 0;
    }

    const resultTree = await repo.writeTreeFromMap(m.result);
    const headTree = headOid ? (await repo.readCommit(headOid)).tree : null;
    if (resultTree === headTree) {
      stop(oid, message);
      ctx.out(`On branch ${repo.head().branch || 'HEAD'}\nYou are currently ${kind.doing} commit ${oid.slice(0, 7)}.\n\nnothing to commit, working tree clean\n`);
      ctx.err(`The previous ${kind.name} is now empty, possibly due to conflict resolution.
If you wish to commit it anyway, use:

    git commit --allow-empty

Otherwise, please use 'git ${kind.name} --skip'
`);
      return 1;
    }
    // Revert obri l'editor amb el missatge proposat, com Git (excepte amb --no-edit).
    let finalMessage = message;
    if (edit) {
      finalMessage = await askMessage(ctx, message.trim());
      if (!finalMessage) {
        stop(oid, message);
        ctx.err('Aborting commit due to empty commit message.\n');
        return 1;
      }
    }
    const author = kind.name === 'revert' ? undefined : c.author;
    const newOid = await createCommit(repo, { message: finalMessage, parents: headOid ? [headOid] : [], author });
    await repo.updateHead(newOid);
    await commitSummary(ctx, newOid, { amend: kind.name !== 'revert' });
  }
  clearState(repo);
  return 0;
}

async function sequence(ctx, args, kind) {
  const isRevert = kind.name === 'revert';
  const { opts, rest } = parseOpts(args, {
    bool: ['continue', 'abort', 'skip', 'quit', 'n', 'no-commit', 'e', 'edit', 'no-edit', 'x', 'allow-empty', 'ff'],
    value: ['m', 'mainline'],
    alias: { 'no-commit': 'n', edit: 'e', mainline: 'm' },
  });
  const { repo } = ctx;
  const running = current(repo);
  const stopped = repo.hasGitFile(kind.head);
  const inProgress = running === kind.name;
  const noState = `error: no cherry-pick or revert in progress\nfatal: ${kind.name} failed`;

  if (opts.abort || opts.quit) {
    if (!inProgress) throw new GitError(noState);
    if (opts.abort) {
      const orig = (repo.readGitFile(`${SEQ}/head`) || '').trim() || (await repo.headOid());
      const origMap = await repo.commitTreeMap(orig);
      await repo.checkoutTree(await repo.indexMap(), origMap, { force: true });
      for (const c of repo.conflicts()) if (!origMap.has(c.path)) repo.removeWorkFile(c.path);
      await repo.updateHead(orig);
    }
    repo.setConflicts([]);
    clearState(repo);
    return 0;
  }

  if (opts.continue || opts.skip) {
    if (!inProgress) throw new GitError(noState);
    const todo = loadTodo(repo);
    const seqOpts = loadOpts(repo);
    const runOpts = { mainline: seqOpts.mainline || 0, edit: !!seqOpts.edit };
    if (opts.skip) {
      const headOid = await repo.headOid();
      const headMap = await repo.commitTreeMap(headOid);
      await repo.checkoutTree(await repo.indexMap(), headMap, { force: true });
      for (const c of repo.conflicts()) if (!headMap.has(c.path)) repo.removeWorkFile(c.path);
      repo.setConflicts([]);
      repo.removeGitFile(kind.head);
      repo.removeGitFile('MERGE_MSG');
      return run(ctx, kind, todo, runOpts);
    }
    if (stopped) {
      if (repo.conflicts().length) {
        throw new GitError(`error: Committing is not possible because you have unmerged files.
hint: Fix them up in the work tree, and then use 'git add/rm <file>'
hint: as appropriate to mark resolution and make a commit.
fatal: Exiting because of an unresolved conflict.
error: could not commit staged changes.`, 1);
      }
      const st = await repo.status();
      if (st.unstaged.some((u) => st.index.has(u.path))) {
        throw new GitError(`error: your local changes would be overwritten by ${kind.name}.\nhint: commit your changes or stash them to proceed.\nfatal: ${kind.name} failed`, 1);
      }
      const original = await repo.readCommit(repo.readGitFile(kind.head).trim());
      const message = await askMessage(ctx, (repo.readGitFile('MERGE_MSG') || original.message).trim());
      if (!message) {
        ctx.err('Aborting commit due to empty commit message.\nerror: could not commit staged changes.\n');
        return 1;
      }
      const headOid = await repo.headOid();
      const oid = await createCommit(repo, { message, parents: [headOid], author: isRevert ? undefined : original.author });
      await repo.updateHead(oid);
      repo.removeGitFile(kind.head);
      repo.removeGitFile('MERGE_MSG');
      await commitSummary(ctx, oid, { amend: !isRevert });
    }
    return run(ctx, kind, todo, runOpts);
  }

  if (running) {
    throw new GitError(`error: ${running === kind.name ? `${kind.name} is already in progress` : 'a cherry-pick or revert is already in progress'}
hint: try "git ${running} (--continue | --skip | --abort | --quit)"
fatal: ${kind.name} failed`);
  }
  if (!rest.length) {
    throw new GitError(isRevert
      ? 'usage: git revert [--[no-]edit] [-n] [-m <parent-number>] [-s] [-S[<keyid>]] <commit>...\n   or: git revert (--continue | --skip | --abort | --quit)'
      : 'usage: git cherry-pick [--edit] [-n] [-m <parent-number>] [-s] [-x] [--ff]\n                       [-S[<keyid>]] <commit>...\n   or: git cherry-pick (--continue | --skip | --abort | --quit)', 129);
  }
  if (repo.hasGitFile('MERGE_HEAD') || repo.hasGitFile('rebase-merge')) {
    throw new GitError(`error: ${kind.name} is not possible because you have unmerged files.\nfatal: ${kind.name} failed`);
  }
  const headOid = await repo.headOid();
  if (!headOid) throw new GitError("error: your current branch appears to be broken");
  const st = await repo.status();
  if (st.staged.length) {
    throw new GitError(`error: your local changes would be overwritten by ${kind.name}.\nhint: commit your changes or stash them to proceed.\nfatal: ${kind.name} failed`, 1);
  }
  const mainline = opts.m ? Number(opts.m[opts.m.length - 1]) : 0;
  if (opts.m && !(mainline >= 1)) throw new GitError("error: option `mainline' expects a number greater than zero", 129);
  repo.identity();
  const todo = await expand(repo, rest, isRevert);
  if (!todo.length) throw new GitError(`error: empty commit set passed\nfatal: ${kind.name} failed`);
  // Revert obri l'editor per defecte; cherry-pick només amb --edit.
  const edit = isRevert ? !opts['no-edit'] && !opts.n : !!opts.e;
  saveTodo(repo, [], headOid, { kind: kind.name, mainline, edit });
  return run(ctx, kind, todo, { noCommit: opts.n, mainline, edit });
}

export function cherryPick(ctx, args) {
  return sequence(ctx, args, KINDS['cherry-pick']);
}

export function revert(ctx, args) {
  return sequence(ctx, args, KINDS.revert);
}
