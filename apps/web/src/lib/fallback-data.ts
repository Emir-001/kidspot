/**
 * Local sample data used when the KidSpot API is unreachable, so the site can
 * be browsed (and statically generated) without a backend.
 *
 * Every venue here is FICTIONAL: names, phone numbers and reviews are made up.
 * Coordinates point at real districts only so the map looks plausible.
 * Shapes match `WebVenueDetail`, `Review` and `City` exactly.
 */
import { ageRangeOverlaps } from './venue-meta';
import { distanceMeters } from './geo';
import { isOpenAt } from './opening-hours';
import { averageOf, categoryRatingsFromReviews } from './ratings';
import { searchKey } from './text';
import { NEARBY_RADIUS_METERS, type VenueFilters } from './filters';
import type {
  CategoryRatings,
  City,
  OpeningHours,
  Paginated,
  Review,
  WebVenueDetail,
  WebVenueSummary,
} from './types';

// ---------------------------------------------------------------------------
// Cities
// ---------------------------------------------------------------------------

const CITY_BASE: Omit<City, 'venueCount'>[] = [
  { slug: 'istanbul', name: 'İstanbul', country: 'TR', lat: 41.0082, lng: 28.9784 },
  { slug: 'ankara', name: 'Ankara', country: 'TR', lat: 39.9334, lng: 32.8597 },
  { slug: 'izmir', name: 'İzmir', country: 'TR', lat: 38.4237, lng: 27.1428 },
  { slug: 'antalya', name: 'Antalya', country: 'TR', lat: 36.8969, lng: 30.7133 },
  { slug: 'bursa', name: 'Bursa', country: 'TR', lat: 40.1885, lng: 29.061 },
];

// ---------------------------------------------------------------------------
// Opening hours presets
// ---------------------------------------------------------------------------

const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];

function slots(days: number[], opensAt: string, closesAt: string): OpeningHours[] {
  return days.map((dayOfWeek) => ({ dayOfWeek, opensAt, closesAt }));
}

const HOURS = {
  restaurant: slots(ALL_DAYS, '11:00', '23:00'),
  cafe: [...slots([1, 2, 3, 4, 5], '08:30', '20:00'), ...slots([0, 6], '09:00', '21:00')],
  museum: slots([0, 2, 3, 4, 5, 6], '10:00', '18:00'),
  park: slots(ALL_DAYS, '06:00', '23:00'),
  indoor: [...slots([1, 2, 3, 4], '10:00', '20:00'), ...slots([5, 6, 0], '10:00', '21:00')],
  aquapark: slots(ALL_DAYS, '10:00', '18:00'),
  zoo: slots(ALL_DAYS, '09:00', '17:30'),
  library: slots([1, 2, 3, 4, 5, 6], '09:00', '18:00'),
} satisfies Record<string, OpeningHours[]>;

// ---------------------------------------------------------------------------
// Venues
// ---------------------------------------------------------------------------

type SeedVenue = Omit<
  WebVenueDetail,
  | 'id'
  | 'country'
  | 'distanceMeters'
  | 'averageRating'
  | 'reviewCount'
  | 'isOpenNow'
  | 'photoUrl'
  | 'photos'
  | 'status'
  | 'categoryRatings'
  | 'city'
  | 'version'
  | 'canEdit'
> & { citySlug: string };

