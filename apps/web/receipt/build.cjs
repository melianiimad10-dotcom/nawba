// Keep the downloaded checker completely offline, including on file://.
const { readFileSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');
const read = file => readFileSync(join(__dirname, file), 'utf8');
const assets = { styles: 'styles.css', core: 'core.js', page: 'page.js' };
const output = read('template.html').replace(/{{(styles|core|page)}}/g, (_, key) => read(assets[key]));
if (process.argv.includes('--stdout')) process.stdout.write(output);
else writeFileSync(join(__dirname, '../public/verify-receipt.html'), output);
