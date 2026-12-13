/**
 * Idempotent demo seed: one venue-owner account, one admin, a handful of demo parents
 * (one parent and the admin can sign in: matching Supabase auth users, see DEMO_LOGINS),
 * 43 fictional venues across İstanbul, Ankara, İzmir, London and Berlin,
 * opening hours and reviews. Run after `npm run db:migrate`.
 *
 * Every row has a fixed id and is inserted with ON CONFLICT DO NOTHING, so
 * re-running is safe and never overwrites edits made through the API.
 * Exception for existing seed venues: a missing `district` is filled in, and
 * a city spelt differently but with the same slug (e.g. 'Istanbul' ->
 * 'İstanbul') is corrected. City slugs and venue slugs do not change.
 * Venue/business names are invented; coordinates are real neighbourhoods.
 *
 * Raw SQL (allowed): seed script (fixed-id INSERT ... ON CONFLICT and PostGIS
 * points); it uses a plain `pg` client and is not part of the running API.
 */
import { createClient } from '@supabase/supabase-js';
import { config as loadEnv } from 'dotenv';
import { Client } from 'pg';
import { assertSeedAllowed, demoAuthTarget, demoUsersEnabled } from './seed-guard';
import { databaseSslConfig } from './ssl';

loadEnv();

const OWNER_ID = '00000000-0000-4000-8000-000000000001';
const ADMIN_ID = '00000000-0000-4000-8000-000000000002';

/** Deterministic UUIDs so the seed stays idempotent. */
const seedId = (n: number): string => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

interface SeedCity {
  city: string;
  country: string;
  timezone: string;
}

const ISTANBUL: SeedCity = { city: 'İstanbul', country: 'TR', timezone: 'Europe/Istanbul' };
const ANKARA: SeedCity = { city: 'Ankara', country: 'TR', timezone: 'Europe/Istanbul' };
const IZMIR: SeedCity = { city: 'İzmir', country: 'TR', timezone: 'Europe/Istanbul' };
const LONDON: SeedCity = { city: 'London', country: 'GB', timezone: 'Europe/London' };
const BERLIN: SeedCity = { city: 'Berlin', country: 'DE', timezone: 'Europe/Berlin' };

/** [opensAt, closesAt] or null when closed; index 0 = Sunday. */
type Week = Array<[string, string] | null>;

const everyDay = (opens: string, closes: string): Week =>
  Array.from({ length: 7 }, () => [opens, closes] as [string, string]);

const HOURS = {
  standard: [0, 1, 2, 3, 4, 5, 6].map((d): [string, string] =>
    d === 0 || d === 6 ? ['10:00', '19:00'] : ['09:00', '18:00'],
  ),
  /** Closed on Mondays. */
  museum: [0, 1, 2, 3, 4, 5, 6].map((d): [string, string] | null =>
    d === 1 ? null : ['10:00', '18:00'],
  ),
  park: everyDay('07:00', '22:00'),
  cafe: everyDay('08:00', '22:00'),
  restaurant: everyDay('11:00', '23:00'),
  indoorPlay: [0, 1, 2, 3, 4, 5, 6].map((d): [string, string] =>
    d === 0 || d === 5 || d === 6 ? ['10:00', '21:00'] : ['10:00', '20:00'],
  ),
  zoo: everyDay('09:00', '17:00'),
  /** Closed on Sundays, short Saturday. */
  library: [0, 1, 2, 3, 4, 5, 6].map((d): [string, string] | null =>
    d === 0 ? null : d === 6 ? ['10:00', '17:00'] : ['09:00', '19:00'],
  ),
  /** Closed on Mondays (maintenance). */
  aquapark: [0, 1, 2, 3, 4, 5, 6].map((d): [string, string] | null =>
    d === 1 ? null : ['10:00', '19:00'],
  ),
} satisfies Record<string, Week>;

interface SeedVenue {
  id: string;
  name: string;
  description: string;
  venueType: string;
  ageMin: number;
  ageMax: number;
  lat: number;
  lng: number;
  address: string;
  /** Neighbourhood / district ("semt"). */
  district: string;
  location: SeedCity;
  priceRange: 'free' | 'low' | 'medium' | 'high';
  indoor: boolean;
  outdoor: boolean;
  parking: boolean;
  babyChanging: boolean;
  accessible: boolean;
  hours: Week;
  verified?: boolean;
}