const SEED: SeedVenue[] = [
  // İstanbul -----------------------------------------------------------------
  {
    slug: 'pati-bahce-kafe-besiktas',
    name: 'Pati Bahçe Kafe',
    venueType: 'cafe',
    citySlug: 'istanbul',
    district: 'Beşiktaş',
    description:
      'Ağaçlıklı bahçesinde çitle çevrili küçük bir oyun alanı bulunan aile kafesi. Ebeveynler kahvesini içerken çocuklar göz önünde oynayabiliyor; içeride ayrıca sessiz bir masal köşesi var.',
    address: 'Ihlamurdere Cad. No: 12, Beşiktaş, İstanbul',
    phone: '+90 212 555 01 01',
    website: null,
    ageMin: 0,
    ageMax: 10,
    priceRange: 'medium',
    isIndoor: true,
    isOutdoor: true,
    lat: 41.0431,
    lng: 29.0094,
    verified: true,
    hasParking: false,
    hasWc: true,
    hasBabyChanging: true,
    isAccessible: true,
    openingHours: HOURS.cafe,
  },
  {
    slug: 'minik-kasifler-bilim-evi-fatih',
    name: 'Minik Kâşifler Bilim Evi',
    venueType: 'museum',
    citySlug: 'istanbul',
    district: 'Fatih',
    description:
      'Dokunmaya izin verilen deney masaları, su ve ışık istasyonlarıyla 3–12 yaş için tasarlanmış interaktif bilim evi. Hafta sonları rehberli küçük grup atölyeleri düzenleniyor.',
    address: 'Kalaycı Şevki Sok. No: 4, Fatih, İstanbul',
    phone: '+90 212 555 01 02',
    website: null,
    ageMin: 3,
    ageMax: 12,
    priceRange: 'low',
    isIndoor: true,
    isOutdoor: false,
    lat: 41.0105,
    lng: 28.97,
    verified: true,
    hasParking: true,
    hasWc: true,
    hasBabyChanging: true,
    isAccessible: true,
    openingHours: HOURS.museum,
  },
  {
    slug: 'yesil-vadi-oyun-parki-atasehir',
    name: 'Yeşil Vadi Oyun Parkı',
    venueType: 'playground',
    citySlug: 'istanbul',
    district: 'Ataşehir',
    description:
      'Yaş gruplarına göre ayrılmış iki oyun alanı, kauçuk zemin, gölgelikli banklar ve içme suyu çeşmesi bulunan ücretsiz mahalle parkı.',
    address: 'Yeşil Vadi Sok., Ataşehir, İstanbul',
    phone: null,
    website: null,
    ageMin: 0,
    ageMax: 12,
    priceRange: 'free',
    isIndoor: false,
    isOutdoor: true,
    lat: 40.9923,
    lng: 29.1244,
    verified: false,
    hasParking: false,
    hasWc: true,
    hasBabyChanging: false,
    isAccessible: true,
    openingHours: HOURS.park,
  },
  {
    slug: 'mavi-dalga-su-parki-beylikduzu',
    name: 'Mavi Dalga Su Parkı',
    venueType: 'aquapark',
    citySlug: 'istanbul',
    district: 'Beylikdüzü',
    description:
      'Sığ bebek havuzu, alçak kaydıraklar ve cankurtaran gözetiminde dalga havuzu olan aile odaklı su parkı. Gölgelik dinlenme alanları ve emzirme odası bulunuyor.',
    address: 'Sahil Yolu No: 88, Beylikdüzü, İstanbul',
    phone: '+90 212 555 01 04',
    website: null,
    ageMin: 2,
    ageMax: 12,
    priceRange: 'high',
    isIndoor: false,
    isOutdoor: true,
    lat: 41.0015,
    lng: 28.642,
    verified: true,
    hasParking: true,
    hasWc: true,
    hasBabyChanging: true,
    isAccessible: false,
    openingHours: HOURS.aquapark,
  },
  {
    slug: 'kuzguncuk-masal-kutuphanesi-uskudar',
    name: 'Kuzguncuk Masal Kütüphanesi',
    venueType: 'library',
    citySlug: 'istanbul',
    district: 'Üsküdar',
    description:
      'Minderli okuma köşeleri ve resimli kitap arşiviyle çocuklara ayrılmış mahalle kütüphanesi. Cumartesi sabahları ücretsiz masal saati yapılıyor.',
    address: 'İcadiye Cad. No: 21, Üsküdar, İstanbul',
    phone: '+90 216 555 01 05',
    website: null,
    ageMin: 2,
    ageMax: 12,
    priceRange: 'free',
    isIndoor: true,
    isOutdoor: false,
    lat: 41.0367,
    lng: 29.031,
    verified: true,
    hasParking: false,
    hasWc: true,
    hasBabyChanging: true,
    isAccessible: true,
    openingHours: HOURS.library,
  },
  {
    slug: 'tirtil-kapali-oyun-evi-kadikoy',
    name: 'Tırtıl Kapalı Oyun Evi',
    venueType: 'indoor_play',
    citySlug: 'istanbul',
    district: 'Kadıköy',
    description:
      'Yumuşak oyun blokları, top havuzu ve 0–3 yaş için ayrı bebek bölümü olan kapalı oyun evi. Girişte çorap zorunlu; ebeveynler için oturma alanı oyun alanını görecek şekilde konumlanmış.',
    address: 'Moda Cad. No: 140, Kadıköy, İstanbul',
    phone: '+90 216 555 01 06',
    website: null,
    ageMin: 1,
    ageMax: 8,
    priceRange: 'medium',
    isIndoor: true,
    isOutdoor: false,
    lat: 40.9906,
    lng: 29.0285,
    verified: false,
    hasParking: false,
    hasWc: true,
    hasBabyChanging: true,
    isAccessible: true,
    openingHours: HOURS.indoor,
  },
  {
    slug: 'sahil-sofrasi-aile-restorani-bakirkoy',
    name: 'Sahil Sofrası Aile Restoranı',
    venueType: 'restaurant',
    citySlug: 'istanbul',
    district: 'Bakırköy',
    description:
      'Deniz kenarında, çocuk menüsü ve mama sandalyesi sunan geniş aile restoranı. Bahçe tarafında gözetmenli küçük bir oyun köşesi bulunuyor.',
    address: 'Ataköy Sahil Yolu No: 7, Bakırköy, İstanbul',
    phone: '+90 212 555 01 07',
    website: null,
    ageMin: 0,
    ageMax: 12,
    priceRange: 'medium',
    isIndoor: true,
    isOutdoor: true,
    lat: 40.978,
    lng: 28.872,
    verified: true,
    hasParking: true,
    hasWc: true,
    hasBabyChanging: true,
    isAccessible: true,
    openingHours: HOURS.restaurant,
  },
  {
    slug: 'camlik-piknik-parki-sariyer',
    name: 'Çamlık Piknik Parkı',
    venueType: 'park',
    citySlug: 'istanbul',
    district: 'Sarıyer',
    description:
      'Çam ağaçları arasında yürüyüş yolları, piknik masaları ve ahşap oyun grubu olan geniş koru parkı. Hafta sonu sabahları daha sakin.',
    address: 'Bahçeköy Yolu, Sarıyer, İstanbul',
    phone: null,
    website: null,
    ageMin: 0,
    ageMax: 12,
    priceRange: 'free',
    isIndoor: false,
    isOutdoor: true,
    lat: 41.17,
    lng: 28.985,
    verified: false,
    hasParking: true,
    hasWc: true,
    hasBabyChanging: false,
    isAccessible: false,
    openingHours: HOURS.park,
  },
  // Ankara -------------------------------------------------------------------
  {
    slug: 'bag-evi-aile-mutfagi-cankaya',
    name: 'Bağ Evi Aile Mutfağı',
    venueType: 'restaurant',
    citySlug: 'ankara',
    district: 'Çankaya',
    description:
      'Ev yemekleri sunan, bahçesinde çitle çevrili oyun alanı olan aile restoranı. Çocuk porsiyonları ve alerjen bilgisi menüde açıkça belirtiliyor.',
    address: 'Turan Güneş Bulvarı No: 30, Çankaya, Ankara',
    phone: '+90 312 555 02 01',
    website: null,
    ageMin: 0,
    ageMax: 12,
    priceRange: 'medium',
    isIndoor: true,
    isOutdoor: true,
    lat: 39.9,
    lng: 32.86,
    verified: true,
    hasParking: true,
    hasWc: true,
    hasBabyChanging: true,
    isAccessible: true,
    openingHours: HOURS.restaurant,
  },
  {
    slug: 'gokkusagi-bilim-merkezi-yenimahalle',
    name: 'Gökkuşağı Bilim Merkezi',
    venueType: 'museum',
    citySlug: 'ankara',
    district: 'Yenimahalle',
    description:
      'Gökyüzü gözlem kubbesi, robotik atölyesi ve deney sahnesi olan çocuk bilim merkezi. 5 yaş altı için ayrı bir duyusal oyun odası mevcut.',
    address: 'İvedik Cad. No: 52, Yenimahalle, Ankara',
    phone: '+90 312 555 02 02',
    website: null,
    ageMin: 4,
    ageMax: 12,
    priceRange: 'low',
    isIndoor: true,
    isOutdoor: false,
    lat: 39.968,
    lng: 32.81,
    verified: true,
    hasParking: true,
    hasWc: true,
    hasBabyChanging: true,
    isAccessible: true,
    openingHours: HOURS.museum,
  },
  {
    slug: 'gol-kenari-parki-golbasi',
    name: 'Göl Kenarı Parkı',
    venueType: 'park',
    citySlug: 'ankara',
    district: 'Gölbaşı',
    description:
      'Göl kıyısında bisiklet yolu, geniş çim alanlar ve iki farklı yaş grubuna göre ayrılmış oyun parkı bulunan ücretsiz park.',
    address: 'Mogan Gölü Sahili, Gölbaşı, Ankara',
    phone: null,
    website: null,
    ageMin: 0,
    ageMax: 12,
    priceRange: 'free',
    isIndoor: false,
    isOutdoor: true,
    lat: 39.79,
    lng: 32.805,
    verified: false,
    hasParking: true,
    hasWc: true,
    hasBabyChanging: false,
    isAccessible: true,
    openingHours: HOURS.park,
  },
  {
    slug: 'zip-zip-oyun-atolyesi-cankaya',
    name: 'Zıp Zıp Oyun Atölyesi',
    venueType: 'indoor_play',
    citySlug: 'ankara',
    district: 'Çankaya',
    description:
      'Tırmanma duvarı, trambolin ve sanat atölyesini bir araya getiren kapalı oyun merkezi. Atölyeler 45 dakikalık küçük gruplar halinde yapılıyor.',
    address: 'Tunalı Hilmi Cad. No: 88, Çankaya, Ankara',
    phone: '+90 312 555 02 04',
    website: null,
    ageMin: 2,
    ageMax: 9,
    priceRange: 'medium',
    isIndoor: true,
    isOutdoor: false,
    lat: 39.91,
    lng: 32.855,
    verified: false,
    hasParking: false,
    hasWc: true,
    hasBabyChanging: true,
    isAccessible: false,
    openingHours: HOURS.indoor,
  },
  // İzmir --------------------------------------------------------------------
  {
    slug: 'kordon-cocuk-kafesi-alsancak',
    name: 'Kordon Çocuk Kafesi',
    venueType: 'cafe',
    citySlug: 'izmir',
    district: 'Alsancak',
    description:
      'Kordon’a yürüme mesafesinde, boyama masaları ve küçük bir kitaplığı olan sakin bir aile kafesi. Bebek arabası için geniş giriş ve emzirme koltuğu var.',
    address: 'Kıbrıs Şehitleri Cad. No: 15, Konak, İzmir',
    phone: '+90 232 555 03 01',
    website: null,
    ageMin: 0,
    ageMax: 8,
    priceRange: 'medium',
    isIndoor: true,
    isOutdoor: false,
    lat: 38.438,
    lng: 27.142,
    verified: true,
    hasParking: false,
    hasWc: true,
    hasBabyChanging: true,
    isAccessible: true,
    openingHours: HOURS.cafe,
  },
  {
    slug: 'doga-yasam-ciftligi-bornova',
    name: 'Doğa Yaşam Çiftliği',
    venueType: 'zoo',
    citySlug: 'izmir',
    district: 'Bornova',
    description:
      'Keçi, tavşan ve kümes hayvanlarını yakından tanıma fırsatı sunan eğitim çiftliği. Hayvan besleme saatleri görevli eşliğinde yapılıyor.',
    address: 'Kavaklıdere Köyü Yolu, Bornova, İzmir',
    phone: '+90 232 555 03 02',
    website: null,
    ageMin: 2,
    ageMax: 12,
    priceRange: 'low',
    isIndoor: false,
    isOutdoor: true,
    lat: 38.47,
    lng: 27.23,
    verified: true,
    hasParking: true,
    hasWc: true,
    hasBabyChanging: false,
    isAccessible: false,
    openingHours: HOURS.zoo,
  },
  {
    slug: 'kumsal-oyun-parki-karsiyaka',
    name: 'Kumsal Oyun Parkı',
    venueType: 'playground',
    citySlug: 'izmir',
    district: 'Karşıyaka',
    description:
      'Sahil şeridinde kum havuzu, salıncaklar ve engelli çocukların da kullanabileceği kapsayıcı oyun ekipmanları bulunan ücretsiz park.',
    address: 'Karşıyaka Sahili, Karşıyaka, İzmir',
    phone: null,
    website: null,
    ageMin: 1,
    ageMax: 10,
    priceRange: 'free',
    isIndoor: false,
    isOutdoor: true,
    lat: 38.46,
    lng: 27.11,
    verified: false,
    hasParking: false,
    hasWc: false,
    hasBabyChanging: false,
    isAccessible: true,
    openingHours: HOURS.park,
  },
  {
    slug: 'masalci-dede-restoran-bornova',
    name: 'Masalcı Dede Restoran',
    venueType: 'restaurant',
    citySlug: 'izmir',
    district: 'Bornova',
    description:
      'Yemek beklerken çocuklara masal anlatılan, ızgara ve ev yemekleri sunan uygun fiyatlı aile restoranı.',
    address: 'Mustafa Kemal Cad. No: 64, Bornova, İzmir',
    phone: '+90 232 555 03 04',
    website: null,
    ageMin: 0,
    ageMax: 12,
    priceRange: 'low',
    isIndoor: true,
    isOutdoor: true,
    lat: 38.462,
    lng: 27.216,
    verified: false,
    hasParking: true,
    hasWc: true,
    hasBabyChanging: false,
    isAccessible: true,
    openingHours: HOURS.restaurant,
  },
  // Antalya ------------------------------------------------------------------
  {
    slug: 'akdeniz-su-parki-lara',
    name: 'Akdeniz Su Parkı',
    venueType: 'aquapark',
    citySlug: 'antalya',
    district: 'Lara',
    description:
      'Küçük çocuklar için ayrı sığ havuz alanı, korsan gemisi temalı su oyun grubu ve gölgelikli aile locaları olan su parkı.',
    address: 'Lara Yolu No: 210, Muratpaşa, Antalya',
    phone: '+90 242 555 04 01',
    website: null,
    ageMin: 3,
    ageMax: 12,
    priceRange: 'high',
    isIndoor: false,
    isOutdoor: true,
    lat: 36.85,
    lng: 30.85,
    verified: true,
    hasParking: true,
    hasWc: true,
    hasBabyChanging: true,
    isAccessible: true,
    openingHours: HOURS.aquapark,
  },
  {
    slug: 'konyaalti-sahil-oyun-alani',
    name: 'Konyaaltı Sahil Oyun Alanı',
    venueType: 'playground',
    citySlug: 'antalya',
    district: 'Konyaaltı',
    description:
      'Sahil parkı içinde, gölgelendirilmiş oyun grupları ve su oyun alanı bulunan ücretsiz oyun parkı. Akşam serinliğinde aileler tarafından yoğun kullanılıyor.',
    address: 'Konyaaltı Sahil Parkı, Konyaaltı, Antalya',
    phone: null,
    website: null,
    ageMin: 0,
    ageMax: 10,
    priceRange: 'free',
    isIndoor: false,
    isOutdoor: true,
    lat: 36.865,
    lng: 30.64,
    verified: false,
    hasParking: true,
    hasWc: true,
    hasBabyChanging: false,
    isAccessible: true,
    openingHours: HOURS.park,
  },
  // Bursa --------------------------------------------------------------------
  {
    slug: 'ipek-yolu-cocuk-muzesi-osmangazi',
    name: 'İpek Yolu Çocuk Müzesi',
    venueType: 'museum',
    citySlug: 'bursa',
    district: 'Osmangazi',
    description:
      'İpek böceğinden kumaşa uzanan yolculuğu dokunmatik sergiler ve dokuma atölyesiyle anlatan küçük bir çocuk müzesi.',
    address: 'Kapalıçarşı Cad. No: 9, Osmangazi, Bursa',
    phone: '+90 224 555 05 01',
    website: null,
    ageMin: 4,
    ageMax: 12,
    priceRange: 'low',
    isIndoor: true,
    isOutdoor: false,
    lat: 40.184,
    lng: 29.062,
    verified: true,
    hasParking: false,
    hasWc: true,
    hasBabyChanging: true,
    isAccessible: true,
    openingHours: HOURS.museum,
  },
  {
    slug: 'uludag-etegi-aile-bahcesi-nilufer',
    name: 'Uludağ Eteği Aile Bahçesi',
    venueType: 'restaurant',
    citySlug: 'bursa',
    district: 'Nilüfer',
    description:
      'Geniş çim bahçesi, ahşap oyun grubu ve kahvaltı menüsüyle hafta sonu aile buluşmalarının adresi. Kalabalık gruplar için rezervasyon öneriliyor.',
    address: 'Ataevler Mah. Bahar Sok. No: 3, Nilüfer, Bursa',
    phone: '+90 224 555 05 02',
    website: null,
    ageMin: 0,
    ageMax: 12,
    priceRange: 'medium',
    isIndoor: true,
    isOutdoor: true,
    lat: 40.215,
    lng: 28.98,
    verified: false,
    hasParking: true,
    hasWc: true,
    hasBabyChanging: true,
    isAccessible: true,
    openingHours: HOURS.restaurant,
  },
];

