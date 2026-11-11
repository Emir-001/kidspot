/**
 * Turkish editorial content for programmatic SEO pages (`/[sehir]/[tur]`).
 * Each type has its own intro, checklist and FAQ so pages are not thin
 * template copies; data-driven sentences are added on top at render time.
 */
import type { Locale } from '@/i18n/config';
import type { SeoVenueType } from '@/lib/venue-meta';
import { VENUE_TYPE_GUIDES_EN } from './venue-type-guides.en';

export interface VenueTypeGuide {
  /** Lower-case plural used in titles: "{İstanbul'da} çocuk dostu restoranlar". */
  plural: string;
  /** Short label used in navigation chips. */
  navLabel: string;
  intro: string;
  checklistTitle: string;
  checklist: string[];
  faqs: { question: string; answer: string }[];
}

export const VENUE_TYPE_GUIDES: Record<SeoVenueType, VenueTypeGuide> = {
  restaurant: {
    plural: 'çocuk dostu restoranlar',
    navLabel: 'Restoranlar',
    intro:
      'Çocukla dışarıda yemek yemek; mama sandalyesi, çocuk menüsü ve beklerken oyalanacak bir köşe olduğunda çok daha keyifli geçer. Bu sayfadaki restoranları ebeveyn yorumlarına, temizlik ve güvenlik puanlarına göre sıraladık.',
    checklistTitle: 'Restoran seçerken nelere dikkat etmeli?',
    checklist: [
      'Mama sandalyesi ve çocuk porsiyonu olup olmadığını önceden sorun.',
      'Bebek bakım masası olan bir tuvalet, özellikle 0–2 yaş için büyük kolaylık sağlar.',
      'Oyun köşesi varsa masanızdan görülebilir mesafede olmasına dikkat edin.',
      'Alerjen bilgisinin menüde açıkça yazılı olması iyi bir işarettir.',
    ],
    faqs: [
      {
        question: 'Çocuk dostu restoranlarda rezervasyon gerekir mi?',
        answer:
          'Hafta sonu öğle saatleri ve bahçeli restoranlar çabuk doluyor. Kalabalık bir aileyseniz ya da mama sandalyesi istiyorsanız önceden aramanızı öneririz.',
      },
      {
        question: 'Bebek arabasıyla girilebilen restoranları nasıl anlarım?',
        answer:
          'Mekan sayfasındaki “Olanaklar” bölümünde “Engelli ve bebek arabası erişimi” bilgisine bakabilirsiniz. Bu bilgi ebeveyn geri bildirimleriyle güncellenir.',
      },
    ],
  },
  cafe: {
    plural: 'çocuk dostu kafeler',
    navLabel: 'Kafeler',
    intro:
      'Ebeveynlerin kahvesini içerken çocukların güvenle oynayabildiği kafeler, kısa bir mola için en kolay seçeneklerden biri. Oyun alanı, emzirme köşesi ve bebek arabası erişimi gibi detayları her mekan için ayrı ayrı gösteriyoruz.',
    checklistTitle: 'Kafe seçerken nelere dikkat etmeli?',
    checklist: [
      'Oyun alanının oturma alanından görülebilir olması önemli.',
      'Sıcak içecek servisinin çocukların koşturduğu alandan uzak yapılmasına dikkat edin.',
      'Emzirme koltuğu veya sakin bir köşe olup olmadığını kontrol edin.',
    ],
    faqs: [
      {
        question: 'Çocuk dostu kafelerde oyun alanı ücretli mi?',
        answer:
          'Bazı kafeler oyun alanı için ayrı ücret alır, bazıları ise ücretsiz sunar. Fiyat aralığını mekan kartında, ayrıntıları mekan sayfasında bulabilirsiniz.',
      },
      {
        question: 'Bebekle gitmek için hangi kafeler uygun?',
        answer:
          'Keşfet sayfasında yaş filtresini “0–2 yaş” olarak seçip bebek bakım odası bilgisine bakarak bebekler için uygun kafeleri hızlıca ayırabilirsiniz.',
      },
    ],
  },
  park: {
    plural: 'çocuklar için parklar',
    navLabel: 'Parklar',
    intro:
      'Parklar hem ücretsiz hem de her yaştan çocuk için enerji atmanın en kolay yolu. Gölgelik alan, tuvalet ve otopark gibi bilgileri göstererek hangi parkın sizin için uygun olduğunu gitmeden görmenizi sağlıyoruz.',
    checklistTitle: 'Park seçerken nelere dikkat etmeli?',
    checklist: [
      'Oyun alanının yaş gruplarına göre ayrılmış olması küçük çocuklar için daha güvenlidir.',
      'Yaz aylarında gölgelik alan ve içme suyu olup olmadığına bakın.',
      'Yakında tuvalet olması özellikle tuvalet eğitimi dönemindeki çocuklar için önemli.',
    ],
    faqs: [
      {
        question: 'Parklar akşam saatlerinde açık mı?',
        answer:
          'Çoğu park geç saatlere kadar açıktır; ancak oyun alanlarının aydınlatması farklılık gösterebilir. Çalışma saatlerini mekan sayfasında görebilirsiniz.',
      },
      {
        question: 'Piknik yapılabilecek parkları nasıl bulurum?',
        answer:
          'Mekan açıklamalarında piknik masası ve çim alan bilgisi yer alır. Arama kutusuna “piknik” yazarak da filtreleyebilirsiniz.',
      },
    ],
  },
  playground: {
    plural: 'oyun parkları',
    navLabel: 'Oyun parkları',
    intro:
      'Oyun parkları, kısa bir çıkış için en pratik seçenek. Zemin türü, yaş grubuna göre ayrılmış ekipman ve kapsayıcı oyun araçları gibi detayları ebeveynlerin deneyimleriyle birlikte sunuyoruz.',
    checklistTitle: 'Oyun parkı seçerken nelere dikkat etmeli?',
    checklist: [
      'Kauçuk veya kum zemin, düşmelerde sert zemine göre çok daha güvenlidir.',
      'Küçük çocuklar için alçak kaydırak ve bebek salıncağı olup olmadığına bakın.',
      'Parkın trafiğe açık yollardan çitle ayrılmış olması önemli bir güvenlik ölçütüdür.',
    ],
    faqs: [
      {
        question: 'Engelli çocukların kullanabileceği oyun parkları var mı?',
        answer:
          'Kapsayıcı oyun ekipmanı olan parkları mekan açıklamalarında belirtiyoruz. Erişilebilirlik bilgisini “Olanaklar” bölümünde bulabilirsiniz.',
      },
      {
        question: 'Oyun parklarının temizliğini nasıl değerlendiriyorsunuz?',
        answer:
          'Ebeveynler yorum yaparken temizliği ayrıca puanlar. Mekan sayfasındaki kategori puanları bu değerlendirmelerin ortalamasıdır.',
      },
    ],
  },
  museum: {
    plural: 'çocuklar için müzeler',
    navLabel: 'Müzeler',
    intro:
      'Dokunmaya izin veren sergiler ve atölyeler, müzeyi çocuklar için sıkıcı bir gezi olmaktan çıkarıp keşfe dönüştürür. Hangi müzenin hangi yaşa uygun olduğunu ve atölye günlerini ebeveyn yorumlarıyla birlikte görebilirsiniz.',
    checklistTitle: 'Müze seçerken nelere dikkat etmeli?',
    checklist: [
      'Etkileşimli (dokunulabilir) sergiler 3–8 yaş için çok daha ilgi çekicidir.',
      'Pazartesi günleri pek çok müze kapalıdır; çalışma saatlerini kontrol edin.',
      'Hafta sonu atölyeleri için önceden kayıt gerekebilir.',
    ],
    faqs: [
      {
        question: 'Müzeler kaç yaşından itibaren uygun?',
        answer:
          'Her müzenin önerilen yaş aralığını mekan kartında gösteriyoruz. Duyusal oyun alanı olan müzeler küçük yaşlara da hitap eder.',
      },
      {
        question: 'Çocuklar için müze girişi ücretli mi?',
        answer:
          'Fiyat aralığını “Ücretsiz”, “Uygun”, “Orta” ve “Yüksek” olarak gösteriyoruz. Pek çok müzede küçük yaş grupları için indirim uygulanır.',
      },
    ],
  },
  aquapark: {
    plural: 'aquaparklar',
    navLabel: 'Aquaparklar',
    intro:
      'Aquaparklar yazın en sevilen aile aktivitelerinden biri; ancak küçük çocuklar için sığ havuz ve cankurtaran gözetimi gibi detaylar fark yaratır. Bu sayfada aileler için uygunluğu öne çıkan aquaparkları bulabilirsiniz.',
    checklistTitle: 'Aquapark seçerken nelere dikkat etmeli?',
    checklist: [
      'Küçük çocuklar için ayrı ve sığ bir havuz alanı olup olmadığına bakın.',
      'Cankurtaran sayısı ve gözetim noktaları güvenlik için belirleyicidir.',
      'Gölgelik dinlenme alanları ve emzirme odası uzun günlerde işinizi kolaylaştırır.',
    ],
    faqs: [
      {
        question: 'Aquaparklar hangi aylarda açık?',
        answer:
          'Açık hava aquaparkları genellikle sezonluk çalışır. Güncel çalışma saatlerini mekan sayfasında ve mekanın kendi kanallarında kontrol etmenizi öneririz.',
      },
      {
        question: 'Bebekler aquaparka girebilir mi?',
        answer:
          'Bazı aquaparklarda bebek havuzu bulunur. Yaş aralığı bilgisini mekan kartında, olanakları mekan sayfasında görebilirsiniz.',
      },
    ],
  },
  indoor_play: {
    plural: 'kapalı oyun alanları',
    navLabel: 'Kapalı oyun alanları',
    intro:
      'Yağmurlu ya da çok sıcak günlerde kapalı oyun alanları hayat kurtarır. Bebek bölümü, hijyen kuralları ve ebeveyn oturma alanı gibi detayları her mekan için ayrı ayrı gösteriyoruz.',
    checklistTitle: 'Kapalı oyun alanı seçerken nelere dikkat etmeli?',
    checklist: [
      '0–3 yaş için ayrılmış bir bebek bölümü, küçükleri büyük çocuklardan korur.',
      'Oyuncakların ve top havuzunun ne sıklıkla temizlendiğini sorabilirsiniz.',
      'Ebeveyn oturma alanının oyun alanını görecek şekilde konumlanması önemli.',
    ],
    faqs: [
      {
        question: 'Kapalı oyun alanlarında çorap zorunlu mu?',
        answer:
          'Çoğu kapalı oyun alanında hijyen için çorap zorunludur. Yanınızda yedek çorap bulundurmanızı öneririz.',
      },
      {
        question: 'Doğum günü için kapalı oyun alanı kiralanabilir mi?',
        answer:
          'Pek çok mekan özel etkinlik paketi sunar. İletişim bilgilerini mekan sayfasında bulabilirsiniz.',
      },
    ],
  },
  zoo: {
    plural: 'hayvanat bahçeleri ve çiftlikler',
    navLabel: 'Hayvanat bahçeleri',
    intro:
      'Hayvanları yakından tanımak çocuklar için unutulmaz bir deneyim. Eğitim çiftlikleri ve hayvanat bahçelerini, hayvan refahına ve ziyaretçi güvenliğine dair ebeveyn gözlemleriyle birlikte listeliyoruz.',
    checklistTitle: 'Ziyaret öncesi nelere dikkat etmeli?',
    checklist: [
      'Hayvan besleme saatlerinin görevli eşliğinde yapılması güvenlik için önemli.',
      'Hayvanlara dokunduktan sonra el yıkama noktası olup olmadığına bakın.',
      'Açık alanlarda gölgelik ve dinlenme noktaları uzun yürüyüşleri kolaylaştırır.',
    ],
    faqs: [
      {
        question: 'Hayvanat bahçeleri bebek arabasına uygun mu?',
        answer:
          'Yolların durumu mekana göre değişir. “Olanaklar” bölümünde erişilebilirlik bilgisini kontrol edebilirsiniz.',
      },
      {
        question: 'Hayvan besleme etkinlikleri ücretli mi?',
        answer: 'Bazı mekanlar besleme etkinliğini giriş ücretine dahil eder. Ayrıntıları mekana sormanızı öneririz.',
      },
    ],
  },
  library: {
    plural: 'çocuk kütüphaneleri',
    navLabel: 'Kütüphaneler',
    intro:
      'Çocuk kütüphaneleri, okuma alışkanlığı kazandırmanın yanında ücretsiz masal saatleri ve atölyeleriyle sakin bir aile aktivitesi sunar. Şehirdeki çocuk bölümlü kütüphaneleri burada bulabilirsiniz.',
    checklistTitle: 'Kütüphane ziyareti için ipuçları',
    checklist: [
      'Masal saati ve atölye günlerini önceden öğrenin; çoğu ücretsizdir.',
      'Küçük çocuklar için minderli okuma köşesi olup olmadığına bakın.',
      'Pek çok kütüphanede çocuk adına ücretsiz üyelik açılabilir.',
    ],
    faqs: [
      {
        question: 'Çocuk kütüphaneleri hafta sonu açık mı?',
        answer: 'Çalışma günleri kütüphaneye göre değişir. Güncel saatleri mekan sayfasında görebilirsiniz.',
      },
      {
        question: 'Kütüphanelerde etkinlikler ücretli mi?',
        answer: 'Belediye kütüphanelerindeki masal saatleri ve atölyeler çoğunlukla ücretsizdir.',
      },
    ],
  },
};

export function getVenueTypeGuides(locale: Locale = 'tr'): Record<SeoVenueType, VenueTypeGuide> {
  return locale === 'en' ? VENUE_TYPE_GUIDES_EN : VENUE_TYPE_GUIDES;
}
