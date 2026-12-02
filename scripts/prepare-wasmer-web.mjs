// Build a small Next.js runtime for Wasmer's package memory limit.
// This runs only in the Wasmer build checkout, never in the source workspace.
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, readFileSync, mkdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = process.cwd();
if (root !== '/opt/build' || !process.env.CI || existsSync(join(root, '.git'))) {
  throw new Error('Only run inside the disposable Wasmer builder');
}
function run(args, env = process.env) {
  const result = spawnSync('npm', args, { cwd: root, env, stdio: 'inherit' });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}
run(['run', 'build', '-w', '@workforce/shared']);
run(['run', 'build', '-w', '@workforce/web'], { ...process.env, WOS_WASMER_BUILD: '1' });

const web = join(root, 'apps', 'web');
const build = join(web, '.next');
const standalone = join(build, 'standalone');
const runtime = join(root, 'web-runtime');
const packagedWeb = join(standalone, 'apps', 'web');
if (!existsSync(join(packagedWeb, 'server.js'))) {
  throw new Error('Next.js standalone server was not generated');
}
cpSync(join(web, 'public'), join(packagedWeb, 'public'), { recursive: true });
mkdirSync(join(packagedWeb, '.next'), { recursive: true });
cpSync(join(build, 'static'), join(packagedWeb, '.next', 'static'), { recursive: true });
// Next 15.5 imports V8 eagerly for dev-worker heap diagnostics.
const entry = join(standalone, 'node_modules/next/dist/server/lib/start-server.js');
const source = readFileSync(entry, 'utf8');
const eager = '_interop_require_default(require("v8"))';
if (!source.includes(eager)) throw new Error('Review V8 diagnostics for this Next version');
writeFileSync(entry, source.replace(eager, '{ get default() { return require("v8"); } }'));
renameSync(standalone, runtime);
for (const entry of ['apps', 'packages', 'prisma', 'docs', 'scripts', 'node_modules', 'package-lock.json']) {
  rmSync(join(root, entry), { recursive: true, force: true });
}
writeFileSync(join(root, 'package.json'), JSON.stringify({ name: 'workforce-wasmer-web', version: '0.1.0', private: true }) + '\n');
mkdirSync(join(root, 'node_modules'));
console.log('Standalone web runtime ready:', join(runtime, 'apps', 'web', 'server.js'));
