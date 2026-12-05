/**
 * Makes an existing account an admin (bootstrap for the very first admin; after
 * that use POST /admin/users/:id/role):
 *
 *   npm run admin:grant --workspace @kidspot/api -- <email> [--allow-remote]
 *
 * The user must have signed up and finished onboarding (POST /auth/sync), since
 * admin routes require an onboarded profile. Like the seed, it refuses to run
 * against a non-local DATABASE_URL (or NODE_ENV=production) without --allow-remote.
 */
import { config as loadEnv } from 'dotenv';
import { Client } from 'pg';
import { assertScriptAllowed } from './seed-guard';
import { databaseSslConfig } from './ssl';

export type GrantResult =
  | { status: 'granted' | 'already_admin'; userId: string; email: string }
  | { status: 'not_found' }
  | { status: 'not_onboarded'; userId: string };

type Queryable = Pick<Client, 'query'>;

export function parseGrantArgs(argv: string[]): { email: string | null } {
  const email = argv.find((arg) => !arg.startsWith('--'))?.trim();
  return { email: email && /^[^\s@]+@[^\s@]+$/.test(email) ? email : null };
}

export async function grantAdmin(db: Queryable, email: string): Promise<GrantResult> {
  // Raw SQL (allowed): grant-admin CLI (bootstrap script, plain pg client, not part of the API).
  const found = await db.query<{ id: string; email: string; role: string; age_verified: boolean }>(
    'SELECT id, email, role, age_verified FROM users WHERE email = $1 AND deleted_at IS NULL',
    [email],
  );
  const user = found.rows[0];
  if (!user) return { status: 'not_found' };
  if (!user.age_verified) return { status: 'not_onboarded', userId: user.id };
  if (user.role === 'admin') return { status: 'already_admin', userId: user.id, email: user.email };

  // Raw SQL (allowed): grant-admin CLI.
  await db.query('UPDATE users SET role = $2 WHERE id = $1', [user.id, 'admin']);
  // Raw SQL (allowed): grant-admin CLI (audit row for the bootstrap grant).
  await db.query(
    `INSERT INTO moderation_actions (admin_id, target_type, target_id, action, note)
     VALUES (NULL, 'user', $1, 'set_role:admin', 'admin:grant CLI')`,
    [user.id],
  );
  return { status: 'granted', userId: user.id, email: user.email };
}

async function main(): Promise<void> {
  loadEnv();
  const args = process.argv.slice(2);
  const { email } = parseGrantArgs(args);
  if (!email) {
    throw new Error('Usage: npm run admin:grant --workspace @kidspot/api -- <email> [--allow-remote]');
  }
  assertScriptAllowed(process.env, args, 'grant admin');

  const connectionString = process.env.DATABASE_URL;
  const client = new Client({ connectionString, ssl: databaseSslConfig(process.env) });
  await client.connect();
  try {
    const result = await grantAdmin(client, email);
    switch (result.status) {
      case 'granted':
        console.log(`${result.email} (${result.userId}) is now an admin.`);
        break;
      case 'already_admin':
        console.log(`${result.email} (${result.userId}) is already an admin.`);
        break;
      case 'not_onboarded':
        throw new Error(
          `${email} has not finished onboarding (POST /auth/sync); sign in once, then run this again.`,
        );
      default:
        throw new Error(`No active user with email ${email}. Sign up and onboard first.`);
    }
  } finally {
    await client.end();
  }
}

if (require.main === module) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
