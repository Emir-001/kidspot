/**
 * In-memory stand-in for the TypeORM DataSource / EntityManager / Repository /
 * QueryBuilder used by the services, for unit tests (no database).
 *
 * Every database operation is reported to one `handler` as an `OrmCall`
 * (which entity, which terminal operation, the builder chain, its text and
 * named parameters); the handler's return value is the operation's result.
 * Unhandled operations return an empty result (no rows / 0 affected).
 *
 *   const orm = createOrm((q) => {
 *     if (q.entity === 'Review' && q.op === 'getRawOne') return { id: 'r1' };
 *   });
 *   const service = new ReviewsService(orm.dataSource, ...);
 *   expect(orm.find('execute', 'Report')?.values).toMatchObject({ reason: 'spam' });
 */

type EntityClass = { name: string };

export interface ChainCall {
  method: string;
  args: unknown[];
}

export interface OrmCall {
  /** Terminal builder method (`getRawMany`, `execute`, ...) or repository/manager method (`findOneBy`, `update`, ...). */
  op: string;
  /** Target entity class name (`'Review'`, `'User'`, ...). */
  entity?: string;
  /** QueryBuilder calls in order; empty for repository/manager shortcuts. */
  chain: ChainCall[];
  /** Arguments of a repository/manager shortcut (`update(criteria, values)` → `[criteria, values]`). */
  args: unknown[];
  /** Every string passed to the builder, newline-joined (where/select/orderBy/... text). */
  text: string;
  /** Named parameters merged from where/andWhere/setParameter(s)/select calls. */
  params: Record<string, unknown>;
  /** `.update(...)`/`.delete()`/`.insert()` on a builder. */
  kind: 'select' | 'update' | 'insert' | 'delete';
  /** Payload of `.values()` (insert) or `.set()` (update). */
  values?: unknown;
  /** `.setLock()` mode, if any. */
  lock?: string;
  inTransaction: boolean;
}

export type OrmHandler = (call: OrmCall) => unknown;

const TERMINALS = new Set([
  'getRawMany',
  'getRawOne',
  'getMany',
  'getOne',
  'getOneOrFail',
  'getCount',
  'getExists',
  'getManyAndCount',
  'execute',
]);

const SHORTCUTS = [
  'find',
  'findBy',
  'findOne',
  'findOneBy',
  'findOneOrFail',
  'findOneByOrFail',
  'exists',
  'existsBy',
  'count',
  'countBy',
  'insert',
  'update',
  'delete',
  'increment',
  'decrement',
  'save',
] as const;

function defaultResult(op: string, kind: OrmCall['kind']): unknown {
  switch (op) {
    case 'getRawMany':
    case 'getMany':
    case 'find':
    case 'findBy':
      return [];
    case 'getManyAndCount':
      return [[], 0];
    case 'getCount':
    case 'count':
    case 'countBy':
      return 0;
    case 'getExists':
    case 'exists':
    case 'existsBy':
      return false;
    case 'execute':
      return kind === 'insert' ? { raw: [], identifiers: [], generatedMaps: [] } : { raw: [], affected: 0 };
    case 'insert':
      return { raw: [], identifiers: [], generatedMaps: [] };
    case 'update':
    case 'delete':
    case 'increment':
    case 'decrement':
      return { raw: [], affected: 0 };
    default:
      return null;
  }
}

function isEntityClass(value: unknown): value is EntityClass {
  return typeof value === 'function' && !!(value as EntityClass).name;
}

