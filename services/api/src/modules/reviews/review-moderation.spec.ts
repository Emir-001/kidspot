import { moderateReviewText, primaryModerationReason } from './review-moderation';

describe('moderateReviewText', () => {
  it.each([
    'Harika bir mekan, çocuklar çok eğlendi ve personel çok ilgiliydi.',
    'Great playground, shaded benches and clean toilets. We got there at 10.30.',
    'Classic café with a big sandbox; the staff passed every test.',
    'Fiyatlar 2024 yılına göre arttı ama 3-5 yaş için hâlâ çok iyi.',
  ])('temiz metin yayınlanır: %s', (text) => {
    expect(moderateReviewText(text)).toEqual({ status: 'published', reasons: [] });
  });

  it.each([
    ['Detaylar için https://ornek.com adresine bakın lütfen.', 'link'],
    ['Detaylar için www.ornek.com adresine bakın lütfen.', 'link'],
    ['Indirim kodu bit.ly/kidspot linkinde, kaçırmayın.', 'link'],
    ['Rezervasyon için bana yazın: anne@example.com olur.', 'email'],
    ['Rezervasyon için arayın 0532 123 45 67 numarasından.', 'phone'],
    ['Call +44 20 7946 0958 to book a birthday party here.', 'phone'],
    ['This place is total shit, never coming back again.', 'profanity'],
    ['Personel tam bir şerefsiz, hiç ilgilenmediler bize.', 'profanity'],
    ['ORUSPU değil OROSPUNUN teki diye bağırdı garson.', 'profanity'],
  ])('şüpheli metin beklemeye alınır: %s', (text, reason) => {
    const result = moderateReviewText(text);
    expect(result.status).toBe('pending');
    expect(result.reasons).toContain(reason);
  });

  it('boş/null yorum yayınlanır', () => {
    expect(moderateReviewText(null).status).toBe('published');
    expect(moderateReviewText(undefined).status).toBe('published');
  });

  it('10 haneden kısa sayılar telefon sayılmaz', () => {
    expect(moderateReviewText('Giriş 150 TL, açılış 09:00, 12.11.2026 tarihinde gittik.').status).toBe(
      'published',
    );
  });
});

describe('primaryModerationReason', () => {
  it('link > contact > profanity, boşsa null', () => {
    expect(primaryModerationReason(['profanity', 'link'])).toBe('link');
    expect(primaryModerationReason(['profanity', 'email'])).toBe('contact');
    expect(primaryModerationReason(['phone'])).toBe('contact');
    expect(primaryModerationReason(['profanity'])).toBe('profanity');
    expect(primaryModerationReason([])).toBeNull();
  });
});
