import { promises as fs } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FileMigrationProvider, Migrator } from 'kysely';
import { getDb } from './client.js';

const dirname = path.dirname(fileURLToPath(import.meta.url));

async function migrateToLatest(): Promise<void> {
  const db = getDb();
  const migrator = new Migrator({
    db,
    provider: new FileMigrationProvider({
      fs,
      path,
      migrationFolder: path.join(dirname, 'migrations'),
    }),
  });

  const { error, results } = await migrator.migrateToLatest();

  for (const result of results ?? []) {
    if (result.status === 'Success') {
      console.log(`migration "${result.migrationName}" executed successfully`);
    } else if (result.status === 'Error') {
      console.error(`failed to execute migration "${result.migrationName}"`);
    }
  }

  if (error) {
    console.error('migration failed');
    console.error(error);
    await db.destroy();
    process.exit(1);
  }

  await db.destroy();
}

migrateToLatest();
