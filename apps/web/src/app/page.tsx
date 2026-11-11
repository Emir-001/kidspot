import Link from 'next/link';
import type { Metadata } from 'next';
import {
  ArrowRight,
  BadgeCheck,
  HeartHandshake,
  MapPinned,
  MessageSquareText,
  Route,
  ShieldCheck,
  SlidersHorizontal,
} from 'lucide-react';
import { JsonLd } from '@/components/json-ld';
import { SampleDataNotice } from '@/components/sample-data-notice';
import { SearchBox } from '@/components/search-box';
import { VenueCard } from '@/components/venue-card';
import { WaitlistForm } from '@/components/waitlist-form';
import { getDictionary } from '@/i18n';
import { getCities, getVenueList } from '@/lib/data';
import { pageMetadata, websiteJsonLd } from '@/lib/seo';

export const revalidate = 3600;

const t = getDictionary();

export const metadata: Metadata = pageMetadata({
  title: t.meta.defaultTitle,
  description: t.meta.description,
  path: '/',
  absoluteTitle: true,
});

const STEPS = [
  {
    icon: SlidersHorizontal,
    title: 'Ne aradığınızı seçin',
    body: 'Şehri, çocuğunuzun yaşını ve mekan türünü seçin. Şu an açık olanları tek dokunuşla ayırın.',
  },
  {
    icon: MessageSquareText,
    title: 'Ebeveyn gözüyle karşılaştırın',
    body: 'Temizlik, eğlence ve güvenlik puanlarına; WC, bebek bakım odası ve otopark gibi olanaklara bakın.',
  },
  {
    icon: Route,
    title: 'Gönül rahatlığıyla gidin',
    body: 'Çalışma saatlerini, adresi ve yol tarifini tek ekranda görün; sürprizlerle karşılaşmayın.',
  },
];

const TRUST = [
  {
    icon: MessageSquareText,
    title: 'Gerçek ebeveyn yorumları',
    body: 'Yorumlar ziyaret deneyimine dayanır. Temizlik, eğlence ve güvenlik ayrı ayrı puanlanır; tek bir yıldıza sıkışmaz.',
  },
  {
    icon: BadgeCheck,
    title: 'Doğrulanmış mekan rozeti',
    body: 'Bilgileri ekibimizce kontrol edilen mekanlar rozetle işaretlenir. Hatalı bir bilgi gördüğünüzde bize bildirebilirsiniz.',
  },
  {
    icon: ShieldCheck,
    title: 'Çocuklardan veri toplamıyoruz',
    body: 'KidSpot hesapları yetişkinler içindir. Paylaşılan fotoğraflarda çocuk yüzlerinin görünmemesine özen gösteriyoruz.',
  },
  {
    icon: HeartHandshake,
    title: 'Puanlar satın alınamaz',
    body: 'Sponsorlu içerikler her zaman açıkça etiketlenir. Bir mekanın sıralaması ve puanı reklam karşılığında değişmez.',
  },
];

