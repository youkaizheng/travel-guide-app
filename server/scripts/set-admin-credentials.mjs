import crypto from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const username = String(process.env.ADMIN_BOOTSTRAP_USERNAME || '').trim();
const password = String(process.env.ADMIN_BOOTSTRAP_PASSWORD || '');
const files = String(process.env.ADMIN_DB_FILES || 'server/db.json,server/db.seed.json')
  .split(',')
  .map((file) => path.resolve(file.trim()))
  .filter(Boolean);

if (!username || password.length < 8) {
  throw new Error('需要 ADMIN_BOOTSTRAP_USERNAME，且 ADMIN_BOOTSTRAP_PASSWORD 至少为 8 位');
}

const hashPassword = (plainPassword) => {
  const passwordSalt = crypto.randomBytes(16).toString('hex');
  return {
    passwordSalt,
    passwordHash: crypto.scryptSync(plainPassword, passwordSalt, 64).toString('hex'),
  };
};

const updated = [];
for (const file of files) {
  const database = JSON.parse((await readFile(file, 'utf8')).replace(/^\uFEFF/, ''));
  database.users = Array.isArray(database.users) ? database.users : [];
  const existingAdmin = database.users.find((user) => user.role === 'admin') ||
    database.users.find((user) => String(user.username || '').toLowerCase() === username.toLowerCase());
  const ids = database.users.map((user) => Number(user.id)).filter(Number.isInteger);
  const credentials = hashPassword(password);
  if (existingAdmin) {
    existingAdmin.username = username;
    existingAdmin.role = 'admin';
    existingAdmin.status = 'active';
    existingAdmin.email = existingAdmin.email || `${username}@admin.local`;
    Object.assign(existingAdmin, credentials, { credentialsUpdatedAt: new Date().toISOString() });
    delete existingAdmin.password;
  } else {
    database.users.push({
      id: ids.length ? Math.max(...ids) + 1 : 1,
      username,
      email: `${username}@admin.local`,
      avatar: '🛡️',
      role: 'admin',
      status: 'active',
      createdAt: new Date().toISOString(),
      credentialsUpdatedAt: new Date().toISOString(),
      ...credentials,
    });
  }
  await writeFile(file, `${JSON.stringify(database, null, 2)}\n`, 'utf8');
  updated.push(path.basename(file));
}

console.log(JSON.stringify({ username, role: 'admin', updatedDatabases: updated }, null, 2));