export function createOrm(handler: OrmHandler = () => undefined) {
  const calls: OrmCall[] = [];

  async function dispatch(call: OrmCall): Promise<unknown> {
    calls.push(call);
    const result = handler(call);
    if (result !== undefined) return result;
    if (call.op === 'findOneOrFail' || call.op === 'findOneByOrFail' || call.op === 'getOneOrFail') {
      throw new Error(`orm-mock: no ${call.entity} row for ${call.op}`);
    }
    return defaultResult(call.op, call.kind);
  }

  function queryBuilder(entity: string | undefined, inTransaction: boolean): unknown {
    const chain: ChainCall[] = [];
    let target = entity;
    const proxy: unknown = new Proxy(
      {},
      {
        get(_target, prop) {
          if (prop === 'then') return undefined;
          const method = String(prop);
          if (TERMINALS.has(method)) {
            return () => {
              const strings: string[] = [];
              const params: Record<string, unknown> = {};
              let kind: OrmCall['kind'] = 'select';
              let values: unknown;
              let lock: string | undefined;
              for (const c of chain) {
                for (const arg of c.args) {
                  if (typeof arg === 'string') strings.push(arg);
                  else if (Array.isArray(arg)) strings.push(...arg.filter((a): a is string => typeof a === 'string'));
                }
                if (c.method === 'update') kind = 'update';
                if (c.method === 'insert') kind = 'insert';
                if (c.method === 'delete') kind = 'delete';
                if (c.method === 'values' || c.method === 'set') values = c.args[0];
                if (c.method === 'setLock') lock = c.args[0] as string;
                if (c.method === 'setParameter') params[c.args[0] as string] = c.args[1];
                const named = c.args.find(
                  (a, i) => i > 0 && a && typeof a === 'object' && !Array.isArray(a) && c.method !== 'values',
                );
                if (named && c.method !== 'set') Object.assign(params, named);
                if (c.method === 'setParameters') Object.assign(params, c.args[0]);
              }
              return dispatch({
                op: method,
                entity: target,
                chain: [...chain],
                args: [],
                text: strings.join('\n'),
                params,
                kind,
                values,
                lock,
                inTransaction,
              });
            };
          }
          return (...args: unknown[]) => {
            chain.push({ method, args });
            const cls = args.find(isEntityClass);
            if (cls && ['update', 'into', 'from', 'delete'].includes(method)) target = cls.name;
            return proxy;
          };
        },
      },
    );
    return proxy;
  }

  const repositories = new Map<string, Record<string, unknown>>();

  function repository(entityClass: EntityClass, inTransaction = false): Record<string, unknown> {
    const key = `${entityClass.name}:${inTransaction}`;
    const existing = repositories.get(key);
    if (existing) return existing;
    const repo: Record<string, unknown> = {
      createQueryBuilder: jest.fn(() => queryBuilder(entityClass.name, inTransaction)),
    };
    for (const op of SHORTCUTS) {
      repo[op] = jest.fn((...args: unknown[]) =>
        dispatch({ op, entity: entityClass.name, chain: [], args, text: '', params: {}, kind: 'select', inTransaction }),
      );
    }
    repositories.set(key, repo);
    return repo;
  }

  function manager(inTransaction: boolean): Record<string, unknown> {
    const m: Record<string, unknown> = {
      getRepository: jest.fn((entityClass: EntityClass) => repository(entityClass, inTransaction)),
      createQueryBuilder: jest.fn((entityClass?: unknown) =>
        queryBuilder(isEntityClass(entityClass) ? entityClass.name : undefined, inTransaction),
      ),
      query: jest.fn((sql: string, parameters: unknown[] = []) =>
        dispatch({ op: 'query', chain: [], args: [sql, parameters], text: sql, params: {}, kind: 'select', inTransaction }),
      ),
    };
    for (const op of SHORTCUTS) {
      m[op] = jest.fn((entityClass: EntityClass, ...args: unknown[]) =>
        dispatch({ op, entity: entityClass.name, chain: [], args, text: '', params: {}, kind: 'select', inTransaction }),
      );
    }
    return m;
  }

  const txManager = manager(true);
  const dataSource = {
    ...manager(false),
    manager: manager(false),
    transaction: jest.fn(async (fn: (m: unknown) => Promise<unknown>) => fn(txManager)),
  };

  return {
    calls,
    dataSource: dataSource as never,
    /** Repository as injected with `@InjectRepository(Entity)`. */
    repo: (entityClass: EntityClass) => repository(entityClass) as never,
    txManager,
    /** First recorded call matching `op` (and `entity`, when given). */
    find: (op: string, entity?: string) => calls.find((c) => c.op === op && (!entity || c.entity === entity)),
    /** Every recorded call matching `op` (and `entity`, when given). */
    filter: (op: string, entity?: string) => calls.filter((c) => c.op === op && (!entity || c.entity === entity)),
  };
}

export type Orm = ReturnType<typeof createOrm>;
