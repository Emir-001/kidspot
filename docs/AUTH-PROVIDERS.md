# Google / Apple ile giriş ve bulut Auth kurulumu

Kod hazırdır: giriş ve kayıt sayfalarındaki "Google ile devam et" / "Apple ile devam et" düğmeleri
`NEXT_PUBLIC_AUTH_PROVIDERS` listesinde adı geçen sağlayıcılar için görünür (varsayılan boş = gizli).
Aşağıdaki adımlar anahtarları almak ve bulutta açmak içindir. `[ ]` işaretli maddeleri **siz** yapmalısınız.

Sosyal girişle gelen yeni kullanıcı profil kaydı olmadığı için `/auth/callback` sayfasında mevcut
onboarding formuna (doğum yılı + onaylar, 18+) düşer; yaş kapısı atlanamaz.

## 1. Bulutta Supabase projesi açma

- [ ] https://supabase.com/dashboard adresinde yeni proje oluşturun (bölge: kullanıcılara yakın, ör. Frankfurt).
- [ ] Project Settings > API: **Project URL**, **anon key**, **service_role key** ve **JWT secret** değerlerini not edin.
- [ ] Veritabanı şemasını uygulayın: `supabase link --project-ref <proje>` sonra `supabase db push` (migration'lar `supabase/migrations`).

## 2. Site URL ve yönlendirme listesi

Authentication > URL Configuration:

- [ ] **Site URL**: canlı adres, ör. `https://kidspot.example`
- [ ] **Redirect URLs** (hepsini ekleyin):
  - `https://kidspot.example/auth/callback`
  - `https://kidspot.example/en/auth/callback`
  - (veya `https://kidspot.example/**`)
  - Önizleme/staging adresi varsa onun için de aynı iki yol.

Şifre sıfırlama, e-posta onayı, sihirli bağlantı ve OAuth dönüşleri bu listedeki adreslere gider; listede olmayan adres Site URL'ye düşer.

## 3. Google Cloud Console

- [ ] https://console.cloud.google.com > yeni proje (veya mevcut).
- [ ] APIs & Services > **OAuth consent screen**: uygulama adı KidSpot, destek e-postası, yetkili alan adları, gizlilik/kullanım koşulları bağlantıları. Yalnızca temel kapsamlar (`email`, `profile`, `openid`) yeterlidir. Yayınlama durumunu "In production" yapın.
- [ ] Credentials > **Create credentials > OAuth client ID** > Application type: **Web application**.
  - Authorized JavaScript origins: `https://kidspot.example`
  - **Authorized redirect URIs**: `https://<proje>.supabase.co/auth/v1/callback`
- [ ] **Client ID** ve **Client secret** değerlerini not edin.

## 4. Apple Developer (Sign in with Apple)

Apple Developer Program üyeliği (ücretli) gerekir. iOS mağazası için Apple ile giriş zorunludur.

- [ ] Certificates, Identifiers & Profiles > Identifiers > **App ID** oluşturun (veya mevcut uygulama kimliği) ve **Sign in with Apple** yeteneğini açın.
- [ ] Identifiers > **Services ID** oluşturun (ör. `com.kidspot.web`); bu, web için **client_id** olur. Sign in with Apple'ı etkinleştirip Configure'a girin:
  - Primary App ID: yukarıdaki App ID
  - Domains: `<proje>.supabase.co`
  - Return URLs: `https://<proje>.supabase.co/auth/v1/callback`
- [ ] Keys > yeni **Key** oluşturun, "Sign in with Apple" işaretleyin, App ID ile ilişkilendirin. `.p8` dosyasını indirin (bir kez indirilebilir), **Key ID** ve **Team ID** değerlerini not edin.
- [ ] **client secret JWT üretin.** Apple sabit bir secret vermez; `.p8` anahtarıyla imzalı bir JWT gerekir:
  - algoritma `ES256`, header `kid` = Key ID
  - payload: `iss` = Team ID, `iat` = şimdi, `exp` = en fazla 6 ay (15777000 sn), `aud` = `https://appleid.apple.com`, `sub` = Services ID
  - Supabase belgelerindeki "Generate a client secret" aracı veya kısa bir Node/`jose` betiği kullanılabilir.
- [ ] **Yenileme:** Apple bu secret'ı en fazla **6 ay** geçerli sayar. Süre dolunca Apple ile giriş sessizce bozulur. Takvime 5 ayda bir hatırlatma koyun, yeni JWT üretip Supabase panelindeki Secret alanını güncelleyin.

## 5. Supabase panelinde sağlayıcıları açma

Authentication > Sign In / Providers:

- [ ] **Google**: Enable; Client ID ve Client Secret yapıştırın. (Callback URL'yi kontrol edin: `https://<proje>.supabase.co/auth/v1/callback`.)
- [ ] **Apple**: Enable; Client IDs alanına Services ID'yi, Secret Key alanına 4. adımdaki JWT'yi yapıştırın.
- [ ] Authentication > Providers > Email: **Confirm email** açık kalsın.
- [ ] "Allow users with the same email to link" davranışını bilerek seçin: aynı e-postayla zaten şifreli hesabı olan kişi Google ile girerse Supabase hesapları birleştirir.

Yerel Supabase'te (`supabase/config.toml`) `[auth.external.google]` ve `[auth.external.apple]` bölümleri
`enabled = false` ve şu ortam değişkenlerini bekler (gerçek anahtarı **commit etmeyin**, `supabase/.env` gitignore'dadır):

```
SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID=
SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET=
SUPABASE_AUTH_EXTERNAL_APPLE_CLIENT_ID=
SUPABASE_AUTH_EXTERNAL_APPLE_SECRET=
```

Yerel redirect URI (`redirect_uri = ""` varsayılanı): `http://127.0.0.1:54321/auth/v1/callback`.
Yerelde denemek için ilgili bölümde `enabled = true` yapıp `npx supabase stop && npx supabase start` çalıştırın.

## 6. Web ortam değişkenleri (`apps/web`)

| Değişken | Değer |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | `https://<proje>.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | anon key |
| `NEXT_PUBLIC_SITE_URL` | `https://kidspot.example` |
| `NEXT_PUBLIC_API_URL` | API tabanı, ör. `https://api.kidspot.example/api/v1` |
| `NEXT_PUBLIC_AUTH_PROVIDERS` | `google,apple` (hangisi hazırsa; boş = düğmeler gizli) |

`NEXT_PUBLIC_*` değerleri derleme sırasında gömülür: değiştirince web'i yeniden derleyin/dağıtın.
Sağlayıcıyı Supabase'te açmadan `NEXT_PUBLIC_AUTH_PROVIDERS`'a eklemeyin; düğme "başlatılamadı" hatası verir.
`next.config.ts` içindeki CSP `connect-src`, `NEXT_PUBLIC_SUPABASE_URL` kaynağını zaten içerir.

## 7. API ortam değişkenleri (`services/api`)

- [ ] `SUPABASE_URL` = `https://<proje>.supabase.co`
- [ ] `SUPABASE_SERVICE_ROLE_KEY` = service_role key (**gizli**, yalnızca sunucuda)
- [ ] JWT doğrulaması için projenin JWT secret'ı (API'nin `.env.example`'ındaki ad neyse onu kullanın)

## 8. E-posta gönderimi (SMTP) — canlıya çıkmadan şart

Supabase'in yerleşik e-posta servisi yalnızca deneme içindir: **saatte çok az e-posta** (proje başına çok düşük limit),
yalnızca ekip üyelerine gönderim ve garanti yok. Üyelik onayı, sihirli bağlantı ve **şifre sıfırlama** e-postaları bu yüzden
canlıda kesinlikle kendi SMTP'nizle gönderilmelidir.

- [ ] Resend, Postmark, SES vb. hesabı açın; gönderen alan adını doğrulayın (SPF, DKIM, DMARC).
- [ ] Authentication > Emails > **SMTP Settings**: host, port, kullanıcı, şifre, gönderen adı/adresi (`no-reply@kidspot.example`).
- [ ] Authentication > Rate Limits: saatlik e-posta limitini beklenen trafiğe göre yükseltin.
- [ ] Authentication > Emails > Templates > **Reset Password**: `supabase/templates/recovery.html` içeriğini yapıştırın, konu: `KidSpot şifre sıfırlama / password reset`. (Yerelde şablon `config.toml` ile otomatik yüklenir; bulutta panelden elle girilir.)
- [ ] Aynı panelde "Confirm signup" ve "Magic Link" şablonlarını da Türkçe/İngilizce olarak güncelleyin (isteğe bağlı).

## 9. Doğrulama kontrol listesi

- [ ] `/giris` ve `/kayit` sayfalarında yalnızca açtığınız sağlayıcıların düğmeleri görünüyor.
- [ ] Google ile ilk giriş: onboarding formu (doğum yılı + onaylar) çıkıyor; 18 yaş altı reddediliyor.
- [ ] Apple ile giriş (gerçek cihaz/Safari): e-posta gizlenirse Apple relay adresi kayıtlı olur; bu normaldir.
- [ ] `/sifremi-unuttum` > e-posta geliyor > bağlantı `/sifre-yenile` sayfasına götürüyor.
- [ ] Süresi dolmuş/kullanılmış bağlantı anlaşılır hata gösteriyor.