export default async function HomePage() {
  const [{ data: cities, source: citySource }, { data: featured, source: venueSource }] = await Promise.all([
    getCities(),
    getVenueList({}, { limit: 3, revalidate: 3600 }),
  ]);
  const activeCities = cities.filter((c) => c.venueCount > 0);
  const source = citySource === 'fallback' || venueSource === 'fallback' ? 'fallback' : 'api';

  return (
    <>
      <JsonLd data={websiteJsonLd()} />

      {/* Hero ------------------------------------------------------------- */}
      <section aria-labelledby="hero-title" className="border-b border-line bg-gradient-to-b from-surface-muted/70 to-canvas">
        <div className="container-page grid gap-10 py-12 sm:py-16 lg:grid-cols-[1.15fr_1fr] lg:items-center lg:py-20">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full bg-accent-soft px-3 py-1 text-sm font-medium text-accent-strong">
              <MapPinned className="h-4 w-4" aria-hidden="true" />
              Ebeveynler için mekan rehberi
            </p>
            <h1 id="hero-title" className="mt-5 text-4xl font-bold tracking-tight sm:text-5xl">
              Çocuğunuzla gidebileceğiniz doğru yeri saniyeler içinde bulun.
            </h1>
            <p className="mt-5 max-w-xl text-lg text-ink-muted">
              KidSpot; yaşa uygun, temiz ve güvenli mekanları gerçek ebeveyn yorumlarıyla bir araya getirir.
              Restoranlardan parklara, müzelerden kapalı oyun alanlarına kadar.
            </p>
            <div className="mt-8">
              <SearchBox cities={activeCities} />
            </div>
            <p className="mt-4 text-sm text-ink-muted">
              Haritada göz atmak mı istersiniz?{' '}
              <Link href="/kesfet" className="link font-medium">
                Tüm mekanları keşfedin
              </Link>
            </p>
          </div>

          {featured.items.length > 0 && (
            <section aria-labelledby="featured-title">
              <h2 id="featured-title" className="mb-3 text-sm font-semibold uppercase tracking-wide text-ink-muted">
                Ebeveynlerin sevdiği mekanlar
              </h2>
              <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
                {featured.items.slice(0, 2).map((venue, index) => (
                  <li key={venue.id} className={index > 0 ? 'hidden sm:block' : undefined}>
                    <VenueCard venue={venue} priority={index === 0} />
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </section>

      <div className="container-page mt-6">
        <SampleDataNotice source={source} />
      </div>

      {/* Featured cities --------------------------------------------------- */}
      <section id="sehirler" aria-labelledby="cities-title" className="container-page scroll-mt-20 py-14">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 id="cities-title" className="text-2xl font-bold sm:text-3xl">
              Öne çıkan şehirler
            </h2>
            <p className="mt-2 text-ink-muted">Ailelerin en çok keşfettiği şehirlerdeki çocuk dostu mekanlar.</p>
          </div>
          <Link href="/kesfet" className="btn btn-ghost">
            Tümünü gör <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
        {activeCities.length === 0 ? (
          <p className="card mt-8 p-6 text-ink-muted">
            Şehir listesi şu anda hazırlanıyor. Bu arada{' '}
            <Link href="/kesfet" className="link">
              tüm mekanlara
            </Link>{' '}
            göz atabilirsiniz.
          </p>
        ) : (
          <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {activeCities.slice(0, 6).map((city) => (
              <li key={city.slug}>
                <Link
                  href={`/${city.slug}`}
                  className="card flex items-center justify-between gap-4 p-5 transition-[border-color] duration-150 hover:border-line-strong"
                >
                  <span>
                    <span className="block text-lg font-semibold">{city.name}</span>
                    <span className="text-sm text-ink-muted">{city.venueCount} çocuk dostu mekan</span>
                  </span>
                  <ArrowRight className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* How it works ------------------------------------------------------ */}
      <section aria-labelledby="how-title" className="border-y border-line bg-surface">
        <div className="container-page py-14">
          <h2 id="how-title" className="text-2xl font-bold sm:text-3xl">
            Nasıl çalışır?
          </h2>
          <ol className="mt-8 grid gap-6 md:grid-cols-3">
            {STEPS.map((step, index) => (
              <li key={step.title} className="flex gap-4">
                <span
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary-soft text-primary"
                  aria-hidden="true"
                >
                  <step.icon className="h-5 w-5" />
                </span>
                <div>
                  <h3 className="font-semibold">
                    <span className="sr-only">Adım {index + 1}: </span>
                    {step.title}
                  </h3>
                  <p className="mt-1 text-ink-muted">{step.body}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Trust --------------------------------------------------------------- */}
      <section aria-labelledby="trust-title" className="container-page py-14">
        <h2 id="trust-title" className="text-2xl font-bold sm:text-3xl">
          Ebeveynlerin güvenini nasıl koruyoruz?
        </h2>
        <p className="mt-2 max-w-2xl text-ink-muted">
          Çocuğunuzla ilgili bir karar verirken doğru bilgiye ihtiyacınız var. Bu ilkelerden ödün vermiyoruz.
        </p>
        <ul className="mt-8 grid gap-4 sm:grid-cols-2">
          {TRUST.map((item) => (
            <li key={item.title} className="card flex gap-4 p-5">
              <item.icon className="mt-0.5 h-6 w-6 shrink-0 text-primary" aria-hidden="true" />
              <div>
                <h3 className="font-semibold">{item.title}</h3>
                <p className="mt-1 text-sm text-ink-muted">{item.body}</p>
              </div>
            </li>
          ))}
        </ul>
        <p className="mt-6 text-sm text-ink-muted">
          Verilerinizi nasıl işlediğimizi{' '}
          <Link href="/gizlilik" className="link">
            Gizlilik Politikası
          </Link>
          ’nda sade bir dille anlatıyoruz.
        </p>
      </section>

      {/* Waitlist ------------------------------------------------------------ */}
      <section
        id="erken-erisim"
        aria-labelledby="waitlist-title"
        className="scroll-mt-20 border-t border-line bg-primary-soft/60"
      >
        <div className="container-page grid gap-8 py-14 lg:grid-cols-2 lg:items-start">
          <div>
            <h2 id="waitlist-title" className="text-2xl font-bold sm:text-3xl">
              {t.waitlist.title}
            </h2>
            <p className="mt-3 max-w-lg text-ink-muted">{t.waitlist.body}</p>
            <ul className="mt-6 space-y-2 text-sm">
              <li className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-primary" aria-hidden="true" /> Yalnızca e-posta adresinizi
                istiyoruz.
              </li>
              <li className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-primary" aria-hidden="true" /> Adresiniz üçüncü kişilerle
                paylaşılmaz veya satılmaz.
              </li>
              <li className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-primary" aria-hidden="true" /> Rızanızı dilediğiniz an geri
                alabilirsiniz.
              </li>
            </ul>
          </div>
          <WaitlistForm cities={activeCities} />
        </div>
      </section>
    </>
  );
}
