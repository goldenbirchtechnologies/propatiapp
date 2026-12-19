import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, sep } from 'node:path';
import sitemap from '../src/app/sitemap';
import { checkBuild, smokePortals, type BuildInputs } from './portal-deployment';

function productionInputs(): BuildInputs {
  const dist = process.env.NEXT_DIST_DIR || '.next';
  const read = (filename: string) => JSON.parse(readFileSync(filename, 'utf8'));
  const vercel = read('vercel.json');
  const { rewrites } = read(join(dist, 'routes-manifest.json'));
  const nextRules = Array.isArray(rewrites) ? rewrites : Object.values(rewrites).flat();
  const sourceEntries = readdirSync('src/app', { recursive: true, encoding: 'utf8' })
    .map(file => '/' + file.split(sep).join('/'))
    .filter(file => /^\/(dashboard|api)\/(.*\/)?(page|route)\.[jt]sx?$/.test(file))
    .map(file => file.replace(/\.[jt]sx?$/, ''));
  return {
    routes: read(join(dist, 'app-path-routes-manifest.json')),
    pages: read(join(dist, 'app-build-manifest.json')).pages,
    sourceEntries, sitemap: sitemap().map(entry => entry.url),
    crons: vercel.crons ?? [], rewrites: [...nextRules, ...vercel.rewrites ?? []],
    assetBytes: file => statSync(join(dist, file)).size,
  };
}

async function main(args: string[]) {
  if (args.length === 2 && args[0] === '--smoke') {
    const results = await smokePortals(args[1]);
    for (const result of results) {
      console.log(result.passed ? 'PASS' : 'FAIL', result.path, result.status || 'unreachable');
    }
    if (results.some(result => !result.passed)) process.exitCode = 1;
    return;
  }
  if (args.length) throw new Error('Use npm run portals:check or npm run portals:smoke -- <origin>');
  const result = checkBuild(productionInputs());
  console.table(result.inventory);
  console.log('Unique routes:', result.routes, 'Dashboard and API entries checked:', result.entries);
  console.log('Page JavaScript in the build manifest (uncompressed, including framework code)');
  console.table(result.javascript);
  for (const message of result.errors) console.error('FAIL', message);
  if (result.errors.length) process.exitCode = 1;
  else console.log('PASS Single deployment route and scheduler checks');
}

main(process.argv.slice(2)).catch((error: unknown) => {
  if (process.argv.includes('--smoke')) {
    console.error('Supply an HTTPS origin or HTTP loopback origin without credentials, path or query.');
  } else {
    console.error('Could not verify the production artifacts. Run npm run build first.');
    if (error instanceof Error) console.error(error.message);
  }
  process.exitCode = 1;
});
