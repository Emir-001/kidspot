import { BadRequestException } from '@nestjs/common';
import { parseBody } from '../../../../test/body-pipe';
import { CreateReviewDto } from './create-review.dto';

const base = { overallRating: 5, comment: 'Çocuklar çok eğlendi, personel de ilgiliydi.' };

describe('CreateReviewDto numeric coercion', () => {
  it('overallRating "5" → 5', async () => {
    const dto = await parseBody(CreateReviewDto, { ...base, overallRating: '5' });

    expect(dto.overallRating).toBe(5);
    expect(typeof dto.overallRating).toBe('number');
  });

  it('cleanlinessRating "3" → 3', async () => {
    const dto = await parseBody(CreateReviewDto, { ...base, cleanlinessRating: '3' });

    expect(dto.cleanlinessRating).toBe(3);
  });

  it.each([
    ['overallRating', true],
    ['overallRating', [1]],
    ['overallRating', '1e1'],
    ['cleanlinessRating', true],
    ['funRating', ''],
    ['safetyRating', 'abc'],
  ])('%s = %j → 400', async (field, value) => {
    await expect(parseBody(CreateReviewDto, { ...base, [field]: value })).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });
});
