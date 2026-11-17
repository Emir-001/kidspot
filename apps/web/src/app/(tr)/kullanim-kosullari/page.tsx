import type { Metadata } from 'next';
import Link from 'next/link';
import { LegalPage } from '@/components/legal-page';
import { routes } from '@/i18n/routes';
import { pageMetadata } from '@/lib/seo';

export const metadata: Metadata = pageMetadata({
  title: 'Kullanım Koşulları',
  description: 'KidSpot web sitesi ve uygulamasının kullanım kuralları, kullanıcı içerikleri ve sorumluluk sınırları.',
  path: '/kullanim-kosullari',
  alternates: { en: routes('en').terms },
});

const SECTIONS = [
  { id: 'kapsam', title: 'Kapsam ve kabul' },
  { id: 'hizmet', title: 'Hizmetin tanımı' },
  { id: 'hesap', title: 'Hesap ve yaş sınırı' },
  { id: 'icerik', title: 'Yorum ve fotoğraf kuralları' },
  { id: 'mekan-bilgileri', title: 'Mekan bilgilerinin doğruluğu' },
  { id: 'yasaklar', title: 'Yasaklı kullanımlar' },
  { id: 'fikri-mulkiyet', title: 'Fikri mülkiyet' },
  { id: 'sorumluluk', title: 'Sorumluluğun sınırlandırılması' },
  { id: 'fesih', title: 'Askıya alma ve fesih' },
  { id: 'hukuk', title: 'Uygulanacak hukuk' },
  { id: 'iletisim', title: 'Değişiklikler ve iletişim' },
];

