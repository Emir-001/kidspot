import { HealthController } from './health.controller';

function setup(query: jest.Mock) {
  const controller = new HealthController({ query } as never);
  const res = { status: jest.fn() };
  return { controller, res };
}

const originalEnv = { ...process.env };
const originalFetch = global.fetch;

afterEach(() => {
  process.env = { ...originalEnv };
  global.fetch = originalFetch;
  jest.useRealTimers();
});

describe('GET /health', () => {
  it('mevcut sekli korur', async () => {
    const { controller } = setup(jest.fn().mockResolvedValue({}));
    const body = await controller.check();
    expect(Object.keys(body).sort()).toEqual(['databaseLatencyMs', 'status', 'timestamp', 'uptimeSeconds']);
    expect(body.status).toBe('ok');
  });
});

describe('GET /health/ready', () => {
  beforeEach(() => {
    delete process.env.SUPABASE_URL;
  });

  it('DB ok, Supabase yapilandirilmamis: 200, supabaseAuth skipped', async () => {
    const { controller, res } = setup(jest.fn().mockResolvedValue({}));
    const body = await controller.ready(res as never);
    expect(res.status).not.toHaveBeenCalled();
    expect(body).toMatchObject({ status: 'ok', checks: { database: 'ok', supabaseAuth: 'skipped' } });
  });

  it('DB hatasinda 503 doner ve hata ayrintisi sizmaz', async () => {
    const { controller, res } = setup(jest.fn().mockRejectedValue(new Error('connection refused')));
    const body = await controller.ready(res as never);
    expect(res.status).toHaveBeenCalledWith(503);
    expect(body).toMatchObject({ status: 'unavailable', checks: { database: 'fail' } });
    expect(JSON.stringify(body)).not.toContain('connection refused');
  });

  it('DB zaman asiminda 503 doner', async () => {
    jest.useFakeTimers();
    const { controller, res } = setup(jest.fn().mockReturnValue(new Promise(() => undefined)));
    const pending = controller.ready(res as never);
    await jest.advanceTimersByTimeAsync(2_100);
    const body = await pending;
    expect(res.status).toHaveBeenCalledWith(503);
    expect(body.checks.database).toBe('fail');
  });

  it('Supabase auth health ok ise 200', async () => {
    process.env.SUPABASE_URL = 'http://127.0.0.1:54321/';
    const fetchMock = jest.fn().mockResolvedValue({ ok: true, status: 200 });
    global.fetch = fetchMock as never;
    const { controller, res } = setup(jest.fn().mockResolvedValue({}));
    const body = await controller.ready(res as never);
    expect(fetchMock.mock.calls[0][0]).toBe('http://127.0.0.1:54321/auth/v1/health');
    expect(body.checks.supabaseAuth).toBe('ok');
    expect(res.status).not.toHaveBeenCalled();
  });

  it('Supabase auth 5xx veya ag hatasinda 503', async () => {
    process.env.SUPABASE_URL = 'http://127.0.0.1:54321';
    global.fetch = jest.fn().mockResolvedValue({ ok: false, status: 502 }) as never;
    const first = setup(jest.fn().mockResolvedValue({}));
    expect((await first.controller.ready(first.res as never)).checks.supabaseAuth).toBe('fail');
    expect(first.res.status).toHaveBeenCalledWith(503);

    global.fetch = jest.fn().mockRejectedValue(new Error('ECONNREFUSED')) as never;
    const second = setup(jest.fn().mockResolvedValue({}));
    await second.controller.ready(second.res as never);
    expect(second.res.status).toHaveBeenCalledWith(503);
  });
});
