// `pg` ships no bundled types and `@types/pg` is not in the locked
// dependency set (package.json). Kysely's PostgresDialect deliberately
// depends only on its own minimal structural `PostgresPool`/
// `PostgresPoolClient` interfaces (see kysely/dist/.../postgres-dialect-config.d.ts)
// rather than `pg`'s types, so we only need to declare the exact `pg`
// surface this app calls — `new Pool({ connectionString })` — typed to
// satisfy Kysely's structural contract.
declare module 'pg' {
  import type { PostgresPoolClient } from 'kysely';

  export interface PoolConfig {
    connectionString?: string;
  }

  export class Pool {
    constructor(config?: PoolConfig);
    connect(): Promise<PostgresPoolClient>;
    end(): Promise<void>;
  }

  interface PgModule {
    Pool: typeof Pool;
  }

  const pg: PgModule;
  export default pg;
}