// ---------------------------------------------------------------------------
// Reviews (deterministic, generated from a small pool)
// ---------------------------------------------------------------------------

interface ReviewTemplate {
  author: string | null;
  overall: number;
  cleanliness: number;
  fun: number;
  safety: number;
  comment: string;
  helpful: number;
}

const REVIEW_POOL: ReviewTemplate[] = [
  { author: 'Elif K.', overall: 5, cleanliness: 5, fun: 5, safety: 4, helpful: 14, comment: 'Çocuklar için ayrılmış alan çok temizdi, görevliler de son derece ilgiliydi. Kesinlikle tekrar geleceğiz.' },
  { author: 'Murat D.', overall: 4, cleanliness: 4, fun: 5, safety: 4, helpful: 6, comment: 'Hafta sonu biraz kalabalıktı ama oğlum çok eğlendi. Erken saatte gitmenizi öneririm.' },
  { author: 'Zeynep A.', overall: 5, cleanliness: 5, fun: 4, safety: 5, helpful: 9, comment: 'Bebek bakım alanı tertemizdi ve bebek arabasıyla rahatça dolaşabildik. Düşünülmüş bir yer.' },
  { author: 'Can T.', overall: 4, cleanliness: 3, fun: 5, safety: 4, helpful: 3, comment: 'Çocuklar bayıldı. Tuvaletler daha sık temizlenebilir ama genel olarak memnun kaldık.' },
  { author: 'Ayşe Y.', overall: 5, cleanliness: 4, fun: 5, safety: 5, helpful: 11, comment: 'Güvenlik konusunda içim rahattı; oyun alanı çevrili ve her yer göz önünde.' },
  { author: 'Burak S.', overall: 3, cleanliness: 3, fun: 4, safety: 3, helpful: 2, comment: 'Fikir güzel ama yoğun saatlerde bekleme süresi uzun. Hafta içi daha keyifli olabilir.' },
  { author: 'Deniz Ö.', overall: 5, cleanliness: 5, fun: 5, safety: 5, helpful: 7, comment: '3 ve 6 yaşındaki iki çocuğumun da ilgisini aynı anda çekebilen nadir yerlerden biri.' },
  { author: 'Selin B.', overall: 4, cleanliness: 5, fun: 4, safety: 4, helpful: 4, comment: 'Personel güler yüzlü, ortam ferah. Yalnızca park yeri bulmak biraz zaman alabiliyor.' },
  { author: 'Emre G.', overall: 4, cleanliness: 4, fun: 4, safety: 5, helpful: 1, comment: 'Kızım ilk kez gitti ve çekingenliğini hemen attı. Fiyatlar beklediğimizden makul.' },
  { author: 'Gizem E.', overall: 5, cleanliness: 5, fun: 4, safety: 5, helpful: 8, comment: 'İhtiyacımız olan her şey düşünülmüştü; mama sandalyesinden bebek bakım masasına kadar.' },
  { author: null, overall: 4, cleanliness: 4, fun: 4, safety: 4, helpful: 0, comment: 'Genel olarak güzel bir deneyimdi, yakınlarda olduğumuzda yine tercih ederiz.' },
  { author: 'Kerem F.', overall: 5, cleanliness: 4, fun: 5, safety: 5, helpful: 5, comment: 'Hafta sonu planı yaparken ilk aklımıza gelen yer oldu. Çocuklar eve dönmek istemedi.' },
];