const VENUES: SeedVenue[] = [
  // ── Istanbul ─────────────────────────────────────────
  {
    id: seedId(101),
    name: 'Pati Park Kafe',
    description:
      'Bahçeli, oyun alanı olan aile kafesi. Bebek bakım odası ve kapalı oyun alanı mevcuttur.',
    venueType: 'cafe', ageMin: 0, ageMax: 10, lat: 41.0431, lng: 29.0094,
    address: 'Beşiktaş, İstanbul', district: 'Beşiktaş',
    location: ISTANBUL, priceRange: 'medium',
    indoor: true, outdoor: true, parking: false, babyChanging: true, accessible: true,
    hours: HOURS.standard,
  },
  {
    id: seedId(102),
    name: 'Minik Kaşifler Müzesi',
    description:
      '3-12 yaş için interaktif bilim ve keşif sergileri. Hafta sonu atölyeleri düzenlenir.',
    venueType: 'museum', ageMin: 3, ageMax: 12, lat: 41.0082, lng: 28.9784,
    address: 'Fatih, İstanbul', district: 'Fatih',
    location: ISTANBUL, priceRange: 'low',
    indoor: true, outdoor: false, parking: true, babyChanging: true, accessible: true,
    hours: HOURS.standard,
  },
  {
    id: seedId(103),
    name: 'Yeşil Vadi Oyun Parkı',
    description:
      'Ücretsiz açık hava oyun parkı. Gölgelik alanlar, su çeşmesi ve piknik masaları bulunur.',
    venueType: 'playground', ageMin: 0, ageMax: 12, lat: 41.0789, lng: 29.0501,
    address: 'Sarıyer, İstanbul', district: 'Sarıyer',
    location: ISTANBUL, priceRange: 'free',
    indoor: false, outdoor: true, parking: true, babyChanging: false, accessible: true,
    hours: HOURS.standard,
  },
  {
    id: seedId(104),
    name: 'Moda Sahil Çocuk Parkı',
    description:
      'Deniz kenarında kauçuk zeminli oyun parkı. Salıncaklar, kaydıraklar ve bisiklet yolu hemen yanında.',
    venueType: 'playground', ageMin: 1, ageMax: 10, lat: 40.9805, lng: 29.0262,
    address: 'Moda Sahili, Kadıköy, İstanbul', district: 'Kadıköy',
    location: ISTANBUL, priceRange: 'free',
    indoor: false, outdoor: true, parking: false, babyChanging: false, accessible: true,
    hours: HOURS.park,
  },
  {
    id: seedId(105),
    name: 'Kuzguncuk Masal Kitaplığı',
    description:
      'Çocuklara özel mahalle kütüphanesi. Cumartesi sabahları masal saati ve resimli kitap köşesi.',
    venueType: 'library', ageMin: 0, ageMax: 12, lat: 41.0365, lng: 29.0315,
    address: 'Kuzguncuk, Üsküdar, İstanbul', district: 'Üsküdar',
    location: ISTANBUL, priceRange: 'free',
    indoor: true, outdoor: false, parking: false, babyChanging: true, accessible: false,
    hours: HOURS.library,
  },
  {
    id: seedId(106),
    name: 'Zıpzıp Macera Merkezi',
    description:
      'Trambolin, top havuzu ve tırmanma duvarı olan kapalı oyun merkezi. 0-3 yaş için ayrı bebek alanı.',
    venueType: 'indoor_play', ageMin: 1, ageMax: 12, lat: 40.9923, lng: 29.1244,
    address: 'Ataşehir, İstanbul', district: 'Ataşehir',
    location: ISTANBUL, priceRange: 'medium',
    indoor: true, outdoor: false, parking: true, babyChanging: true, accessible: true,
    hours: HOURS.indoorPlay,
  },
  {
    id: seedId(107),
    name: 'Boğaz Aile Restoranı',
    description:
      'Boğaz manzaralı restoran; çocuk menüsü, mama sandalyesi ve gözetmenli küçük oyun odası var.',
    venueType: 'restaurant', ageMin: 0, ageMax: 14, lat: 41.077, lng: 29.0435,
    address: 'Bebek, Beşiktaş, İstanbul', district: 'Beşiktaş',
    location: ISTANBUL, priceRange: 'high',
    indoor: true, outdoor: true, parking: true, babyChanging: true, accessible: true,
    hours: HOURS.restaurant,
  },
  {
    id: seedId(108),
    name: 'Orman Kenarı Piknik Alanı',
    description:
      'Ağaçlık piknik alanı; mangal yerleri, geniş çimenlik ve kısa yürüyüş parkurları. Otopark ücretlidir.',
    venueType: 'park', ageMin: 0, ageMax: 18, lat: 41.1766, lng: 28.9862,
    address: 'Bahçeköy, Sarıyer, İstanbul', district: 'Sarıyer',
    location: ISTANBUL, priceRange: 'low',
    indoor: false, outdoor: true, parking: true, babyChanging: false, accessible: false,
    hours: HOURS.park,
  },
  {
    id: seedId(109),
    name: 'Denizyıldızı Su Parkı',
    description:
      'Küçükler için sığ havuzlu ve mini kaydıraklı su parkı. Can kurtaranlar tüm havuzlarda görevli.',
    venueType: 'aquapark', ageMin: 3, ageMax: 16, lat: 40.985, lng: 28.64,
    address: 'Beylikdüzü, İstanbul', district: 'Beylikdüzü',
    location: ISTANBUL, priceRange: 'high',
    indoor: false, outdoor: true, parking: true, babyChanging: true, accessible: false,
    hours: HOURS.aquapark, verified: false,
  },
  {
    id: seedId(110),
    name: 'Minik Çiftlik Küçükçekmece',
    description:
      'Keçi, tavşan ve midilliyle tanışılabilen eğitim çiftliği. Hafta sonu yemleme etkinlikleri yapılır.',
    venueType: 'zoo', ageMin: 2, ageMax: 12, lat: 41.001, lng: 28.779,
    address: 'Küçükçekmece, İstanbul', district: 'Küçükçekmece',
    location: ISTANBUL, priceRange: 'medium',
    indoor: false, outdoor: true, parking: true, babyChanging: false, accessible: true,
    hours: HOURS.zoo,
  },

  // ── Ankara ───────────────────────────────────────────
  {
    id: seedId(111),
    name: 'Kuğulu Bahçe Oyun Alanı',
    description:
      'Çankaya’nın merkezinde gölgeli, çitle çevrili oyun alanı. Banklar ve yakında kafeler var.',
    venueType: 'playground', ageMin: 0, ageMax: 10, lat: 39.9027, lng: 32.8614,
    address: 'Çankaya, Ankara', district: 'Çankaya',
    location: ANKARA, priceRange: 'free',
    indoor: false, outdoor: true, parking: false, babyChanging: false, accessible: true,
    hours: HOURS.park,
  },
  {
    id: seedId(112),
    name: 'Bilim Kâşifleri Atölyesi',
    description:
      'Deney masaları, planetaryum gösterisi ve robotik atölyeleriyle uygulamalı bilim merkezi.',
    venueType: 'museum', ageMin: 5, ageMax: 14, lat: 39.918, lng: 32.854,
    address: 'Kızılay, Çankaya, Ankara', district: 'Çankaya',
    location: ANKARA, priceRange: 'low',
    indoor: true, outdoor: false, parking: false, babyChanging: true, accessible: true,
    hours: HOURS.museum,
  },
  {
    id: seedId(113),
    name: 'Gökkuşağı Oyun Evi',
    description:
      'Rol yapma köşeleri, yumuşak oyun parkuru ve doğum günü salonu olan kapalı oyun evi.',
    venueType: 'indoor_play', ageMin: 1, ageMax: 8, lat: 39.88, lng: 32.69,
    address: 'Çayyolu, Çankaya, Ankara', district: 'Çankaya',
    location: ANKARA, priceRange: 'medium',
    indoor: true, outdoor: false, parking: true, babyChanging: true, accessible: true,
    hours: HOURS.indoorPlay,
  },
  {
    id: seedId(114),
    name: 'Göl Kenarı Aile Parkı',
    description:
      'Göl çevresinde bisiklet ve yürüyüş yolu, piknik alanları ve küçük bir oyun parkı.',
    venueType: 'park', ageMin: 0, ageMax: 18, lat: 39.827, lng: 32.832,
    address: 'Gölbaşı, Ankara', district: 'Gölbaşı',
    location: ANKARA, priceRange: 'free',
    indoor: false, outdoor: true, parking: true, babyChanging: false, accessible: false,
    hours: HOURS.park,
  },
  {
    id: seedId(115),
    name: 'Kitap Kurdu Çocuk Kütüphanesi',
    description:
      'Yaş gruplarına göre ayrılmış okuma köşeleri ve hafta içi ödev destek saatleri.',
    venueType: 'library', ageMin: 3, ageMax: 14, lat: 39.9208, lng: 32.8541,
    address: 'Kızılay, Çankaya, Ankara', district: 'Çankaya',
    location: ANKARA, priceRange: 'free',
    indoor: true, outdoor: false, parking: false, babyChanging: true, accessible: true,
    hours: HOURS.library,
  },
  {
    id: seedId(116),
    name: 'Çiftlik Evi Aile Mutfağı',
    description:
      'Bahçeli ev yemekleri restoranı; çocuk porsiyonları ve bahçede kum havuzu bulunur.',
    venueType: 'restaurant', ageMin: 0, ageMax: 12, lat: 39.895, lng: 32.71,
    address: 'Ümitköy, Çankaya, Ankara', district: 'Çankaya',
    location: ANKARA, priceRange: 'medium',
    indoor: true, outdoor: true, parking: true, babyChanging: true, accessible: true,
    hours: HOURS.restaurant,
  },
  {
    id: seedId(117),
    name: 'Minik Patiler Hayvan Köyü',
    description:
      'Çiftlik hayvanları ve kuşlarla küçük ölçekli hayvan köyü. Hafta sonu sevgi saatleri yapılır.',
    venueType: 'zoo', ageMin: 2, ageMax: 12, lat: 39.95, lng: 32.67,
    address: 'Etimesgut, Ankara', district: 'Etimesgut',
    location: ANKARA, priceRange: 'low',
    indoor: false, outdoor: true, parking: true, babyChanging: false, accessible: true,
    hours: HOURS.zoo, verified: false,
  },
  {
    id: seedId(118),
    name: 'Kahve & Masal',
    description:
      'Ebeveynler için kahve, çocuklar için boyama masası ve kitap rafı olan sakin mahalle kafesi.',
    venueType: 'cafe', ageMin: 0, ageMax: 8, lat: 39.923, lng: 32.824,
    address: 'Bahçelievler, Çankaya, Ankara', district: 'Çankaya',
    location: ANKARA, priceRange: 'low',
    indoor: true, outdoor: false, parking: false, babyChanging: true, accessible: false,
    hours: HOURS.cafe,
  },

  // ── Izmir ────────────────────────────────────────────
  {
    id: seedId(119),
    name: 'Kordon Çocuk Parkı',
    description:
      'Kordon boyunda deniz manzaralı oyun parkı. Akşamüstü serinliğinde en kalabalık saatlerini yaşar.',
    venueType: 'playground', ageMin: 1, ageMax: 10, lat: 38.437, lng: 27.142,
    address: 'Alsancak, Konak, İzmir', district: 'Konak',
    location: IZMIR, priceRange: 'free',
    indoor: false, outdoor: true, parking: false, babyChanging: false, accessible: true,
    hours: HOURS.park,
  },
  {
    id: seedId(120),
    name: 'Ege Deniz Bilim Müzesi',
    description:
      'Akvaryumlar, dokunma havuzu ve deniz canlıları üzerine interaktif sergiler.',
    venueType: 'museum', ageMin: 3, ageMax: 14, lat: 38.4189, lng: 27.1287,
    address: 'Konak, İzmir', district: 'Konak',
    location: IZMIR, priceRange: 'low',
    indoor: true, outdoor: false, parking: false, babyChanging: true, accessible: true,
    hours: HOURS.museum,
  },
  {
    id: seedId(121),
    name: 'Bornova Macera Adası',
    description:
      'Çok katlı yumuşak oyun parkuru, mini go-kart pisti ve ebeveyn dinlenme alanı.',
    venueType: 'indoor_play', ageMin: 2, ageMax: 12, lat: 38.462, lng: 27.217,
    address: 'Bornova, İzmir', district: 'Bornova',
    location: IZMIR, priceRange: 'medium',
    indoor: true, outdoor: false, parking: true, babyChanging: true, accessible: true,
    hours: HOURS.indoorPlay,
  },
  {
    id: seedId(122),
    name: 'Lale Bahçesi Aile Parkı',
    description:
      'Şehrin ortasında geniş çimenlik, gölet ve bisiklet alanı olan aile parkı.',
    venueType: 'park', ageMin: 0, ageMax: 18, lat: 38.43, lng: 27.145,
    address: 'Konak, İzmir', district: 'Konak',
    location: IZMIR, priceRange: 'free',
    indoor: false, outdoor: true, parking: false, babyChanging: false, accessible: true,
    hours: HOURS.park,
  },
  {
    id: seedId(123),
    name: 'Sahil Kumsal Kafe',
    description:
      'Sahil yolunda bahçeli kafe; kum havuzu ve çocuklar için smoothie menüsü var.',
    venueType: 'cafe', ageMin: 0, ageMax: 10, lat: 38.46, lng: 27.11,
    address: 'Karşıyaka, İzmir', district: 'Karşıyaka',
    location: IZMIR, priceRange: 'medium',
    indoor: true, outdoor: true, parking: false, babyChanging: true, accessible: true,
    hours: HOURS.cafe,
  },
  {
    id: seedId(124),
    name: 'Zeytin Ağacı Aile Restoranı',
    description:
      'Zeytinlik içinde Ege mutfağı; geniş bahçe, salıncaklar ve çocuk menüsü sunar.',
    venueType: 'restaurant', ageMin: 0, ageMax: 14, lat: 38.323, lng: 26.765,
    address: 'Urla, İzmir', district: 'Urla',
    location: IZMIR, priceRange: 'medium',
    indoor: true, outdoor: true, parking: true, babyChanging: false, accessible: false,
    hours: HOURS.restaurant,
  },
  {
    id: seedId(125),
    name: 'Dalga Su Parkı Çeşme',
    description:
      'Dalga havuzu, tembel nehir ve 1,2 m boy altı çocuklar için ayrı minik havuz.',
    venueType: 'aquapark', ageMin: 3, ageMax: 18, lat: 38.324, lng: 26.306,
    address: 'Çeşme, İzmir', district: 'Çeşme',
    location: IZMIR, priceRange: 'high',
    indoor: false, outdoor: true, parking: true, babyChanging: true, accessible: false,
    hours: HOURS.aquapark,
  },
  {
    id: seedId(126),
    name: 'Doğal Yaşam Minik Çiftlik',
    description:
      'Kuş gözlem noktası ve çiftlik hayvanlarıyla küçük doğa çiftliği. Okul gruplarına rehberli tur.',
    venueType: 'zoo', ageMin: 2, ageMax: 14, lat: 38.495, lng: 27.06,
    address: 'Çiğli, İzmir', district: 'Çiğli',
    location: IZMIR, priceRange: 'low',
    indoor: false, outdoor: true, parking: true, babyChanging: false, accessible: true,
    hours: HOURS.zoo,
  },

  // ── London ───────────────────────────────────────────
  {
    id: seedId(127),
    name: 'Little Explorers Discovery Centre',
    description:
      'Hands-on science galleries for under-12s with a dedicated toddler zone and weekend workshops.',
    venueType: 'museum', ageMin: 0, ageMax: 12, lat: 51.4967, lng: -0.1764,
    address: 'Exhibition Road, South Kensington, London', district: 'South Kensington',
    location: LONDON, priceRange: 'free',
    indoor: true, outdoor: false, parking: false, babyChanging: true, accessible: true,
    hours: HOURS.museum,
  },
  {
    id: seedId(128),
    name: 'Primrose Hill Adventure Playground',
    description:
      'Fenced playground with rope bridges, a sandpit and separate equipment for under-5s.',
    venueType: 'playground', ageMin: 1, ageMax: 12, lat: 51.539, lng: -0.16,
    address: 'Primrose Hill, Camden, London', district: 'Camden',
    location: LONDON, priceRange: 'free',
    indoor: false, outdoor: true, parking: false, babyChanging: false, accessible: true,
    hours: HOURS.park,
  },
  {
    id: seedId(129),
    name: 'The Jumping Bean Soft Play',
    description:
      'Three-level soft play frame, baby area and a café overlooking the play floor.',
    venueType: 'indoor_play', ageMin: 0, ageMax: 10, lat: 51.462, lng: -0.138,
    address: 'Clapham, London', district: 'Clapham',
    location: LONDON, priceRange: 'medium',
    indoor: true, outdoor: false, parking: false, babyChanging: true, accessible: true,
    hours: HOURS.indoorPlay,
  },
  {
    id: seedId(130),
    name: 'Riverside Family Kitchen',
    description:
      'Thames-side restaurant with a kids-eat-free weekday lunch, high chairs and crayons on every table.',
    venueType: 'restaurant', ageMin: 0, ageMax: 14, lat: 51.507, lng: -0.116,
    address: 'South Bank, London', district: 'South Bank',
    location: LONDON, priceRange: 'medium',
    indoor: true, outdoor: true, parking: false, babyChanging: true, accessible: true,
    hours: HOURS.restaurant,
  },
  {
    id: seedId(131),
    name: "Story Corner Children's Library",
    description:
      'Bright reading rooms, Saturday rhyme time and a summer reading challenge for school-age kids.',
    venueType: 'library', ageMin: 0, ageMax: 14, lat: 51.538, lng: -0.103,
    address: 'Upper Street, Islington, London', district: 'Islington',
    location: LONDON, priceRange: 'free',
    indoor: true, outdoor: false, parking: false, babyChanging: true, accessible: true,
    hours: HOURS.library,
  },
  {
    id: seedId(132),
    name: 'Bluebell Wood Park',
    description:
      'Woodland trails, a natural play area with logs and boulders, and open meadows for picnics.',
    venueType: 'park', ageMin: 0, ageMax: 18, lat: 51.56, lng: -0.165,
    address: 'Hampstead, London', district: 'Hampstead',
    location: LONDON, priceRange: 'free',
    indoor: false, outdoor: true, parking: false, babyChanging: false, accessible: false,
    hours: HOURS.park,
  },
  {
    id: seedId(133),
    name: 'Muddy Boots City Farm',
    description:
      'Community farm with goats, pigs and chickens; free entry and pony rides on weekends.',
    venueType: 'zoo', ageMin: 1, ageMax: 12, lat: 51.545, lng: -0.055,
    address: 'Hackney, London', district: 'Hackney',
    location: LONDON, priceRange: 'free',
    indoor: false, outdoor: true, parking: false, babyChanging: true, accessible: true,
    hours: HOURS.zoo,
  },
  {
    id: seedId(134),
    name: 'Crumbs & Crayons Café',
    description:
      'Neighbourhood café with a play corner, buggy parking and a babyccino on the menu.',
    venueType: 'cafe', ageMin: 0, ageMax: 6, lat: 51.481, lng: -0.009,
    address: 'Greenwich, London', district: 'Greenwich',
    location: LONDON, priceRange: 'low',
    indoor: true, outdoor: false, parking: false, babyChanging: true, accessible: true,
    hours: HOURS.cafe, verified: false,
  },

  // ── Berlin ───────────────────────────────────────────
  {
    id: seedId(135),
    name: 'Kinderwelt Entdeckermuseum',
    description:
      'Mitmach-Museum mit Experimentierstationen, Bauecke und Ferienworkshops für Kinder.',
    venueType: 'museum', ageMin: 3, ageMax: 12, lat: 52.52, lng: 13.401,
    address: 'Mitte, Berlin', district: 'Mitte',
    location: BERLIN, priceRange: 'low',
    indoor: true, outdoor: false, parking: false, babyChanging: true, accessible: true,
    hours: HOURS.museum,
  },
  {
    id: seedId(136),
    name: 'Spielplatz am Seeufer',
    description:
      'Großer Wasserspielplatz mit Matschanlage, Kletterturm und schattigen Sitzplätzen.',
    venueType: 'playground', ageMin: 1, ageMax: 12, lat: 52.5145, lng: 13.35,
    address: 'Tiergarten, Berlin', district: 'Tiergarten',
    location: BERLIN, priceRange: 'free',
    indoor: false, outdoor: true, parking: false, babyChanging: false, accessible: true,
    hours: HOURS.park,
  },
  {
    id: seedId(137),
    name: 'Kletterwald Indoor-Spielhalle',
    description:
      'Indoor-Spielhalle mit Kletterlandschaft, Trampolinen und Kleinkindbereich.',
    venueType: 'indoor_play', ageMin: 1, ageMax: 12, lat: 52.539, lng: 13.424,
    address: 'Prenzlauer Berg, Berlin', district: 'Prenzlauer Berg',
    location: BERLIN, priceRange: 'medium',
    indoor: true, outdoor: false, parking: true, babyChanging: true, accessible: true,
    hours: HOURS.indoorPlay,
  },
  {
    id: seedId(138),
    name: 'Spreeblick Familienrestaurant',
    description:
      'Familienrestaurant an der Spree mit Kinderkarte, Spielecke und Terrasse.',
    venueType: 'restaurant', ageMin: 0, ageMax: 14, lat: 52.505, lng: 13.44,
    address: 'Friedrichshain, Berlin', district: 'Friedrichshain',
    location: BERLIN, priceRange: 'medium',
    indoor: true, outdoor: true, parking: false, babyChanging: true, accessible: true,
    hours: HOURS.restaurant,
  },
  {
    id: seedId(139),
    name: 'Lesehöhle Kinderbibliothek',
    description:
      'Kinderbibliothek mit Vorlesestunden, Bilderbuchkino und mehrsprachigen Büchern.',
    venueType: 'library', ageMin: 0, ageMax: 12, lat: 52.499, lng: 13.403,
    address: 'Kreuzberg, Berlin', district: 'Kreuzberg',
    location: BERLIN, priceRange: 'free',
    indoor: true, outdoor: false, parking: false, babyChanging: true, accessible: true,
    hours: HOURS.library,
  },
  {
    id: seedId(140),
    name: 'Volkspark Wiesen-Spielpark',
    description:
      'Weitläufiger Park mit Liegewiesen, Rodelhügel im Winter und mehreren Spielplätzen.',
    venueType: 'park', ageMin: 0, ageMax: 18, lat: 52.528, lng: 13.434,
    address: 'Friedrichshain, Berlin', district: 'Friedrichshain',
    location: BERLIN, priceRange: 'free',
    indoor: false, outdoor: true, parking: false, babyChanging: false, accessible: true,
    hours: HOURS.park,
  },
  {
    id: seedId(141),
    name: 'Kinderbauernhof Kleine Wiese',
    description:
      'Kinderbauernhof mit Ziegen, Schafen und Kaninchen; Kinder dürfen beim Füttern helfen.',
    venueType: 'zoo', ageMin: 2, ageMax: 12, lat: 52.57, lng: 13.41,
    address: 'Pankow, Berlin', district: 'Pankow',
    location: BERLIN, priceRange: 'free',
    indoor: false, outdoor: true, parking: false, babyChanging: false, accessible: true,
    hours: HOURS.zoo,
  },
  {
    id: seedId(142),
    name: 'Kaffee Krümel',
    description:
      'Familiencafé mit Spielzimmer, Kinderwagenstellplatz und hausgemachtem Kuchen.',
    venueType: 'cafe', ageMin: 0, ageMax: 6, lat: 52.488, lng: 13.35,
    address: 'Schöneberg, Berlin', district: 'Schöneberg',
    location: BERLIN, priceRange: 'low',
    indoor: true, outdoor: false, parking: false, babyChanging: true, accessible: false,
    hours: HOURS.cafe,
  },
  {
    id: seedId(143),
    name: 'Wellenbad Kinderparadies',
    description:
      'Hallenbad mit Wellenbecken, Kinderrutschen und beheiztem Planschbecken für Kleinkinder.',
    venueType: 'aquapark', ageMin: 0, ageMax: 16, lat: 52.535, lng: 13.2,
    address: 'Spandau, Berlin', district: 'Spandau',
    location: BERLIN, priceRange: 'high',
    indoor: true, outdoor: false, parking: true, babyChanging: true, accessible: true,
    hours: HOURS.aquapark, verified: false,
  },
];

