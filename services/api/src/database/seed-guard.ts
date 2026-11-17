type Env = Record<string, string | undefined>;

/** Hosts that mean "my own machine / docker host" — safe to seed without a flag. */
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]', 'host.docker.internal']);

/**
 * Refuses to seed anything that is not a local development database unless
 * `--allow-remote` is passed. Returns whether the target is remote.
 */
export function assertSeedAllowed(env: Env, argv: string[]): { remote: boolean } {
  let host: string;
  try {
    host = new URL(env.DATABASE_URL ?? '').hostname.toLowerCase();
  } catch {
    throw new Error('DATABASE_URL is missing or not a valid connection URL.');
  }

  const remote = env.NODE_ENV === 'production' || !LOCAL_HOSTS.has(host);
  if (remote && !argv.includes('--allow-remote')) {
    throw new Error(
      `Refusing to seed: ${
        env.NODE_ENV === 'production' ? 'NODE_ENV=production' : `database host "${host}" is not local`
      }. Demo data must not reach a real database. Re-run with --allow-remote if you are sure.`,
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
