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

  /**
   * `shared.params` is shared with sub-queries (`qb.subQuery()`) and `Brackets`, like
   * TypeORM, where a sub-query's parameters end up on the parent builder.
   */
  function queryBuilder(
    entity: string | undefined,
    inTransaction: boolean,
    shared: { params: Record<string, unknown> } = { params: {} },
  ): unknown {
    const chain: ChainCall[] = [];
    const strings: string[] = [];
    const params = shared.params;
    let target = entity;
    let kind: OrmCall['kind'] = 'select';
    let values: unknown;
    let lock: string | undefined;

    function record(method: string, args: unknown[]): void {
      chain.push({ method, args });
      args.forEach((arg, i) => {
        if (typeof arg === 'string') {
          strings.push(arg);
        } else if (Array.isArray(arg)) {
          strings.push(...arg.filter((a): a is string => typeof a === 'string'));
        } else if (arg && typeof (arg as { whereFactory?: unknown }).whereFactory === 'function') {
          // Brackets: run the factory against a recorder sharing our params.
          const inner = queryBuilder(undefined, inTransaction, shared) as { __strings: string[] };
          (arg as { whereFactory: (qb: unknown) => void }).whereFactory(inner);
          strings.push(`(${inner.__strings.join(' ')})`);
        } else if (
          i > 0 &&
          arg &&
          typeof arg === 'object' &&
          method !== 'values' &&
          method !== 'set' &&
          method !== 'setParameter'
        ) {
          Object.assign(params, arg);
        }
      });
      if (method === 'setParameter') params[args[0] as string] = args[1];
      if (method === 'setParameters') Object.assign(params, args[0]);
      if (method === 'update') kind = 'update';
      if (method === 'insert') kind = 'insert';
      if (method === 'delete') kind = 'delete';
      if (method === 'values' || method === 'set') values = args[0];
      if (method === 'setLock') lock = args[0] as string;
      const cls = args.find(isEntityClass);
      if (cls && ['update', 'into', 'from', 'delete'].includes(method)) target = cls.name;
    }

    const proxy: unknown = new Proxy(
      {},
      {
        get(_target, prop) {
          if (prop === 'then') return undefined;
          if (prop === '__strings') return strings;
          const method = String(prop);
          if (method === 'subQuery') return () => queryBuilder(undefined, inTransaction, shared);
          if (method === 'getQuery') return () => `(${strings.join(' ')})`;
          if (method === 'getParameters') return () => params;
          if (TERMINALS.has(method)) {
            return () =>
              dispatch({
                op: method,
                entity: target,
                chain: [...chain],
                args: [],
                text: strings.join('\n'),
                params: { ...params },
                kind,
                values,
                lock,
                inTransaction,
              });
          }
          return (...args: unknown[]) => {
            record(method, args);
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
  /** QueryRunners handed out by `dataSource.createQueryRunner()`, in creation order. */
  const queryRunners: Array<{ query: jest.Mock; release: jest.Mock }> = [];
  const dataSource = {
    ...manager(false),
    manager: manager(false),
    transaction: jest.fn(async (fn: (m: unknown) => Promise<unknown>) => fn(txManager)),
    createQueryRunner: jest.fn(() => {
      const runner = {
        query: jest.fn((sql: string, parameters: unknown[] = []) =>
          dispatch({ op: 'query', chain: [], args: [sql, parameters], text: sql, params: {}, kind: 'select', inTransaction: false }),
        ),
        release: jest.fn(() =>
          dispatch({ op: 'release', chain: [], args: [], text: '', params: {}, kind: 'select', inTransaction: false }),
        ),
      };
      queryRunners.push(runner);
      return runner;
    }),
  };

  return {
    calls,
    /** Every QueryRunner created so far (`query` and `release` are jest mocks). */
    queryRunners,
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
