import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const { localId, liveId } = JSON.parse(readFileSync(new URL('../database.json', import.meta.url), 'utf8'));

/** Runs a `cf d1` command on the local or (with remote = true) the deployed database. */
export function d1(command, args, remote) {
  if (remote && !liveId) {
    console.error('Put your D1 database ID in database.json as liveId first (see the README).');
    process.exit(1);
  }
  const cli = fileURLToPath(new URL('../node_modules/cf/bin/cf', import.meta.url));
  const flags = remote ? [] : ['--local'];
  const result = spawnSync(process.execPath, [cli, 'd1', ...command, remote ? liveId : localId, ...args, ...flags], {
    cwd: root,
    encoding: 'utf8',
    stdio: ['inherit', 'pipe', 'inherit'],
  });
  if (result.status !== 0) {
    console.error(result.stdout || result.error || '');
    process.exit(result.status || 1);
  }
  return result.stdout;
}