const PARENTS = [
  { id: seedId(11), email: 'elif@kidspot.dev', name: 'Elif K.', locale: 'tr' },
  { id: seedId(12), email: 'mehmet@kidspot.dev', name: 'Mehmet A.', locale: 'tr' },
  { id: seedId(13), email: 'zeynep@kidspot.dev', name: 'Zeynep T.', locale: 'tr' },
  { id: seedId(14), email: 'sarah@kidspot.dev', name: 'Sarah J.', locale: 'en' },
  { id: seedId(15), email: 'lukas@kidspot.dev', name: 'Lukas M.', locale: 'de' },
];

/**
 * Demo accounts that can actually sign in: a Supabase auth user (confirmed,
 * password below) is created with the SAME id as the `users` row. LOCAL TEST
 * VALUES ONLY (documented in README "Local demo accounts"); they meet the
 * password policy (8+ chars, upper, lower, digit).
 */
const DEMO_LOGINS = [
  { id: PARENTS[0].id, email: PARENTS[0].email, password: 'KidSpotParent1' },
  { id: ADMIN_ID, email: 'admin@kidspot.dev', password: 'KidSpotAdmin1' },
];

/**
 * Creates (or resets) the DEMO_LOGINS auth users through the Supabase admin
 * API. Idempotent: an existing user with the id gets the documented email /
 * password again and stays confirmed. Skipped with a warning when Supabase is
 * not configured or not local (see demoAuthTarget).
 */
