import { spawnSync } from 'node:child_process';
import { cp, readFile, readdir, stat, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const web = join(root, 'apps', 'web');
const build = join(web, '.next-package');
const standalone = join(build, 'standalone');
const packagedWeb = join(standalone, 'apps', 'web');
const limit = 700 * 1024 * 1024;
const nextEnv = join(web, 'next-env.d.ts');
const originalNextEnv = await readFile(nextEnv, 'utf8');

const result = spawnSync(
  process.execPath,
  [join(root, 'node_modules', 'next', 'dist', 'bin', 'next'), 'build'],
  {
    cwd: web,
    env: { ...process.env, WOS_PACKAGE_BUILD: '1' },
    stdio: 'inherit',
  },
);

// Next rewrites this shared development file when a custom distDir is used.
// Restore it only if it still contains exactly the package build's rewrite.
const generatedNextEnv = await readFile(nextEnv, 'utf8');
const expectedNextEnv = originalNextEnv.replace(
  /\.\/[^"\r\n]+\/types\/routes\.d\.ts/,
  './.next-package/types/routes.d.ts',
);
if (generatedNextEnv === expectedNextEnv && generatedNextEnv !== originalNextEnv) {
  await writeFile(nextEnv, originalNextEnv);
}

if (result.error) throw result.error;
if (result.status !== 0) process.exit(result.status ?? 1);

await cp(join(web, 'public'), join(packagedWeb, 'public'), { recursive: true });
await cp(join(build, 'static'), join(packagedWeb, '.next-package', 'static'), {
  recursive: true,
});

async function sizeOf(directory) {
  let total = 0;
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const pathname = join(directory, entry.name);
    if (entry.isDirectory()) total += await sizeOf(pathname);
    else if (entry.isFile()) total += (await stat(pathname)).size;
  }
  return total;
}

const bytes = await sizeOf(standalone);
process.stdout.write(
  `\nWeb deployment package: ${(bytes / 1024 / 1024).toFixed(1)} MiB\n`,
);
process.stdout.write(`Package directory: ${standalone}\n`);
process.stdout.write(
  'Start: node apps/web/server.js (from the package directory)\n',
);
if (bytes > limit) {
  console.error('Package exceeds the 700 MiB limit.');
  process.exitCode = 1;
}
