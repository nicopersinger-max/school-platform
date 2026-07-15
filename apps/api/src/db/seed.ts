import { getDb } from './client.js';
import { hashPassword } from '../lib/password.js';

const ADMIN_EMAIL = process.env.SEED_ADMIN_EMAIL || 'admin@school-portal.local';
const ADMIN_PASSWORD = process.env.SEED_ADMIN_PASSWORD || 'ChangeMe123!';

async function seed(): Promise<void> {
  const db = getDb();

  const existing = await db
    .selectFrom('users')
    .select('id')
    .where('email', '=', ADMIN_EMAIL)
    .executeTakeFirst();

  if (existing) {
    console.log(`Seed admin already exists: ${ADMIN_EMAIL}`);
    await db.destroy();
    return;
  }

  const passwordHash = await hashPassword(ADMIN_PASSWORD);

  await db
    .insertInto('users')
    .values({
      role: 'admin',
      name: 'Seed Admin',
      email: ADMIN_EMAIL,
      password_hash: passwordHash,
      status: 'active',
    })
    .execute();

  console.log('Seeded admin account:');
  console.log(`  email:    ${ADMIN_EMAIL}`);
  console.log(`  password: ${ADMIN_PASSWORD}`);

  await db.destroy();
}

seed();
