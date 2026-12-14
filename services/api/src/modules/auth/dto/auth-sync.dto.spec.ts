import { BadRequestException } from '@nestjs/common';
import { parseBody } from '../../../../test/body-pipe';
import { AuthSyncDto } from './auth-sync.dto';

const base = {
  birthYear: 1990,
  acceptTerms: true,
  acceptPrivacy: true,
  policyVersion: '2026-11-01',
};

describe('AuthSyncDto marketingOptIn', () => {
  it('marketingOptIn null → 400 (consent_records.granted NOT NULL)', async () => {
    await expect(parseBody(AuthSyncDto, { ...base, marketingOptIn: null })).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it.each([
    ['true', true],
    ['false', false],
  ])('marketingOptIn %s kabul edilir', async (_label, value) => {
    const dto = await parseBody(AuthSyncDto, { ...base, marketingOptIn: value });

    expect(dto.marketingOptIn).toBe(value);
  });

  it('marketingOptIn gönderilmezse kabul edilir', async () => {
    await expect(parseBody(AuthSyncDto, base)).resolves.toBeInstanceOf(AuthSyncDto);
  });
});
