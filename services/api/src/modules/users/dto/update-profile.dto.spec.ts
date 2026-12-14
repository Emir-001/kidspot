import { BadRequestException } from '@nestjs/common';
import { parseBody } from '../../../../test/body-pipe';
import { UpdateProfileDto } from './update-profile.dto';

describe('UpdateProfileDto explicit null', () => {
  it('locale null → 400 (users.locale NOT NULL)', async () => {
    await expect(parseBody(UpdateProfileDto, { locale: null })).rejects.toBeInstanceOf(BadRequestException);
  });

  it('displayName null → kabul edilir (nullable, temizler)', async () => {
    const dto = await parseBody(UpdateProfileDto, { displayName: null });

    expect(dto.displayName).toBeNull();
  });

  it('locale gönderilmezse kabul edilir', async () => {
    await expect(parseBody(UpdateProfileDto, { displayName: 'E2E' })).resolves.toBeInstanceOf(UpdateProfileDto);
  });
});
