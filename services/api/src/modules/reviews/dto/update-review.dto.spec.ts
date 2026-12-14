import { BadRequestException } from '@nestjs/common';
import { parseBody } from '../../../../test/body-pipe';
import { UpdateReviewDto } from './update-review.dto';

describe('UpdateReviewDto explicit null', () => {
  it.each([
    ['overallRating', null],
    ['comment', null],
    ['photos', null],
  ])('%s null → 400', async (field, value) => {
    await expect(parseBody(UpdateReviewDto, { [field]: value })).rejects.toBeInstanceOf(BadRequestException);
  });

  it.each([
    ['cleanlinessRating', null],
    ['funRating', null],
    ['safetyRating', null],
    ['visitDate', null],
  ])('%s null → kabul edilir (mevcut değer korunur)', async (field, value) => {
    const dto = await parseBody(UpdateReviewDto, { [field]: value });

    expect(dto[field as keyof UpdateReviewDto]).toBeNull();
  });

  it('boş gövde (hiçbir alan yok) kabul edilir', async () => {
    await expect(parseBody(UpdateReviewDto, {})).resolves.toBeInstanceOf(UpdateReviewDto);
  });
});

describe('UpdateReviewDto numeric coercion', () => {
  it.each([
    ['overallRating', true],
    ['cleanlinessRating', true],
    ['funRating', true],
    ['safetyRating', true],
    ['overallRating', [4]],
    ['overallRating', '4.5'],
  ])('%s = %j → 400 (sayıya çevrilmez)', async (field, value) => {
    await expect(parseBody(UpdateReviewDto, { [field]: value })).rejects.toBeInstanceOf(BadRequestException);
  });

  it('overallRating "4" → 4', async () => {
    const dto = await parseBody(UpdateReviewDto, { overallRating: '4' });

    expect(dto.overallRating).toBe(4);
  });
});
