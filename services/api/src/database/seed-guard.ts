type Env = Record<string, string | undefined>;

/** Hosts that mean "my own machine / docker host" — safe to seed without a flag. */
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]', 'host.docker.internal']);

/**
 * Refuses to seed anything that is not a local development database unless
 * `--allow-remote` is passed. Returns whether the target is remote.
 */
export function assertSeedAllowed(env: Env, argv: string[]): { remote: boolean } {
  return assertLocalOrAllowed(env, argv, 'seed', 'Demo data must not reach a real database.');
}

/**
 * Same protection for one-off maintenance scripts (e.g. `admin:grant`): they
 * only touch a local development database unless `--allow-remote` is passed.
 */
export function assertScriptAllowed(env: Env, argv: string[], what: string): { remote: boolean } {
  return assertLocalOrAllowed(env, argv, what, 'This changes data in a real database.');
}

function assertLocalOrAllowed(
  env: Env,
  argv: string[],
  what: string,
  warning: string,
): { remote: boolean } {
  let host: string;
  try {
    host = new URL(env.DATABASE_URL ?? '').hostname.toLowerCase();
  } catch {
    throw new Error('DATABASE_URL is missing or not a valid connection URL.');
  }

  const remote = env.NODE_ENV === 'production' || !LOCAL_HOSTS.has(host);
  if (remote && !argv.includes('--allow-remote')) {
    throw new Error(
      `Refusing to ${what}: ${
        env.NODE_ENV === 'production' ? 'NODE_ENV=production' : `database host "${host}" is not local`
      }. ${warning} Re-run with --allow-remote if you are sure.`,
    );
  }
  return { remote };
}

/** Demo owner/parents (and their reviews): on locally, off on a remote DB unless SEED_DEMO_USERS=true. */
export function demoUsersEnabled(env: Env, remote: boolean): boolean {
  if (env.SEED_DEMO_USERS === 'true') return true;
  if (env.SEED_DEMO_USERS === 'false') return false;
  return !remote;
}

export type DemoAuthTarget =
  | { ok: true; url: string; serviceRoleKey: string }
  | { ok: false; reason: string };

/**
 * Where the demo sign-in accounts (Supabase auth users with published test
 * passwords) may be created: SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY must be
 * set, and SUPABASE_URL must be local unless `--allow-remote` is passed (the
 * database check alone is not enough: a local DB can sit next to a hosted
 * Supabase project).
 */
export function demoAuthTarget(env: Env, argv: string[]): DemoAuthTarget {
  const url = env.SUPABASE_URL?.replace(/\/$/, '');
  const serviceRoleKey = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceRoleKey) {
    return { ok: false, reason: 'SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY not set' };
  }
  let host: string;
  try {
    host = new URL(url).hostname.toLowerCase();
  } catch {
    return { ok: false, reason: 'SUPABASE_URL is not a valid URL' };
  }
  if (!LOCAL_HOSTS.has(host) && !argv.includes('--allow-remote')) {
    return { ok: false, reason: `Supabase host "${host}" is not local (pass --allow-remote to override)` };
  }
  return { ok: true, url, serviceRoleKey };
}