export default function TermsPage() {
  return (
    <LegalPage title="Kullanım Koşulları" path="/kullanim-kosullari" updated="11 Kasım 2026" sections={SECTIONS}>
      <h2 id="kapsam">Kapsam ve kabul</h2>
      <p>
        Bu koşullar, [Şirket Unvanı] (“KidSpot”) tarafından sunulan web sitesi ve mobil uygulamanın (“Hizmet”)
        kullanımını düzenler. Hizmeti kullanarak bu koşulları kabul etmiş olursunuz. Kişisel verilerin işlenmesine
        ilişkin ayrıntılar <Link href="/gizlilik">Gizlilik Politikası</Link>’nda yer alır.
      </p>

      <h2 id="hizmet">Hizmetin tanımı</h2>
      <p>
        KidSpot, ebeveynlerin çocuk dostu mekanları keşfetmesine, karşılaştırmasına ve deneyimlerini paylaşmasına
        yardımcı olan bir bilgi platformudur. KidSpot mekanların işletmecisi değildir; rezervasyon, satış veya hizmet
        sözleşmeleri mekan ile sizin aranızda kurulur.
      </p>

      <h2 id="hesap">Hesap ve yaş sınırı</h2>
      <ul>
        <li>Hesap açmak için en az 18 yaşında olmanız gerekir. Hizmet çocuklara yönelik değildir.</li>
        <li>13 yaşından küçük kişiler hiçbir koşulda hesap açamaz.</li>
        <li>Hesap bilgilerinizin doğru olmasından ve şifrenizin gizliliğinden siz sorumlusunuz.</li>
      </ul>

      <h2 id="icerik">Yorum ve fotoğraf kuralları</h2>
      <p>Yorumlar ve fotoğraflar diğer ebeveynlere yardımcı olmalıdır. Paylaştığınız içerikler:</p>
      <ul>
        <li>Mekanı gerçekten ziyaret ettiğiniz bir deneyime dayanmalıdır;</li>
        <li>
          <strong>Çocukların yüzlerini tanınabilir şekilde göstermemelidir</strong> (kendi çocuğunuz dahil);
        </li>
        <li>Başkalarının kişisel verilerini, hakaret, nefret söylemi veya yanıltıcı bilgi içermemelidir;</li>
        <li>Mekanla çıkar ilişkiniz varsa (çalışan, sahip, sponsorlu ziyaret) bunu açıkça belirtmelidir.</li>
      </ul>
      <p>
        İçerikler yayımlanmadan önce veya sonra moderasyona tabi tutulabilir. Kurallara aykırı içerikleri kaldırabilir,
        bildirimde bulunan kullanıcıyı ve içerik sahibini bilgilendirebiliriz. İçeriklerinizin sahibi siz olmaya devam
        edersiniz; ancak bunları Hizmet kapsamında gösterebilmemiz için KidSpot’a dünya çapında, ücretsiz ve münhasır
        olmayan bir kullanım lisansı verirsiniz.
      </p>

      <h2 id="mekan-bilgileri">Mekan bilgilerinin doğruluğu</h2>
      <p>
        Çalışma saatleri, fiyatlar ve olanaklar gibi bilgileri güncel tutmaya çalışırız; ancak bu bilgiler mekanlar
        tarafından değiştirilebilir. Ziyaretten önce kritik bilgileri (ör. erişilebilirlik, alerjen, sezonluk çalışma)
        mekanla teyit etmenizi öneririz. “Doğrulanmış mekan” rozeti, mekan bilgilerinin belirli bir tarihte ekibimizce
        kontrol edildiğini gösterir; güvenlik veya kalite garantisi değildir.
      </p>

      <h2 id="yasaklar">Yasaklı kullanımlar</h2>
      <ul>
        <li>Sahte yorum yazmak veya yazdırmak, puanları manipüle etmek;</li>
        <li>Hizmeti otomatik araçlarla izinsiz taramak veya verileri toplu şekilde kopyalamak;</li>
        <li>Hizmetin güvenliğini veya işleyişini bozmaya yönelik girişimlerde bulunmak;</li>
        <li>Hizmeti hukuka aykırı amaçlarla kullanmak.</li>
      </ul>

      <h2 id="fikri-mulkiyet">Fikri mülkiyet</h2>
      <p>
        KidSpot adı, logosu, tasarımı ve yazılımı [Şirket Unvanı]’na aittir. Harita verileri © OpenStreetMap katkıda
        bulunanları tarafından sağlanır ve ilgili lisanslara tabidir.
      </p>

      <h2 id="sorumluluk">Sorumluluğun sınırlandırılması</h2>
      <p>
        Hizmet “olduğu gibi” sunulur. Mekanlarda yaşanan olaylardan, mekanların sunduğu hizmetlerden ve kullanıcı
        içeriklerinden KidSpot sorumlu tutulamaz. Bu sınırlama, kasıt veya ağır ihmal hallerinde ve tüketici mevzuatının
        emredici hükümlerinin izin vermediği ölçüde uygulanmaz.
      </p>

      <h2 id="fesih">Askıya alma ve fesih</h2>
      <p>
        Bu koşulları ihlal eden hesapları önceden bildirimde bulunarak veya ciddi ihlallerde derhal askıya alabiliriz.
        Hesabınızı dilediğiniz zaman uygulama ayarlarından silebilirsiniz.
      </p>

      <h2 id="hukuk">Uygulanacak hukuk</h2>
      <p>
        Bu koşullar Türkiye Cumhuriyeti hukukuna tabidir. Tüketici sıfatıyla yaptığınız başvurularda Tüketici Hakem
        Heyetleri ve Tüketici Mahkemeleri yetkilidir. AB’de yaşayan tüketiciler, ikamet ettikleri ülkenin emredici
        tüketici koruma hükümlerinden yararlanmaya devam eder. [Yetkili mahkeme ve tahkim hükümleri hukuki danışmanla
        belirlenecek.]
      </p>

      <h2 id="iletisim">Değişiklikler ve iletişim</h2>
      <p>
        Koşulları güncellediğimizde “Son güncelleme” tarihini değiştirir, önemli değişiklikleri yürürlüğe girmeden önce
        duyururuz. Sorularınız için <a href="mailto:destek@kidspot.example">destek@kidspot.example</a> adresine
        yazabilirsiniz.
      </p>
    </LegalPage>
  );
}
