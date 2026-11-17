import { databaseSslConfig } from './ssl';

describe('databaseSslConfig', () => {
  it('DATABASE_SSL true değilse SSL yok', () => {
    expect(databaseSslConfig({})).toBeUndefined();
    expect(databaseSslConfig({ DATABASE_SSL: 'false' })).toBeUndefined();
  });

  it('varsayılan olarak sertifikayı doğrular', () => {
    expect(databaseSslConfig({ DATABASE_SSL: 'true' })).toEqual({ rejectUnauthorized: true });
  });

  it('DATABASE_SSL_REJECT_UNAUTHORIZED=false doğrulamayı kapatır', () => {
    expect(
      databaseSslConfig({ DATABASE_SSL: 'true', DATABASE_SSL_REJECT_UNAUTHORIZED: 'false' }),
    ).toEqual({ rejectUnauthorized: false });
  });

  it('DATABASE_SSL_CA PEM içeriği (\n kaçışlı) CA olarak verilir', () => {
    const pem = '-----BEGIN CERTIFICATE-----\\nabc\\n-----END CERTIFICATE-----';
    expect(databaseSslConfig({ DATABASE_SSL: 'true', DATABASE_SSL_CA: pem })).toEqual({
      rejectUnauthorized: true,
      ca: '-----BEGIN CERTIFICATE-----\nabc\n-----END CERTIFICATE-----',
    });
  });

  it('PEM değilse dosya yolu olarak okunur', () => {
    const readFile = jest.fn().mockReturnValue('FILE-PEM');
    expect(
      databaseSslConfig({ DATABASE_SSL: 'true', DATABASE_SSL_CA: '/certs/ca.pem' }, readFile),
    ).toEqual({ rejectUnauthorized: true, ca: 'FILE-PEM' });
    expect(readFile).toHaveBeenCalledWith('/certs/ca.pem');
  });
});