const REVIEW_BASE_DATE = Date.UTC(2026, 9, 1, 12, 0, 0); // 1 Oct 2026
const DAY_MS = 86_400_000;

function venueId(index: number): string {
  return `00000000-0000-4000-9000-${String(index + 1).padStart(12, '0')}`;
}

function buildReviews(index: number): Review[] {
  const count = 3 + (index % 4);
  return Array.from({ length: count }, (_, k) => {
    const t = REVIEW_POOL[(index * 5 + k * 7) % REVIEW_POOL.length];
    const created = REVIEW_BASE_DATE - (index * 3 + k * 11) * DAY_MS;
    return {
      id: `${venueId(index)}-r${k + 1}`,
      venueId: venueId(index),
      userId: `00000000-0000-4000-a000-${String(index * 10 + k).padStart(12, '0')}`,
      authorName: t.author,
      overallRating: t.overall,
      cleanlinessRating: t.cleanliness,
      funRating: t.fun,
      safetyRating: t.safety,
      comment: t.comment,
      photos: [],
      visitDate: new Date(created - 2 * DAY_MS).toISOString().slice(0, 10),
      helpfulCount: t.helpful,
      status: 'published',
      createdAt: new Date(created).toISOString(),
    } satisfies Review;
  });
}

// ---------------------------------------------------------------------------
// Materialised data
// ---------------------------------------------------------------------------

