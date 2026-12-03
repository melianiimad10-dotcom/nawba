import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';

// Archive the committed source tree, including documentation and the npm lockfile.
// Real .env files, build output and node_modules are excluded by Git itself.
const dirty = execFileSync('git', ['status', '--porcelain'], {
  encoding: 'utf8',
});
if (dirty.trim())
  throw new Error('Commit the reviewed changes before packaging an audit.');
const output = resolve(process.argv[2] ?? '../workforce-os-audit.zip');
execFileSync('git', ['archive', '--format=zip', `--output=${output}`, 'HEAD']);
process.stdout.write(`Audit archive: ${output}\n`);
