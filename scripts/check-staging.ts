import { loadEnvConfig } from '@next/env';
import { readFileSync } from 'node:fs';
import * as util from 'node:util';
import { checkStaging } from './staging-config';

function readSettings(args: string[]) {
  if (args.length === 1 && args[0] === '--local') {
    // Never fill missing staging credentials from the development shell or .env.
    if (typeof util.parseEnv !== 'function') {
      throw new Error('The local profile requires Node.js 20.12 or later.');
    }
    return util.parseEnv(readFileSync('.env.staging.local', 'utf8'));
  }
  if (args.length) throw new Error('Unknown option');
  let loadFailed = false;
  loadEnvConfig(process.cwd(), false, { info() {}, error() { loadFailed = true; } });
  if (loadFailed) throw new Error();
  return process.env;
}

try {
  const { errors, warnings } = checkStaging(readSettings(process.argv.slice(2)));
  for (const warning of warnings) console.warn('WARN', warning);
  for (const error of errors) console.error('FAIL', error);
  if (errors.length) process.exitCode = 1;
  else console.log('PASS Staging configuration format. Confirm project ownership and run the HTTP checks separately.');
} catch {
  console.error('FAIL Could not load staging settings. Use no arguments or --local with .env.staging.local and Node.js 20.12+.');
  process.exitCode = 1;
}