const cityName = (slug: string) => CITY_BASE.find((c) => c.slug === slug)?.name ?? slug;

const REVIEWS_BY_VENUE = new Map<string, Review[]>(SEED.map((_, i) => [venueId(i), buildReviews(i)]));

/** All sample venues as full detail records (`isOpenNow` is computed per query). */
export const FALLBACK_VENUES: readonly WebVenueDetail[] = SEED.map((seed, i) => {
  const id = venueId(i);
  const reviews = REVIEWS_BY_VENUE.get(id) ?? [];
  const categoryRatings: CategoryRatings = categoryRatingsFromReviews(reviews);
  return {
    ...seed,
    id,
    city: cityName(seed.citySlug),
    country: 'TR',
    distanceMeters: null,
    averageRating: averageOf(reviews.map((r) => r.overallRating)),
    reviewCount: reviews.length,
    isOpenNow: null,
    photoUrl: null,
    photos: [],
    status: 'published',
    categoryRatings,
    version: 1,
    // Sample venues are never editable.
    canEdit: false,
  };
});

export const FALLBACK_CITIES: readonly City[] = CITY_BASE.map((city) => ({
  ...city,
  venueCount: FALLBACK_VENUES.filter((v) => v.citySlug === city.slug).length,
}));

// ---------------------------------------------------------------------------
// Query functions (mirror the API contract)
// ---------------------------------------------------------------------------

