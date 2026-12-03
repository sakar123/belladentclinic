import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const git = (args, input) => execFileSync('git', args, {
  encoding: 'utf8', input, maxBuffer: 32 * 1024 * 1024, stdio: ['pipe', 'pipe', 'pipe'],
});
const nulPaths = (output) => output.split('\0').filter(Boolean);
const oid = /^[0-9a-f]{40}(?:[0-9a-f]{24})?$/;
const zero = /^0+$/;
const twoSdkTrustBundles = new Set([
  '.dotnet/sdk/9.0.312/trustedroots/codesignctl.pem',
  '.dotnet/sdk/9.0.312/trustedroots/timestampctl.pem',
]);

function forbidden(file) {
  const name = file.toLowerCase();
  const base = path.posix.basename(name);
  return /\.(?:md|mdx|markdown)$/.test(base)
    || /(?:^|\/)(?:docs|local-only|\.local|\.agents|\.codex|\.claude|\.ssh|\.aws|\.azure|\.kube|\.gnupg|\.terraform|\.auth|temps|uploads)\//.test(name)
    || /^e2e\/(?:artifacts|test-results|playwright-report)\//.test(name)
    || /(?:^|\/)testresults\//.test(name) || base.endsWith('.trx')
    || /^scripts\/(?:push\.sh|[^/]*ssh[^/]*)$/.test(name)
    || /(?:^|\.)env(?:\.|$)|^\.env/.test(base)
    || (base !== 'appsettings.template.json' && /^appsettings.*\.json$/.test(base))
    || /^(?:\.npmrc|\.netrc|\.pypirc)$|^(?:id_(?:rsa|dsa|ecdsa|ed25519)|authorized_keys|known_hosts)/.test(base)
    || /^(?:credentials|secrets|service-account).*\.json$/.test(base)
    || /\.(?:key|ppk|p12|pfx|keystore|jks|kdbx|dump|sql\.gz|tfstate.*|tfvars.*)$/.test(base)
    || (base.endsWith('.pem') && !twoSdkTrustBundles.has(file));
}

function checkPaths(files) {
  const blocked = new Set(files.filter(forbidden));
  if (blocked.size) {
    throw new Error(`${blocked.size} local-only or credential path(s) blocked. Review the staged files or the commits being pushed.`);
  }
}

function requireCommit(value) {
  if (!oid.test(value) || zero.test(value)) throw new Error('Expected a Git commit ID.');
  return git(['rev-parse', '--verify', `${value}^{commit}`]).trim();
}

function scan(args, input) {
  const commonDir = git(['rev-parse', '--path-format=absolute', '--git-common-dir']).trim();
  const tool = path.join(commonDir, 'clinic-tools', 'gitleaks');
  if (!existsSync(tool)) throw new Error('Run bash scripts/install-publication-guard.sh to install the scanner.');
  const config = fileURLToPath(new URL('publication-rules.toml', import.meta.url));
  const result = spawnSync(tool, [
    ...args, '--config', config, '--gitleaks-ignore-path', path.dirname(tool),
    '--redact=100', '--ignore-gitleaks-allow', '--no-color', '--no-banner',
    '--max-archive-depth', '2',
  ], { input, stdio: ['pipe', 'ignore', 'ignore'] });
  if (result.status === 1) throw new Error('A secret or workstation SSH setup matched the publication scanner. Output is suppressed.');
  if (result.status !== 0) throw new Error('The publication scanner did not complete.');
}

function checkCommits(tip, published) {
  const revs = [tip, ...published.map((commit) => `^${commit}`)];
  checkPaths(nulPaths(git(['ls-tree', '-r', '--name-only', '-z', tip])));
  const commits = git(['rev-list', ...revs]);
  if (!commits) return;

  checkPaths(nulPaths(git([
    'diff-tree', '--stdin', '--root', '-r', '-m', '--no-commit-id', '--no-renames',
    '--name-only', '--diff-filter=ACMRT', '-z',
  ], commits)));
  scan(['git', `--log-opts=--full-history --diff-merges=first-parent ${revs.join(' ')}`, '.']);
  scan(['stdin'], git(['log', '--format=%B', '--no-patch', ...revs]));
}

function checkPush(remote) {
  const updates = readFileSync(0, 'utf8').trim().split('\n').filter(Boolean).map((line) => line.split(' '));
  const tips = updates.filter(([, local]) => local && !zero.test(local));
  if (!tips.length) return;
  if (!remote) throw new Error('The push has no remote to verify.');

  // Use refs advertised by the actual push target. Unknown remote history is scanned conservatively.
  const remoteRefs = git(['ls-remote', '--refs', '--', remote]).trim().split('\n');
  const published = new Set();
  for (const entry of remoteRefs) {
    const sha = entry.split('\t')[0];
    if (!oid.test(sha)) continue;
    try { published.add(requireCommit(sha)); } catch { /* Unavailable locally or not a commit. */ }
  }
  for (const [localRef, local, remoteRef] of tips) {
    // Annotated tags can carry an unscanned message. Public releases use branch commits.
    if (localRef.startsWith('refs/tags/') || remoteRef.startsWith('refs/tags/')) {
      if (git(['cat-file', '-t', local]).trim() !== 'commit') {
        throw new Error('Only lightweight tags pointing at checked commits can be pushed.');
      }
    }
    checkCommits(requireCommit(local), [...published]);
  }
}

try {
  const [mode, first, second] = process.argv.slice(2);
  if (mode === 'staged') {
    checkPaths(nulPaths(git(['diff', '--cached', '--name-only', '--diff-filter=ACMRT', '--no-renames', '-z'])));
    scan(['git', '--staged', '.']);
  } else if (mode === 'push') {
    checkPush(first);
  } else if (mode === 'commits') {
    checkCommits(requireCommit(second), [requireCommit(first)]);
  } else {
    throw new Error('Expected staged, push, or commits <base> <tip>.');
  }
} catch (error) {
  // Child errors may contain URLs, arguments, or scanner output. Print only our own messages.
  console.error(`Publication blocked. ${error.code || error.stderr ? 'A Git command failed.' : error.message}`);
  process.exitCode = 1;
}
