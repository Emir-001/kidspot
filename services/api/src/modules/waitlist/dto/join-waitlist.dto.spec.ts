import { BadRequestException, ValidationPipe } from '@nestjs/common';
import { JoinWaitlistDto } from './join-waitlist.dto';

/** Same pipe configuration as main.ts (no implicit conversion). */
const bodyPipe = new ValidationPipe({
  whitelist: true,
  transform: true,
  forbidNonWhitelisted: true,
});

function transformBody(raw: Record<string, unknown>): Promise<JoinWaitlistDto> {
  return bodyPipe.transform(raw, { type: 'body', metatype: JoinWaitlistDto });
}

async function rejectionText(raw: Record<string, unknown>): Promise<string> {
  try {
    await transformBody(raw);
  } catch (error) {
    expect(error).toBeInstanceOf(BadRequestException);
    return JSON.stringify((error as BadRequestException).getResponse());
  }
  throw new Error('Expected validation to fail');
}

const VALID_EMAIL = 'parent@example.com';

describe('JoinWaitlistDto consent', () => {
  it('consent=true (boolean) ile geçerlidir', async () => {
    const dto = await transformBody({ email: VALID_EMAIL, consent: true });

    expect(dto.consent).toBe(true);
  });

  it.each([
    ['"false" metni', 'false'],
    ['"true" metni', 'true'],
    ['sayı 1', 1],
    ['boolean false', false],
    ['null', null],
  ])('consent %s ile reddedilir', async (_label, consent) => {
    const text = await rejectionText({ email: VALID_EMAIL, consent });

    expect(text).toContain('consent');
  });

  it('consent alanı eksikse reddedilir', async () => {
    const text = await rejectionText({ email: VALID_EMAIL });

    expect(text).toContain('consent');
  });
});

describe('JoinWaitlistDto email', () => {
  it('geçerli bir e-posta ile kabul edilir', async () => {
    const dto = await transformBody({ email: VALID_EMAIL, consent: true });

    expect(dto.email).toBe(VALID_EMAIL);
  });

  it('başındaki ve sonundaki boşlukları kırpar', async () => {
    const dto = await transformBody({ email: `  ${VALID_EMAIL}  `, consent: true });

    expect(dto.email).toBe(VALID_EMAIL);
  });

  it.each([
    ['@ işareti olmayan', 'parent.example.com'],
    ['alan adı olmayan', 'parent@'],
    ['boş string', ''],
  ])('%s e-posta reddedilir', async (_label, email) => {
    const text = await rejectionText({ email, consent: true });

    expect(text).toContain('email');
  });

  it('254 karakteri aşan e-posta reddedilir', async () => {
    const tooLong = `${'a'.repeat(243)}@example.com`;
    expect(tooLong.length).toBe(255);

    const text = await rejectionText({ email: tooLong, consent: true });

    expect(text).toContain('email');
  });

  it('email alanı eksikse reddedilir', async () => {
    const text = await rejectionText({ consent: true });

    expect(text).toContain('email');
  });
});

describe('JoinWaitlistDto optional fields', () => {
  it('locale "tr" ve "en-GB" biçimlerini kabul eder', async () => {
    await expect(transformBody({ email: VALID_EMAIL, consent: true, locale: 'tr' })).resolves.toBeDefined();
    await expect(
      transformBody({ email: VALID_EMAIL, consent: true, locale: 'en-GB' }),
    ).resolves.toBeDefined();
  });

  it('locale biçimi bozuksa reddedilir', async () => {
    const text = await rejectionText({ email: VALID_EMAIL, consent: true, locale: 'English' });

    expect(text).toContain('locale');
  });
});
