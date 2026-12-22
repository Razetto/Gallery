// Creates a user, or resets the password (and role) of an existing one.
// Usage: npm run user -- <username> [--role user] [--remote]
import { randomBytes, randomInt, webcrypto } from 'node:crypto';
import { parseArgs } from 'node:util';
import { d1 } from './cf.mjs';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { role: { type: 'string', default: 'admin' }, remote: { type: 'boolean', default: false } },
});
const username = positionals[0]?.trim();
if (!username || !['admin', 'user'].includes(values.role)) {
  console.error('Usage: npm run user -- <username> [--role admin|user] [--remote]');
  process.exit(1);
}

/** Reads a line without showing it. Piped input works too. */
function readPassword(prompt) {
  const { stdin, stdout } = process;
  stdout.write(prompt);
  return new Promise((resolve) => {
    let text = '';
    const finish = () => {
      if (stdin.isTTY) stdin.setRawMode(false);
      stdin.pause();
      stdin.removeAllListeners();
      stdout.write('\n');
      resolve(text);
    };
    if (stdin.isTTY) stdin.setRawMode(true);
    stdin.setEncoding('utf8');
    stdin.on('end', finish);
    stdin.on('data', (chunk) => {
      for (const char of chunk) {
        if (char === '\r' || char === '\n') return finish();
        if (char === '\u0003') process.exit(130);
        if (char === '\u007f' || char === '\b') text = text.slice(0, -1);
        else text += char;
      }
    });
    stdin.resume();
  });
}

const password = await readPassword('Password (10 characters or more): ');
if (password.length < 10 || password.length > 256) {
  console.error('The password must have 10 to 256 characters.');
  process.exit(1);
}

// Same format as src/lib/auth.ts.
const iterations = 100_000;
const salt = randomBytes(16);
const key = await webcrypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
const bits = await webcrypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, key, 256);
const hash = `pbkdf2$${iterations}$${salt.toString('base64')}$${Buffer.from(bits).toString('base64')}`;

const alphabet = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
const id = Array.from({ length: 10 }, () => alphabet[randomInt(62)]).join('');

const batch = [
  {
    sql: `INSERT INTO users (id, username, password_hash, role, created_at) VALUES (?, ?, ?, ?, unixepoch() * 1000)
          ON CONFLICT (username) DO UPDATE SET password_hash = excluded.password_hash, role = excluded.role`,
    params: [id, username, hash, values.role],
  },
  // A password reset also signs the user out everywhere.
  { sql: 'DELETE FROM sessions WHERE user_id = (SELECT id FROM users WHERE username = ?)', params: [username] },
];
d1(['raw'], ['--batch', JSON.stringify(batch)], values.remote);
console.log(`Saved ${values.role} "${username}" in the ${values.remote ? 'deployed' : 'local'} database.`);
// After a hidden prompt, an open terminal input can keep Node running, so exit explicitly.
process.exit(0);
