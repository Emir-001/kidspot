import { UnauthorizedException } from '@nestjs/common';
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT, type JWTVerifyGetKey } from 'jose';
import { jwtStrategyFor, SupabaseJwtService } from './supabase-jwt.service';

const SECRET = 'super-secret-jwt-token-with-at-least-32-characters-long';
const SUB = '11111111-2222-4333-8444-555555555555';
const ISSUER = 'http://127.0.0.1:54321/auth/v1';

class TestJwtService extends SupabaseJwtService {
  jwksUrls: string[] = [];
  constructor(private readonly keySet: JWTVerifyGetKey) {
    super();
  }
  protected override getJwks(url: string): JWTVerifyGetKey {
    this.jwksUrls.push(url);
    return this.keySet;
  }
}

function hs256(secret = SECRET, aud = 'authenticated', iss: string | null = ISSUER) {
  const jwt = new SignJWT({ email: 'p@example.com', role: 'authenticated' })
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
    .setSubject(SUB)
    .setAudience(aud);
  if (iss) jwt.setIssuer(iss);
  return jwt
    .setExpirationTime('5m')
    .sign(new TextEncoder().encode(secret));
}

describe('jwtStrategyFor', () => {
  it('HS256 → secret, asimetrik → JWKS, diğerleri → null', () => {
    expect(jwtStrategyFor('HS256')).toBe('hs256');
    expect(jwtStrategyFor('ES256')).toBe('jwks');
    expect(jwtStrategyFor('RS256')).toBe('jwks');
    expect(jwtStrategyFor('EdDSA')).toBe('jwks');
    expect(jwtStrategyFor('none')).toBeNull();
    expect(jwtStrategyFor('HS512')).toBeNull();
    expect(jwtStrategyFor(undefined)).toBeNull();
  });
});

describe('SupabaseJwtService.verify', () => {
  const originalEnv = process.env;
  let privateKey: Awaited<ReturnType<typeof generateKeyPair>>['privateKey'];
  let service: TestJwtService;

  beforeAll(async () => {
    const pair = await generateKeyPair('ES256');
    privateKey = pair.privateKey;
    const jwk = { ...(await exportJWK(pair.publicKey)), kid: 'test-key', alg: 'ES256' };
    service = new TestJwtService(createLocalJWKSet({ keys: [jwk] }));
  });

  beforeEach(() => {
    process.env = { ...originalEnv, SUPABASE_URL: 'http://127.0.0.1:54321/', SUPABASE_JWT_AUD: '' };
    delete process.env.SUPABASE_JWT_AUD;
    delete process.env.SUPABASE_JWT_SECRET;
    service.jwksUrls = [];
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  function es256(aud = 'authenticated', iss: string | null = ISSUER) {
    const jwt = new SignJWT({ email: 'p@example.com' })
      .setProtectedHeader({ alg: 'ES256', kid: 'test-key' })
      .setSubject(SUB)
      .setAudience(aud);
    if (iss) jwt.setIssuer(iss);
    return jwt.setExpirationTime('5m').sign(privateKey);
  }

  it('SUPABASE_JWT_SECRET varken HS256 token doğrulanır ve JWKS kullanılmaz', async () => {
    process.env.SUPABASE_JWT_SECRET = SECRET;

    await expect(service.verify(await hs256())).resolves.toEqual({
      id: SUB,
      email: 'p@example.com',
      role: 'authenticated',
    });
    expect(service.jwksUrls).toEqual([]);
  });

  it('SUPABASE_JWT_SECRET yokken HS256 token reddedilir', async () => {
    await expect(service.verify(await hs256())).rejects.toThrow(
      'HS256 tokens are not accepted by this server.',
    );
  });

  it('yanlış secret ile imzalanmış HS256 token reddedilir', async () => {
    process.env.SUPABASE_JWT_SECRET = SECRET;
    await expect(service.verify(await hs256('another-secret-another-secret-another!!'))).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('ES256 token proje JWKS ile doğrulanır (secret tanımlı olsa bile)', async () => {
    process.env.SUPABASE_JWT_SECRET = SECRET;

    await expect(service.verify(await es256())).resolves.toMatchObject({ id: SUB });
    expect(service.jwksUrls).toEqual(['http://127.0.0.1:54321/auth/v1/.well-known/jwks.json']);
  });

  it('SUPABASE_URL yokken asimetrik token reddedilir', async () => {
    delete process.env.SUPABASE_URL;
    await expect(service.verify(await es256())).rejects.toThrow(
      'Supabase auth is not configured on this server.',
    );
  });

  it('yanlış audience reddedilir', async () => {
    process.env.SUPABASE_JWT_SECRET = SECRET;
    await expect(service.verify(await hs256(SECRET, 'anon'))).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    await expect(service.verify(await es256('anon'))).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('SUPABASE_URL tanımlıyken yanlış issuer reddedilir (HS256 ve JWKS)', async () => {
    process.env.SUPABASE_JWT_SECRET = SECRET;
    await expect(
      service.verify(await hs256(SECRET, 'authenticated', 'https://evil.example/auth/v1')),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    await expect(
      service.verify(await es256('authenticated', 'https://evil.example/auth/v1')),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('SUPABASE_URL tanımlıyken issuer olmayan token reddedilir', async () => {
    process.env.SUPABASE_JWT_SECRET = SECRET;
    await expect(service.verify(await hs256(SECRET, 'authenticated', null))).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    await expect(service.verify(await es256('authenticated', null))).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('SUPABASE_URL sonunda eğik çizgi olsa da issuer eşleşir', async () => {
    process.env.SUPABASE_JWT_SECRET = SECRET;
    await expect(service.verify(await hs256())).resolves.toMatchObject({ id: SUB });
  });

  it('SUPABASE_URL tanımsızken HS256 issuer kontrolü yapılmaz', async () => {
    delete process.env.SUPABASE_URL;
    process.env.SUPABASE_JWT_SECRET = SECRET;
    await expect(service.verify(await hs256(SECRET, 'authenticated', null))).resolves.toMatchObject({
      id: SUB,
    });
  });

  it('alg=none ve bozuk token reddedilir', async () => {
    const header = Buffer.from(JSON.stringify({ alg: 'none' })).toString('base64url');
    const body = Buffer.from(JSON.stringify({ sub: SUB, aud: 'authenticated' })).toString('base64url');
    await expect(service.verify(`${header}.${body}.`)).rejects.toBeInstanceOf(UnauthorizedException);
    await expect(service.verify('not-a-jwt')).rejects.toBeInstanceOf(UnauthorizedException);
  });
});
