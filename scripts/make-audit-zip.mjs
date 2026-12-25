import { spawnSync } from 'node:child_process';
import {
  cp,
  mkdtemp,
  rm,
  stat,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Builds the archive submitted to the external code audit.
 *
 * The audited engine expects the project root files (README, LICENSE,
 * dependency lockfile, environment templates) to be part of the archive.
 * Earlier submissions only contained the code folders and were penalized
 * for "missing" README and lockfiles.
 *
 * Usage: node scripts/make-audit-zip.mjs [output.zip]
 */
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const output = resolve(
  root,
  process.argv[2] ?? 'nawba-audit.zip',
);

const include = [
  'apps',
  'packages',
  'prisma',
  'scripts',
  'docs',
  '.github',
  'docker',
  'compose.yaml',
  'nawba.ps1',
  'nawba.sh',
  '.dockerignore',
  'CONTRIBUTING.md',
  'CODE_OF_CONDUCT.md',
  'SECURITY.md',
  '.vscode',
  '.claude',
  'README.md',
  'LICENSE',
  'package.json',
  'package-lock.json',
  'tsconfig.json',
  'tsconfig.base.json',
  '.gitignore',
  '.vercelignore',
  '.env.example',
  '.env.production.example',
  'render.yaml',
  'render-production.yaml',
  'CLAUDE.md',
  'TASKS.md',
  'PROGRESS.md',
  'CHANGELOG.md',
];

const excludedDirectories = new Set([
  'node_modules',
  '.git',
  '.next',
  '.next-package',
  'dist',
  'build',
  'coverage',
]);

function shouldCopy(source) {
  const name = basename(source);
  if (excludedDirectories.has(name)) return false;
  if (name.endsWith('.log')) return false;
  if (name === 'settings.local.json') return false;
  if (name === '.env') return false;
  if (name.startsWith('.env.') && !name.endsWith('.example')) return false;
  return true;
}

const stage = await mkdtemp(join(tmpdir(), 'wos-audit-'));

try {
  const copied = [];
  for (const entry of include) {
    const from = join(root, entry);
    try {
      await stat(from);
    } catch {
      continue;
    }
    await cp(from, join(stage, entry), {
      recursive: true,
      filter: shouldCopy,
    });
    copied.push(entry);
  }

  for (const required of ['README.md', 'LICENSE', 'package-lock.json']) {
    try {
      await stat(join(stage, required));
    } catch {
      console.warn(`Warning: ${required} is missing from the archive.`);
    }
  }

  if (process.platform === 'win32') {
    const command = [
      `Compress-Archive -Path '${stage}\\*'`,
      `-DestinationPath '${output}' -Force`,
    ].join(' ');
    const result = spawnSync(
      'powershell',
      ['-NoProfile', '-NonInteractive', '-Command', command],
      { stdio: 'inherit' },
    );
    if (result.error) throw result.error;
    if (result.status !== 0) process.exit(result.status ?? 1);
  } else {
    const result = spawnSync('zip', ['-r', '-q', output, '.'], {
      cwd: stage,
      stdio: 'inherit',
    });
    if (result.error) throw result.error;
    if (result.status !== 0) process.exit(result.status ?? 1);
  }

  process.stdout.write(`Audit archive: ${output}\n`);
  process.stdout.write(`Included entries: ${copied.join(', ')}\n`);
} finally {
  await rm(stage, { recursive: true, force: true });
}
