/**
 * Lists the licences of every production dependency as Markdown.
 *
 * The set of packages comes from package-lock.json; each licence is read from
 * the installed package.json. Packages built for another platform are not
 * installed here, so their licence comes from the lockfile and is marked.
 *
 * Usage: node scripts/list-licenses.mjs [--check]
 *   --check  exit with status 1 when a licence is missing or needs a review
 */

import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(import.meta.url), '../..');

const PERMISSIVE = new Set([
  '0BSD', 'Apache-2.0', 'BlueOak-1.0.0', 'BSD-2-Clause', 'BSD-3-Clause',
  'CC0-1.0', 'ISC', 'MIT', 'MIT-0', 'Python-2.0', 'Unlicense', 'Zlib',
]);
const COPYLEFT = /\b(A?GPL|LGPL|MPL|EPL|CDDL|EUPL|OSL)\b/;

/** Reads a JSON file, or returns null when the package is not installed. */
async function readJson(path) {
  try {
    return JSON.parse(await readFile(path, 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}

/** Normalizes the current SPDX string and the two older npm notations. */
function licenseOf(manifest) {
  const value = manifest?.license ?? manifest?.licenses;
  if (typeof value === 'string') return value;
  const list = Array.isArray(value) ? value : [value];
  return list.map((item) => item?.type ?? item).filter(Boolean).join(' OR ');
}

/** Sorts a licence expression into permissive, copyleft, other, or unknown. */
function classify(license) {
  if (!license || /^(UNLICENSED|SEE LICENSE)/i.test(license)) return 'unknown';
  if (COPYLEFT.test(license)) return 'copyleft';
  const parts = license.replace(/[()]/g, '').split(/\s+(?:OR|AND)\s+/);
  return parts.every((part) => PERMISSIVE.has(part)) ? 'permissive' : 'other';
}

async function collectPackages() {
  const lock = await readJson(join(root, 'package-lock.json'));
  const found = new Map();
  for (const [path, entry] of Object.entries(lock.packages)) {
    const external = path.includes('node_modules/') && !entry.link;
    if (!external || entry.dev || entry.devOptional) continue;
    const name = path.slice(path.lastIndexOf('node_modules/') + 13);
    const manifest = await readJson(join(root, path, 'package.json'));
    const license = licenseOf(manifest ?? entry);
    found.set(`${name}@${entry.version}`, {
      name,
      version: entry.version,
      license: license || 'non déclarée',
      kind: classify(license),
      installed: manifest !== null,
    });
  }
  return [...found.values()].sort((a, b) => a.name.localeCompare(b.name));
}

function summaryTable(packages) {
  const groups = Map.groupBy(packages, (item) => item.license);
  const rows = [...groups]
    .sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]))
    .map(([license, items]) => `| ${license} | ${items.length} | ${items[0].kind} |`);
  return ['| Licence | Paquets | Type |', '| --- | ---: | --- |', ...rows].join('\n');
}

function detailTable(packages) {
  const rows = packages.map(
    ({ name, version, license, installed }) =>
      `| ${name} | ${version} | ${license}${installed ? '' : ' (1)'} |`,
  );
  return ['| Paquet | Version | Licence |', '| --- | --- | --- |', ...rows].join('\n');
}

const packages = await collectPackages();
const review = packages.filter(({ kind }) => kind !== 'permissive');
process.stdout.write(
  [
    `${packages.length} paquets de production.`,
    summaryTable(packages),
    `### À examiner (${review.length})`,
    detailTable(review),
    '### Liste complète',
    detailTable(packages),
    '(1) Paquet pour une autre plateforme, non installé ici : licence lue dans package-lock.json.',
  ].join('\n\n') + '\n',
);
if (process.argv.includes('--check') && review.length > 0) process.exitCode = 1;
