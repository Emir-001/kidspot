import type { Metadata } from 'next';
import Link from 'next/link';
import { LegalPage } from '@/components/legal-page';
import { pageMetadata } from '@/lib/seo';

export const metadata: Metadata = pageMetadata({
  title: 'Gizlilik Politikası ve KVKK Aydınlatma Metni',
  description:
    'KidSpot hangi kişisel verileri, hangi amaçla ve hangi hukuki sebeple işler; haklarınız nelerdir ve çerezleri nasıl kullanırız.',
  path: '/gizlilik',
});

const SECTIONS = [
  { id: 'ozet', title: 'Kısaca' },
  { id: 'veri-sorumlusu', title: 'Veri sorumlusu' },
  { id: 'islenen-veriler', title: 'İşlediğimiz veriler' },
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
    <LegalPage title="Gizlilik Politikası" path="/gizlilik" updated="11 Kasım 2026" sections={SECTIONS}>
      <h2 id="ozet">Kısaca</h2>
      <ul>
        <li>Mekanlara göz atmak için hesap açmanız ya da kişisel bilgi vermeniz gerekmez.</li>
        <li>Erken erişim listesi için yalnızca e-posta adresinizi ve isterseniz şehrinizi alırız.</li>
        <li>Verilerinizi satmayız; reklam amacıyla üçüncü kişilerle paylaşmayız.</li>
        <li>KidSpot yetişkinler içindir. 13 yaşından küçük çocuklardan bilerek kişisel veri toplamayız.</li>
        <li>İstediğiniz zaman verilerinize erişebilir, düzeltilmesini veya silinmesini isteyebilirsiniz.</li>
      </ul>

      <h2 id="veri-sorumlusu">Veri sorumlusu</h2>
      <p>
        6698 sayılı Kişisel Verilerin Korunması Kanunu (“KVKK”) ve uygulandığı ölçüde AB Genel Veri Koruma Tüzüğü
        (“GDPR”) kapsamında veri sorumlusu [Şirket Unvanı], [Adres], [MERSİS No] (“KidSpot”, “biz”) olarak
        tanımlanır. Bize <a href="mailto:kvkk@kidspot.example">kvkk@kidspot.example</a> adresinden ulaşabilirsiniz.
      </p>

      <h2 id="islenen-veriler">İşlediğimiz veriler</h2>
      <h3>Siteyi ziyaret ettiğinizde</h3>
      <p>
        Siteyi güvenli şekilde sunabilmek için IP adresi, tarayıcı türü, ziyaret edilen sayfa ve zaman bilgisi gibi
        teknik kayıtlar sunucu günlüklerinde kısa süreliğine tutulur. Konumunuz yalnızca siz “yakınımdaki mekanlar”
        gibi bir özelliği kullanıp tarayıcınızdan izin verirseniz, o arama için anlık olarak kullanılır ve saklanmaz.
      </p>
      <h3>Hesap açtığınızda (mobil uygulama)</h3>
      <p>
        E-posta adresi, görünen ad, tercih ettiğiniz dil, yaş doğrulama sonucu ve oluşturduğunuz içerikler (yorumlar,
        puanlar, fotoğraflar) işlenir. Doğum yılınızı yalnızca yaş sınırını doğrulamak için kullanırız.
      </p>

      <h2 id="erken-erisim">Erken erişim listesi</h2>
      <p>
        Erken erişim formunu doldurduğunuzda e-posta adresinizi, isteğe bağlı olarak şehrinizi, dil tercihinizi ve
        onay verdiğiniz zamanı kaydederiz. Bu veriler <strong>yalnızca</strong> KidSpot’un şehrinizde kullanıma
        açıldığını duyurmak için, verdiğiniz <strong>açık rızaya</strong> (KVKK m. 5/1; GDPR m. 6/1-a) dayanarak
        işlenir. Rızanızı her e-postadaki bağlantıdan ya da bize yazarak dilediğiniz an geri alabilirsiniz; geri
        alma, önceki işlemlerin hukuka uygunluğunu etkilemez.
      </p>

      <h2 id="amac-hukuki-sebep">Amaçlar ve hukuki sebepler</h2>
      <ul>
        <li>
          <strong>Hizmetin sunulması</strong> (hesap, yorum, favoriler): sözleşmenin kurulması ve ifası (KVKK m. 5/2-c;
          GDPR m. 6/1-b).
        </li>
        <li>
          <strong>Güvenlik, kötüye kullanımın önlenmesi ve içerik moderasyonu</strong>: meşru menfaat (KVKK m. 5/2-f;
          GDPR m. 6/1-f).
        </li>
        <li>
          <strong>Yasal yükümlülükler</strong> (ör. 5651 sayılı Kanun kapsamındaki kayıtlar): kanunlarda açıkça
          öngörülmesi ve hukuki yükümlülük (KVKK m. 5/2-a, ç; GDPR m. 6/1-c).
        </li>
        <li>
          <strong>Duyurular ve isteğe bağlı analiz çerezleri</strong>: açık rıza (KVKK m. 5/1; GDPR m. 6/1-a).
        </li>
      </ul>

      <h2 id="cocuklar">Çocukların gizliliği</h2>
      <p>
        KidSpot ebeveynlere yöneliktir ve çocukları hedef almaz. 13 yaşından küçük kişilerin hesap açmasına izin
        vermeyiz ve ABD’deki Children’s Online Privacy Protection Act (COPPA) dahil ilgili mevzuat uyarınca onlardan
        bilerek kişisel veri toplamayız. AB’de ülkesine göre 13–16 yaş altındaki kullanıcılar için ebeveyn onayı
        aranır (GDPR m. 8). Türkiye’de 18 yaşından küçüklerin verileri bakımından veli onayı esas alınır.
      </p>
      <p>
        Kullanıcıların yüklediği fotoğraflarda çocukların yüzlerinin tanınabilir şekilde yer almaması gerekir; bu
        tür içerikler yayımlanmadan önce bulanıklaştırılır veya reddedilir. Bir çocuğa ait kişisel verinin
        tarafımıza ulaştığını düşünüyorsanız <a href="mailto:kvkk@kidspot.example">kvkk@kidspot.example</a>{' '}
        adresine yazın; doğrulandığında derhal sileriz.
      </p>

      <h2 id="aktarim">Aktarım ve yurt dışı</h2>
      <p>
        Verilerinizi; barındırma, veritabanı, e-posta gönderimi ve kimlik doğrulama hizmeti aldığımız tedarikçilerle
        (veri işleyenler), yalnızca hizmeti sunmak için gereken ölçüde ve veri işleme sözleşmeleri çerçevesinde
        paylaşırız. Bu tedarikçilerin bir kısmının sunucuları yurt dışında bulunabilir. Yurt dışına aktarımlar KVKK
        m. 9 ve GDPR’ın V. Bölümü uyarınca yeterlilik kararı, standart sözleşme veya taahhütname gibi uygun
        güvenceler ile yapılır. [Tedarikçi listesi ve aktarım mekanizmaları eklenecek.]
      </p>
      <p>Yetkili kamu kurumlarının hukuka uygun talepleri dışında verilerinizi üçüncü kişilerle paylaşmayız.</p>

      <h2 id="saklama">Saklama süreleri</h2>
      <ul>
        <li>Erken erişim listesi: rızanızı geri alana veya lansmandan sonra en geç 12 ay doluncaya kadar.</li>
        <li>Hesap verileri: hesabınız açık kaldığı sürece; silme talebinden sonra en geç 30 gün içinde silinir.</li>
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
          çerez tercihinizi saklayan <code>ks_consent</code>, 6 ay). Bunlar için rıza gerekmez.
        </li>
        <li>
          <strong>Analiz çerezleri (isteğe bağlı):</strong> Siteyi nasıl kullandığınızı anonim olarak ölçmemize
          yarar. Yalnızca “Tümünü kabul et” seçeneğini işaretlerseniz kullanılır. Şu anda sitede analiz çerezi
          bulunmamaktadır.
        </li>
      </ul>
      <p>
        Tercihinizi istediğiniz zaman sayfanın altındaki “Çerez tercihleri” bağlantısından değiştirebilirsiniz.
        Reklam veya çapraz site izleme çerezi kullanmıyoruz.
      </p>

      <h2 id="guvenlik">Güvenlik</h2>
      <p>
        Verilerinizi aktarım sırasında şifreleme (TLS), erişim yetkilendirmesi, en az yetki ilkesi ve düzenli
        güvenlik güncellemeleriyle koruruz. Hiçbir sistem tamamen risksiz olmadığından, olası bir veri ihlalini
        mevzuatta öngörülen sürelerde ilgili makamlara ve size bildiririz.
      </p>

      <h2 id="degisiklikler">Değişiklikler ve iletişim</h2>
      <p>
        Bu politikayı güncellediğimizde “Son güncelleme” tarihini değiştirir, önemli değişiklikleri ayrıca
        duyururuz. Sorularınız için <a href="mailto:kvkk@kidspot.example">kvkk@kidspot.example</a> adresine
        yazabilirsiniz. Hizmetin kullanım şartları için <Link href="/kullanim-kosullari">Kullanım Koşulları</Link>{' '}
        sayfasına bakın.
      </p>
    </LegalPage>
  );
}
