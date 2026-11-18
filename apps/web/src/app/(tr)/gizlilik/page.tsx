import type { Metadata } from 'next';
import Link from 'next/link';
import { LegalPage } from '@/components/legal-page';
import { routes } from '@/i18n/routes';
import { pageMetadata } from '@/lib/seo';

export const metadata: Metadata = pageMetadata({
  title: 'Gizlilik Politikası ve KVKK Aydınlatma Metni',
  description:
    'KidSpot hangi kişisel verileri, hangi amaçla ve hangi hukuki sebeple işler; haklarınız nelerdir ve çerezleri nasıl kullanırız.',
  path: '/gizlilik',
  alternates: { en: routes('en').privacy },
});

const SECTIONS = [
  { id: 'ozet', title: 'Kısaca' },
  { id: 'veri-sorumlusu', title: 'Veri sorumlusu' },
  { id: 'islenen-veriler', title: 'İşlediğimiz veriler' },
  { id: 'uyelik', title: 'Üyelik ve hesap verileri' },
  { id: 'erken-erisim', title: 'Erken erişim listesi' },
  { id: 'amac-hukuki-sebep', title: 'Amaçlar ve hukuki sebepler' },
  { id: 'cocuklar', title: 'Çocukların gizliliği' },
  { id: 'aktarim', title: 'Aktarım ve yurt dışı' },
  { id: 'saklama', title: 'Saklama süreleri' },
  { id: 'haklar', title: 'Haklarınız' },
  { id: 'cerezler', title: 'Çerezler' },
  { id: 'guvenlik', title: 'Güvenlik' },
  { id: 'degisiklikler', title: 'Değişiklikler ve iletişim' },
];