export function toSummary(venue: WebVenueDetail, now: Date | null = new Date()): WebVenueSummary {
  return {
    id: venue.id,
    slug: venue.slug,
    name: venue.name,
    venueType: venue.venueType,
    city: venue.city,
    citySlug: venue.citySlug,
    district: venue.district,
    country: venue.country,
    ageMin: venue.ageMin,
    ageMax: venue.ageMax,
    priceRange: venue.priceRange,
    isIndoor: venue.isIndoor,
    isOutdoor: venue.isOutdoor,
    lat: venue.lat,
    lng: venue.lng,
    distanceMeters: venue.distanceMeters,
    averageRating: venue.averageRating,
    reviewCount: venue.reviewCount,
    isOpenNow: now ? isOpenAt(venue.openingHours, now) : null,
    photoUrl: venue.photoUrl,
    verified: venue.verified,
  };
}

function matchesFilters(venue: WebVenueDetail, filters: VenueFilters, now: Date): boolean {
  if (filters.city && venue.citySlug !== filters.city) return false;
  if (filters.venueType && venue.venueType !== filters.venueType) return false;
  if (filters.priceRange && venue.priceRange !== filters.priceRange) return false;
  // Same rule as the API (`ageFrom`/`ageTo`): the venue's age range overlaps the band.
  if (filters.age && !ageRangeOverlaps(filters.age, venue)) return false;
  if (filters.near && distanceMeters(filters.near, venue) > NEARBY_RADIUS_METERS) return false;
  if (filters.openNow && isOpenAt(venue.openingHours, now) !== true) return false;
  if (filters.q) {
    const haystack = searchKey(
      [venue.name, venue.district ?? '', venue.city, venue.description ?? '', venue.address].join(' '),
    );
    if (!haystack.includes(searchKey(filters.q))) return false;
  }
  return true;
}