async function seedDemoAuthUsers(argv: string[]): Promise<void> {
  const target = demoAuthTarget(process.env, argv);
  if (!target.ok) {
    console.warn(`Demo sign-in accounts skipped: ${target.reason}.`);
    return;
  }
  const supabase = createClient(target.url, target.serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  for (const login of DEMO_LOGINS) {
    const attributes = { email: login.email, password: login.password, email_confirm: true };
    const existing = await supabase.auth.admin.getUserById(login.id);
    if (existing.error && existing.error.status !== 404) {
      throw new Error(`Supabase lookup of ${login.email} failed: ${existing.error.message}`);
    }
    const { error } = existing.data.user
      ? await supabase.auth.admin.updateUserById(login.id, attributes)
      : await supabase.auth.admin.createUser({ id: login.id, ...attributes });
    if (error) {
      // e.g. the email is already registered to an auth user with a different id.
      throw new Error(`Could not create/update Supabase auth user ${login.email}: ${error.message}`);
    }
  }
  console.log(`Demo sign-in accounts ready: ${DEMO_LOGINS.map((l) => l.email).join(', ')}.`);
}

interface SeedReview {
  venue: number;
  parent: number; // index into PARENTS
  overall: number;
  cleanliness?: number;
  fun?: number;
  safety?: number;
  comment: string;
  daysAgo: number;
}

const REVIEWS: SeedReview[] = [
  { venue: 101, parent: 0, overall: 5, cleanliness: 5, fun: 4, safety: 5, daysAgo: 12,
    comment: 'Bahçesi çok keyifli, bebek bakım odası tertemizdi. Kahveler de güzel.' },
  { venue: 101, parent: 1, overall: 4, cleanliness: 4, fun: 4, safety: 4, daysAgo: 40,
    comment: 'Hafta sonu biraz kalabalık ama çocuklar oyun alanından çıkmak istemedi.' },
  { venue: 102, parent: 2, overall: 5, fun: 5, daysAgo: 20,
    comment: 'Atölyeye katıldık, 7 yaşındaki oğlum hâlâ deneylerden bahsediyor.' },
  { venue: 103, parent: 0, overall: 4, cleanliness: 3, fun: 5, safety: 4, daysAgo: 65,
    comment: 'Ücretsiz olması harika, gölgelik var ama kum alanı biraz bakımsız.' },
  { venue: 106, parent: 1, overall: 4, fun: 5, safety: 4, daysAgo: 8,
    comment: 'Trambolinler çok eğlenceli, bebek alanı ayrı olduğu için içimiz rahattı.' },
  { venue: 107, parent: 2, overall: 3, cleanliness: 4, daysAgo: 95,
    comment: 'Manzara muhteşem fakat fiyatlar yüksek, çocuk menüsü de çok sınırlı.' },
  { venue: 110, parent: 0, overall: 5, fun: 5, safety: 5, daysAgo: 30,
    comment: 'Keçileri beslemek kızımın en sevdiği aktivite oldu, görevliler çok ilgili.' },
  { venue: 112, parent: 1, overall: 5, fun: 5, daysAgo: 15,
    comment: 'Planetaryum gösterisi 10 yaş için ideal, robotik atölyesine tekrar geleceğiz.' },
  { venue: 113, parent: 2, overall: 4, cleanliness: 5, fun: 4, daysAgo: 50,
    comment: 'Doğum gününü burada kutladık, organizasyon gayet düzenliydi.' },
  { venue: 116, parent: 0, overall: 4, cleanliness: 4, fun: 3, daysAgo: 70,
    comment: 'Yemekler ev yapımı tadında, kum havuzu küçükler için güzel bir ek.' },
  { venue: 119, parent: 1, overall: 5, safety: 4, daysAgo: 5,
    comment: 'Akşamüstü deniz havasında çocukları oynatmak için en güzel yer.' },
  { venue: 120, parent: 2, overall: 4, fun: 5, daysAgo: 33,
    comment: 'Dokunma havuzu çocukların favorisi oldu, pazartesi kapalı olduğunu unutmayın.' },
  { venue: 121, parent: 0, overall: 3, cleanliness: 3, fun: 4, daysAgo: 120,
    comment: 'Eğlenceli ama havalandırma yetersizdi, hafta sonu öğleden sonra çok sıcak.' },
  { venue: 125, parent: 1, overall: 5, safety: 5, daysAgo: 100,
    comment: 'Minik havuz bölümü 4 yaşındaki kızım için çok güvenliydi, cankurtaranlar dikkatli.' },
  { venue: 127, parent: 3, overall: 5, fun: 5, daysAgo: 9,
    comment: 'Brilliant toddler zone and completely free. Go early on weekends to avoid queues.' },
  { venue: 128, parent: 3, overall: 4, safety: 5, daysAgo: 45,
    comment: 'Fully fenced which is a relief with a runner. Sandpit gets busy after school.' },
  { venue: 129, parent: 3, overall: 4, cleanliness: 4, fun: 5, daysAgo: 22,
    comment: 'Kids loved the big frame, coffee was decent. Book ahead for weekend sessions.' },
  { venue: 131, parent: 3, overall: 5, daysAgo: 60,
    comment: 'Rhyme time is lovely and the staff know every child by name. Highly recommend.' },
  { venue: 133, parent: 3, overall: 5, fun: 5, safety: 4, daysAgo: 80,
    comment: 'Free, friendly and the pony rides made our Saturday. Wear wellies after rain.' },
  { venue: 135, parent: 4, overall: 5, fun: 5, daysAgo: 14,
    comment: 'Tolle Experimentierstationen, unser Sohn (8) wollte gar nicht mehr nach Hause.' },
  { venue: 136, parent: 4, overall: 4, cleanliness: 3, fun: 5, daysAgo: 55,
    comment: 'Der Wasserspielplatz ist im Sommer genial, Wechselkleidung unbedingt mitnehmen.' },
  { venue: 137, parent: 4, overall: 4, cleanliness: 4, fun: 4, daysAgo: 28,
    comment: 'Gute Kletterlandschaft, an Regentagen allerdings sehr voll und laut.' },
  { venue: 139, parent: 4, overall: 5, daysAgo: 90,
    comment: 'Das Bilderbuchkino ist wunderbar und es gibt viele Bücher auf Türkisch und Englisch.' },
  { venue: 142, parent: 4, overall: 4, cleanliness: 5, daysAgo: 36,
    comment: 'Gemütliches Café, das Spielzimmer ist klein aber sauber. Der Kuchen ist super.' },
  { venue: 101, parent: 3, overall: 5, cleanliness: 5, daysAgo: 150,
    comment: 'Visited on holiday in Istanbul, staff were so welcoming to our toddler.' },
];

async function main(): Promise<void> {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('DATABASE_URL is not set.');
  }

  // Throws before connecting when the target is production / a non-local host.
  const { remote } = assertSeedAllowed(process.env, process.argv.slice(2));
  const withDemoUsers = demoUsersEnabled(process.env, remote);
  if (remote) {
    console.warn('Seeding a REMOTE database (--allow-remote). Demo users: ' + (withDemoUsers ? 'ON' : 'off'));
  }

  const client = new Client({ connectionString, ssl: databaseSslConfig(process.env) });
  await client.connect();

  try {
    await client.query('BEGIN');

    // Demo accounts (and the reviews that need them) only with SEED_DEMO_USERS;
    // without them venues are seeded ownerless (owner_user_id is nullable).
    if (withDemoUsers) {
      await client.query(
        `INSERT INTO users (id, email, display_name, role, locale, age_verified)
         VALUES ($1, $2, $3, 'venue_owner', 'tr', TRUE)
         ON CONFLICT (id) DO NOTHING`,
        [OWNER_ID, 'owner@kidspot.dev', 'Demo Venue Owner'],
      );

      await client.query(
        `INSERT INTO users (id, email, display_name, role, locale, age_verified)
         VALUES ($1, $2, $3, 'admin', 'tr', TRUE)
         ON CONFLICT (id) DO NOTHING`,
        [ADMIN_ID, 'admin@kidspot.dev', 'Demo Admin'],
      );

      for (const parent of PARENTS) {
        await client.query(
          `INSERT INTO users (id, email, display_name, role, locale, age_verified)
           VALUES ($1, $2, $3, 'parent', $4, TRUE)
           ON CONFLICT (id) DO NOTHING`,
          [parent.id, parent.email, parent.name, parent.locale],
        );
      }
    }

    for (const venue of VENUES) {
      await client.query(
        `INSERT INTO venues (
           id, owner_user_id, name, description, venue_type, age_min, age_max,
           location, address, city, country, timezone, price_range,
           has_parking, has_baby_changing, is_accessible, is_indoor, is_outdoor,
           status, verified, district
         ) VALUES (
           $1, $2, $3, $4, $5, $6, $7,
           ST_SetSRID(ST_MakePoint($9, $8), 4326)::geography,
           $10, $11, $12, $13, $14,
           $15, $16, $17, $18, $19,
           'published', $20, $21
         )
         ON CONFLICT (id) DO UPDATE SET
           city = CASE
                    WHEN kidspot_slugify(venues.city) = kidspot_slugify(EXCLUDED.city)
                    THEN EXCLUDED.city
                    ELSE venues.city
                  END,
           district = coalesce(venues.district, EXCLUDED.district)
         WHERE venues.district IS NULL
            OR (venues.city IS DISTINCT FROM EXCLUDED.city
                AND kidspot_slugify(venues.city) = kidspot_slugify(EXCLUDED.city))`,
        [
          venue.id,
          withDemoUsers ? OWNER_ID : null,
          venue.name,
          venue.description,
          venue.venueType,
          venue.ageMin,
          venue.ageMax,
          venue.lat,
          venue.lng,
          venue.address,
          venue.location.city,
          venue.location.country,
          venue.location.timezone,
          venue.priceRange,
          venue.parking,
          venue.babyChanging,
          venue.accessible,
          venue.indoor,
          venue.outdoor,
          venue.verified ?? true,
          venue.district,
        ],
      );

      for (let day = 0; day <= 6; day += 1) {
        const window = venue.hours[day];
        await client.query(
          `INSERT INTO venue_hours (venue_id, day_of_week, opens_at, closes_at, is_closed)
           VALUES ($1, $2, $3, $4, $5)
           ON CONFLICT (venue_id, day_of_week) DO NOTHING`,
          [venue.id, day, window?.[0] ?? null, window?.[1] ?? null, window === null],
        );
      }
    }

    for (const [index, review] of withDemoUsers ? REVIEWS.entries() : []) {
      // No conflict target: skips both an existing id and the
      // one-review-per-user-per-venue-per-month constraint.
      await client.query(
        `INSERT INTO reviews (
           id, venue_id, user_id, overall_rating, cleanliness_rating, fun_rating,
           safety_rating, comment, visit_date, review_month, created_at, updated_at
         ) VALUES (
           $1, $2, $3, $4, $5, $6, $7, $8,
           (now() - make_interval(days => $9 + 2))::date,
           date_trunc('month', now() - make_interval(days => $9))::date,
           now() - make_interval(days => $9),
           now() - make_interval(days => $9)
         )
         ON CONFLICT DO NOTHING`,
        [
          seedId(1001 + index),
          seedId(review.venue),
          PARENTS[review.parent].id,
          review.overall,
          review.cleanliness ?? null,
          review.fun ?? null,
          review.safety ?? null,
          review.comment,
          review.daysAgo,
        ],
      );
    }

    await client.query('COMMIT');
    console.log(
      withDemoUsers
        ? `Seeded ${VENUES.length} venues, ${PARENTS.length} parents and ${REVIEWS.length} reviews ` +
            `(owner ${OWNER_ID}).`
        : `Seeded ${VENUES.length} venues without demo users or reviews (SEED_DEMO_USERS off).`,
    );
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    await client.end();
  }

  // After the commit: the auth users point at existing `users` rows (same id).
  if (withDemoUsers) {
    await seedDemoAuthUsers(process.argv.slice(2));
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