export default function PrivacyPage() {
  return (
    <LegalPage title="Gizlilik Politikası" path="/gizlilik" updated="17 Kasım 2026" sections={SECTIONS}>
      <h2 id="ozet">Kısaca</h2>
      <ul>
        <li>Mekanlara göz atmak için hesap açmanız ya da kişisel bilgi vermeniz gerekmez.</li>
        <li>Erken erişim listesi için yalnızca e-posta adresinizi ve isterseniz şehrinizi alırız.</li>
        <li>
          Üye olursanız e-posta adresinizi, görünen adınızı, doğum yılınızı, yorum ve fotoğraflarınızı ve verdiğiniz
          onayların kaydını işleriz.
        </li>
        <li>Verilerinizi satmayız; reklam amacıyla üçüncü kişilerle paylaşmayız.</li>
        <li>
          KidSpot üyeliği 18 yaş ve üzeri içindir. 18 yaşından küçüklerin üyeliğini kabul etmeyiz ve verilerini
          saklamayız.
        </li>
        <li>İstediğiniz zaman verilerinize erişebilir, düzeltilmesini veya silinmesini isteyebilirsiniz.</li>
      </ul>

      <h2 id="veri-sorumlusu">Veri sorumlusu</h2>
      <p>
        6698 sayılı Kişisel Verilerin Korunması Kanunu (“KVKK”) ve uygulandığı ölçüde AB Genel Veri Koruma Tüzüğü
        (“GDPR”) kapsamında veri sorumlusu [Şirket Unvanı], [Adres], [MERSİS No] (“KidSpot”, “biz”) olarak tanımlanır.
        Bize <a href="mailto:kvkk@kidspot.example">kvkk@kidspot.example</a> adresinden ulaşabilirsiniz.
      </p>

      <h2 id="islenen-veriler">İşlediğimiz veriler</h2>
      <h3>Siteyi ziyaret ettiğinizde</h3>
      <p>
        Siteyi güvenli şekilde sunabilmek için IP adresi, tarayıcı türü, ziyaret edilen sayfa ve zaman bilgisi gibi
        teknik kayıtlar sunucu günlüklerinde kısa süreliğine tutulur. Konumunuz yalnızca siz “yakınımdaki mekanlar” gibi
        bir özelliği kullanıp tarayıcınızdan izin verirseniz, o arama için anlık olarak kullanılır ve saklanmaz.
      </p>
      <h3>Hesap açtığınızda</h3>
      <p>
        Üyelik verilerinin ayrıntıları aşağıdaki <a href="#uyelik">Üyelik ve hesap verileri</a> bölümündedir.
      </p>

      <h2 id="uyelik">Üyelik ve hesap verileri</h2>
      <p>Web sitesinde veya mobil uygulamada hesap açtığınızda şu verileri işleriz:</p>
      <ul>
        <li>
          <strong>E-posta adresi ve şifre:</strong> hesabınızı oluşturmak, giriş yapmanızı sağlamak ve hesapla ilgili
          zorunlu bildirimleri (onay bağlantısı, giriş bağlantısı) göndermek için. Şifreniz kimlik doğrulama
          sağlayıcımızda yalnızca geri döndürülemez biçimde (hash) saklanır; biz göremeyiz.
        </li>
        <li>
          <strong>Görünen ad (isteğe bağlı):</strong> yorumlarınızın yanında herkese açık olarak gösterilir. Boş
          bırakırsanız yorumlarınızda “Bir ebeveyn” yazar.
        </li>
        <li>
          <strong>Doğum yılı:</strong> yalnızca 18 yaş sınırını doğrulamak için. Tam doğum tarihinizi istemeyiz;
          doğum yılınız profilinizde veya yorumlarınızda görünmez.
        </li>
        <li>
          <strong>Yorumlar, puanlar ve fotoğraflar:</strong> paylaştığınız içerikler, ziyaret tarihi (isteğe bağlı)
          ve “faydalı” işaretleriniz mekan sayfalarında herkese açık olarak yayımlanır. Bildirdiğiniz yorumlar ve
          bildirim sebebi yalnızca moderasyon için kullanılır.
        </li>
        <li>
          <strong>Onay kayıtları:</strong> Kullanım Koşulları’nı ve bu politikayı kabul ettiğiniz, isteğe bağlı
          pazarlama e-postalarına izin verip vermediğiniz; onayın tarihi, kabul ettiğiniz metnin sürümü ile
          onay anındaki IP adresi ve tarayıcı bilgisi. Bu kayıtlar onayı ispat edebilmek için tutulur.
        </li>
        <li>
          <strong>Oturum çerezleri:</strong> giriş yaptığınızda oturumunuzu sürdürmek için zorunlu kimlik doğrulama
          çerezleri kullanılır.
        </li>
      </ul>
      <h3>18 yaş sınırı</h3>
      <p>
        KidSpot üyeliği yalnızca 18 yaş ve üzeri kişiler içindir. Kayıt sırasında seçtiğiniz doğum yılı 18 yaşından
        küçük olduğunuzu gösteriyorsa hesap oluşturulmaz ve girdiğiniz bilgiler saklanmaz. Tam doğum tarihinizi
        sormadığımız için temkinli davranırız: bu yıl 18 yaşına girecek olanlar üyeliği gelecek yıl açabilir. E-postasını onayladıktan
        sonra yaş sınırına takılan bir hesap ise profil verileriyle birlikte derhal silinir.
      </p>
      <h3>Hesabınız üzerindeki kontrolünüz</h3>
      <p>
        Hesabım sayfasından verilerinizin bir kopyasını (JSON) indirebilir, yorumlarınızı silebilir ve hesabınızı
        kalıcı olarak silebilirsiniz. Pazarlama iznini dilediğiniz an geri alabilirsiniz; hesabınız bundan
        etkilenmez.
      </p>

      <h2 id="erken-erisim">Erken erişim listesi</h2>
      <p>
        Erken erişim formunu doldurduğunuzda e-posta adresinizi, isteğe bağlı olarak şehrinizi, dil tercihinizi ve onay
        verdiğiniz zamanı kaydederiz. Bu veriler <strong>yalnızca</strong> KidSpot’un şehrinizde kullanıma açıldığını
        duyurmak için, verdiğiniz <strong>açık rızaya</strong> (KVKK m. 5/1; GDPR m. 6/1-a) dayanarak işlenir. Rızanızı
        her e-postadaki bağlantıdan ya da bize yazarak dilediğiniz an geri alabilirsiniz; geri alma, önceki işlemlerin
        hukuka uygunluğunu etkilemez.
      </p>

      <h2 id="amac-hukuki-sebep">Amaçlar ve hukuki sebepler</h2>
      <ul>
        <li>
          <strong>Hizmetin sunulması</strong> (hesap, yorum, favoriler): sözleşmenin kurulması ve ifası (KVKK m. 5/2-c;
          GDPR m. 6/1-b).
        </li>
        <li>
          <strong>Güvenlik, kötüye kullanımın önlenmesi, hata izleme ve içerik moderasyonu</strong>: meşru menfaat (KVKK m. 5/2-f;
          GDPR m. 6/1-f).
        </li>
        <li>
          <strong>Yasal yükümlülükler</strong> (ör. 5651 sayılı Kanun kapsamındaki kayıtlar): kanunlarda açıkça
          öngörülmesi ve hukuki yükümlülük (KVKK m. 5/2-a, ç; GDPR m. 6/1-c).
        </li>
        <li>
          <strong>Duyurular ve isteğe bağlı kullanım analitiği</strong>: açık rıza (KVKK m. 5/1; GDPR m. 6/1-a).
        </li>
      </ul>

      <h2 id="cocuklar">Çocukların gizliliği</h2>
      <p>
        KidSpot ebeveynlere yöneliktir ve çocukları hedef almaz. 18 yaşından küçük kişilerin hesap açmasına izin
        vermeyiz; bu nedenle veli onayıyla çocuk hesabı da sunmayız. ABD’deki Children’s Online Privacy Protection
        Act (COPPA) ve GDPR m. 8 dahil ilgili mevzuat uyarınca çocuklardan bilerek kişisel veri toplamayız.
      </p>
      <p>
        Kullanıcıların yüklediği fotoğraflarda çocukların yüzlerinin tanınabilir şekilde yer almaması gerekir; bu tür
        içerikler yayımlanmadan önce bulanıklaştırılır veya reddedilir. Bir çocuğa ait kişisel verinin tarafımıza
        ulaştığını düşünüyorsanız <a href="mailto:kvkk@kidspot.example">kvkk@kidspot.example</a> adresine yazın;
        doğrulandığında derhal sileriz.
      </p>

      <h2 id="aktarim">Aktarım ve yurt dışı</h2>
      <p>
        Verilerinizi; barındırma, veritabanı, e-posta gönderimi ve kimlik doğrulama hizmeti aldığımız tedarikçilerle
        (veri işleyenler), yalnızca hizmeti sunmak için gereken ölçüde ve veri işleme sözleşmeleri çerçevesinde
        paylaşırız. Bu tedarikçilerin bir kısmının sunucuları yurt dışında bulunabilir. Yurt dışına aktarımlar KVKK m. 9
        ve GDPR’ın V. Bölümü uyarınca yeterlilik kararı, standart sözleşme veya taahhütname gibi uygun güvenceler ile
        yapılır. Kullanım analitiği için PostHog (AB bölgesi, yalnızca açık rızanızla) ve hata izleme için Sentry
        veri işleyen olarak kullanılır. [Tedarikçi listesi ve aktarım mekanizmaları eklenecek.]
      </p>
      <p>Yetkili kamu kurumlarının hukuka uygun talepleri dışında verilerinizi üçüncü kişilerle paylaşmayız.</p>

      <h2 id="saklama">Saklama süreleri</h2>
      <ul>
        <li>Erken erişim listesi: rızanızı geri alana veya lansmandan sonra en geç 12 ay doluncaya kadar.</li>
        <li>
          Hesap verileri, yorumlar ve fotoğraflar: hesabınız açık kaldığı sürece. Hesabınızı sildiğinizde girişiniz
          hemen kapatılır, kalan veriler en geç 30 gün içinde silinir.
        </li>
        <li>
          Onay kayıtları: hesabınız açık kaldığı sürece ve sonrasında, olası uyuşmazlıklarda ispat için ilgili
          zamanaşımı süresince [süre eklenecek].
        </li>
        <li>
          Kullanım analitiği olayları (yalnızca rızanızla): en fazla 12 ay. Hata raporları: en fazla 90 gün. Ayrıntılar{' '}
          <a href="#cerezler">Çerezler</a> bölümünde.
        </li>
        <li>Sunucu ve güvenlik kayıtları: ilgili mevzuatta öngörülen süre boyunca [süre eklenecek].</li>
      </ul>
      <p>Süre dolduğunda veriler silinir, yok edilir veya anonim hale getirilir.</p>

      <h2 id="haklar">Haklarınız</h2>
      <p>KVKK m. 11 ve GDPR m. 15–22 kapsamında şu haklara sahipsiniz:</p>
      <ul>
        <li>Verilerinizin işlenip işlenmediğini öğrenme ve bunlara erişme,</li>
        <li>İşleme amacını ve amaca uygun kullanılıp kullanılmadığını öğrenme,</li>
        <li>Verilerin aktarıldığı üçüncü kişileri bilme,</li>
        <li>Eksik veya yanlış verilerin düzeltilmesini isteme,</li>
        <li>Verilerin silinmesini veya yok edilmesini isteme,</li>
        <li>Verilerinizi yapılandırılmış ve makine tarafından okunabilir biçimde alma (veri taşınabilirliği),</li>
        <li>Meşru menfaate dayalı işlemeye itiraz etme ve rızanızı geri alma,</li>
        <li>Zarara uğramanız halinde zararın giderilmesini talep etme.</li>
      </ul>
      <p>
        Taleplerinizi <a href="mailto:kvkk@kidspot.example">kvkk@kidspot.example</a> adresine iletebilirsiniz.
        Başvurularınızı en geç 30 gün içinde ücretsiz olarak sonuçlandırırız. Sonuçtan memnun kalmazsanız Kişisel
        Verileri Koruma Kurulu’na veya bulunduğunuz AB ülkesinin denetim makamına şikâyette bulunabilirsiniz.
      </p>

      <h2 id="cerezler">Çerezler</h2>
      <p>Sitede iki tür çerez kullanabiliriz:</p>
      <ul>
        <li>
          <strong>Zorunlu çerezler:</strong> Sitenin çalışması ve tercihlerinizin hatırlanması için gereklidir (ör.
          çerez tercihinizi saklayan <code>ks_consent</code>, 6 ay; giriş yaptığınızda oturumunuzu sürdüren{' '}
          <code>sb-…-auth-token</code>, çıkış yapana kadar). Bunlar için rıza gerekmez. Kayıt sırasında onay
          bağlantısını beklerken seçimleriniz yalnızca tarayıcınızın yerel deposunda en fazla 7 gün tutulur.
        </li>
        <li>
          <strong>Kullanım analitiği (isteğe bağlı):</strong> Siteyi nasıl kullandığınızı anonim olarak ölçmemize
          yarar. Yalnızca “Tümünü kabul et” seçeneğini işaretlerseniz devreye girer; aşağıdaki{' '}
          <a href="#analitik">Kullanım analitiği</a> bölümüne bakın.
        </li>
      </ul>
      <p>
        Tercihinizi istediğiniz zaman sayfanın altındaki “Çerez tercihleri” bağlantısından değiştirebilirsiniz. Reklam
        veya çapraz site izleme çerezi kullanmıyoruz.
      </p>

      <h3 id="analitik">Kullanım analitiği (PostHog, yalnızca açık rızayla)</h3>
      <ul>
        <li>
          <strong>Sağlayıcı ve bölge:</strong> PostHog (veri işleyen); veriler Avrupa Birliği bölgesindeki
          (eu.i.posthog.com) sunucularda tutulur.
        </li>
        <li>
          <strong>Amaç:</strong> Hangi sayfaların kullanıldığını, aramaların ve formların kaç kez tamamlandığını
          anlamak ve ürünü iyileştirmek. Reklam veya profil çıkarma amacı yoktur.
        </li>
        <li>
          <strong>Hukuki sebep:</strong> açık rıza (KVKK m. 5/1; GDPR m. 6/1-a). “Tümünü kabul et” demediyseniz
          PostHog yüklenmez, hiçbir istek gönderilmez.
        </li>
        <li>
          <strong>Ne ölçülür:</strong> sayfa görüntüleme, arama ve filtre kullanımı (şehir, mekan türü gibi kategoriler;
          yazdığınız arama metni veya konum koordinatları değil), mekan sayfası görüntüleme, bekleme listesi ve
          üyelik adımlarının sonucu (sonuç türü; e-posta, ad, yaş veya doğum yılı değil), yorum gönderimi (durum ve
          fotoğraf sayısı). Oturum kaydı, tıklama/yazı toplama ve ekran görüntüsü yoktur. Üye iseniz, olaylar yalnızca
          kullanıcı numaranızın tuzlu tek yönlü özetiyle (hash) bağlanır; e-posta adresiniz hiçbir zaman gönderilmez.
        </li>
        <li>
          <strong>Saklama:</strong> tarayıcınızda PostHog tanımlayıcısı yerel depolamada (<code>ph_…</code>) tutulur ve
          çerez tercihiniz geçerli olduğu sürece (en fazla 6 ay) kalır. PostHog’taki olaylar en fazla 12 ay saklanır
          [süre, PostHog proje ayarında yapılandırılıp hukukçu tarafından doğrulanacak].
        </li>
        <li>
          <strong>Nasıl geri çekersiniz:</strong> sayfanın altındaki “Çerez tercihleri” bağlantısından “Tümünü reddet”
          veya “Yalnızca zorunlu” seçin. Seçtiğiniz anda ölçüm durur ve tarayıcınızdaki PostHog verileri silinir.
          Tarayıcınızın “Do Not Track” ayarına da uyarız.
        </li>
      </ul>

      <h3 id="hata-izleme">Hata izleme (Sentry, çerezsiz)</h3>
      <p>
        Sitenin bozulduğu yerleri düzeltebilmek için Sentry ile teknik hata raporları topluyoruz. Bu hizmet{' '}
        <strong>çerez veya yerel depolama kullanmaz</strong>, oturum kaydı almaz, kullanıcı kimliği ve IP adresi
        göndermez; adreslerdeki konum, e-posta ve doğrulama kodu gibi parametreler, istek başlıkları ve çerezler
        gönderilmeden önce temizlenir, yazdığınız metinler toplanmaz. Rapor yalnızca hata mesajı, hatanın oluştuğu kod
        konumu, tarayıcı/cihaz türü ve sayfa adresinden ibarettir. Bu nedenle çerez rızasından bağımsız, siteyi güvenli
        ve çalışır tutmaya yönelik <strong>meşru menfaatimize</strong> dayanır (KVKK m. 5/2-f; GDPR m. 6/1-f) ve
        “Tümünü reddet” seçmiş olsanız da çalışır. Raporlar Sentry’de en fazla 90 gün saklanır. Bu işlemeye{' '}
        <a href="mailto:kvkk@kidspot.example">kvkk@kidspot.example</a> adresine yazarak itiraz edebilirsiniz.
      </p>

      <h2 id="guvenlik">Güvenlik</h2>
      <p>
        Verilerinizi aktarım sırasında şifreleme (TLS), erişim yetkilendirmesi, en az yetki ilkesi ve düzenli güvenlik
        güncellemeleriyle koruruz. Hiçbir sistem tamamen risksiz olmadığından, olası bir veri ihlalini mevzuatta
        öngörülen sürelerde ilgili makamlara ve size bildiririz.
      </p>

      <h2 id="degisiklikler">Değişiklikler ve iletişim</h2>
      <p>
        Bu politikayı güncellediğimizde “Son güncelleme” tarihini değiştirir, önemli değişiklikleri ayrıca duyururuz.
        Sorularınız için <a href="mailto:kvkk@kidspot.example">kvkk@kidspot.example</a> adresine yazabilirsiniz.
        Hizmetin kullanım şartları için <Link href="/kullanim-kosullari">Kullanım Koşulları</Link> sayfasına bakın.
      </p>
    </LegalPage>
  );
}