export interface FallbackQueryOptions {
  limit?: number;
  now?: Date;
}

/**
 * Equivalent of `GET /venues` against the sample data. Sorted like the API:
 * by distance when a location is given, then by rating.
 */
export function queryFallbackVenues(
  filters: VenueFilters = {},
  { limit = 24, now = new Date() }: FallbackQueryOptions = {},
): Paginated<WebVenueSummary> {
  const page = filters.page ?? 1;
  const { near } = filters;
  const matches = FALLBACK_VENUES.filter((v) => matchesFilters(v, filters, now))
    .map((v) => (near ? { ...v, distanceMeters: Math.round(distanceMeters(near, v)) } : v))
    .sort(
      (a, b) =>
        (a.distanceMeters ?? 0) - (b.distanceMeters ?? 0) ||
        (b.averageRating ?? 0) - (a.averageRating ?? 0) ||
        b.reviewCount - a.reviewCount,
    );
  const start = (page - 1) * limit;
  return {
    items: matches.slice(start, start + limit).map((v) => toSummary(v, now)),
    page,
    limit,
    total: matches.length,
    hasMore: start + limit < matches.length,
  };
}

/** Equivalent of `GET /venues/:idOrSlug`. */
export function getFallbackVenue(idOrSlug: string, now: Date = new Date()): WebVenueDetail | null {
  const venue = FALLBACK_VENUES.find((v) => v.slug === idOrSlug || v.id === idOrSlug);
  return venue ? { ...venue, isOpenNow: isOpenAt(venue.openingHours, now) } : null;
}

/** Equivalent of `GET /venues/:id/reviews` (newest first). */
export function getFallbackReviews(venueIdOrSlug: string, page = 1, limit = 20): Paginated<Review> {
  const venue = FALLBACK_VENUES.find((v) => v.id === venueIdOrSlug || v.slug === venueIdOrSlug);
  const all = venue ? [...(REVIEWS_BY_VENUE.get(venue.id) ?? [])] : [];
  all.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const start = (page - 1) * limit;
  return {
    items: all.slice(start, start + limit),
    page,
    limit,
    total: all.length,
    hasMore: start + limit < all.length,
  };
}

/** Equivalent of `GET /cities`. */
export function getFallbackCities(): City[] {
  return FALLBACK_CITIES.map((c) => ({ ...c }));
}
