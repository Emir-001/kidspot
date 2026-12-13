# Veri erişim katmanı: TypeORM

Bu belge KidSpot API'sinin (`services/api`) veritabanına nasıl eriştiğini anlatır:
neden bir ORM kullandığımızı, hangi varlıkların (entity) olduğunu, ORM'in nasıl
yapılandırıldığını, ham SQL'in nerede ve neden kaldığını ve **eş zamanlı veri
erişiminin** (aynı anda birden fazla kullanıcının aynı veriye dokunması) nasıl
güvenli hale getirildiğini.

Kısa özet:

- Uygulama verisine erişim **TypeORM 0.3** ile yapılır (`@nestjs/typeorm` üzerinden).
- Şemanın tek doğru kaynağı hâlâ `src/database/migrations/*.sql` dosyalarıdır.
  TypeORM tabloları oluşturmaz/değiştirmez (`synchronize: false`).
- `npm run db:check-entities` entity tanımlarının veritabanıyla birebir aynı
  olduğunu doğrular; CI bunu her commit'te çalıştırır.
- Ham SQL yalnızca ORM'in karşılığı olmayan yerlerde kalır (PostGIS, tam metin
  arama, advisory lock, sağlık kontrolü, migration/seed/CLI scriptleri) ve her
  biri `// Raw SQL (allowed): <neden>` yorumuyla işaretlidir.

---

## 1. Neden TypeORM?

| İhtiyaç | TypeORM'in karşılığı |
|---|---|
| NestJS ile doğal entegrasyon | `@nestjs/typeorm`: `TypeOrmModule`, `@InjectDataSource()`, `@InjectRepository()` |
| Tablo = sınıf | Dekoratörlü entity sınıfları (`@Entity`, `@Column`, `@ManyToOne` ...) |
| Tip güvenli sorgular | `Repository` (`findOneBy`, `update`, `countBy` ...) ve `QueryBuilder` |
| Transaction | `dataSource.transaction(async (manager) => { ... })` |
| Pesimistik kilit | `.setLock('pessimistic_write')` → `SELECT ... FOR UPDATE` |
| PostgreSQL'e özgü özellikler | `geography` (PostGIS), `citext`, `text[]`, generated column, kısmi index desteği |
| Mevcut şemayı koruma | `synchronize: false` + şema farkı raporu (`createSchemaBuilder().log()`) |

Alternatifler kısaca: **Prisma** kendi şema dilini ve migration sistemini dayatıyor,
PostGIS `geography` tiplerini desteklemiyor (yalnızca `Unsupported(...)`);
mevcut SQL migration'larımızı ve PostGIS sorgularımızı korumak zorlaşırdı.
**Sequelize** NestJS'te daha az yaygın ve TypeScript tipleri zayıf. **MikroORM**
iyi bir seçenek ama ekosistemi ve NestJS dokümantasyonu TypeORM kadar geniş değil.
TypeORM ise hem mevcut şemaya entity eşlemeye hem de gerektiğinde QueryBuilder
içinde PostGIS ifadesi yazmaya izin verdiği için seçildi.

> Not: `@nestjs/typeorm` 12.x yalnızca ESM olarak yayımlandığı için (Jest
> CommonJS ortamında yüklenemiyor) NestJS 11 ile uyumlu **11.0.x** sürümü kullanılıyor.

---

## 2. Varlıklar (entity) ve ilişkiler

Her tablo için bir entity dosyası vardır: `services/api/src/database/entities/`.
`index.ts` hepsini dışa aktarır ve `ENTITIES` dizisini (12 sınıf) tanımlar.

| Entity | Tablo | Önemli noktalar |
|---|---|---|
| `User` | `users` | PK = Supabase auth kullanıcı id'si (uuid, üretilmez); `email` **citext** + `users_email_key` unique; `deleted_at` ile soft delete |
| `ConsentRecord` | `consent_records` | KVKK/GDPR rıza kayıtları; kullanıcı silinince CASCADE |
| `DeletionRequest` | `deletion_requests` | Hesap silme kuyruğu (30 gün sonra purge); bilinçli olarak FK yok (migration 013: denetim kaydı kullanıcıdan sonra da kalsın) |
| `Venue` | `venues` | `location` = PostGIS `geography(Point, 4326)`; `search_vector` = generated (STORED) tsvector; `price_amount`/`average_rating` numeric; `version` = `@VersionColumn` (iyimser kilit, migration 015) |
| `VenueHours` | `venue_hours` | Bileşik PK (`venue_id`, `day_of_week`) |
| `VenuePhoto` | `venue_photos` | Mekan fotoğrafları |
| `Review` | `reviews` | `reviews_venue_user_key`: kullanıcı başına mekan başına bir yorum; `helpful_count` sayacı |
| `ReviewHelpful` | `review_helpful` | Bileşik PK (`review_id`, `user_id`): bir kullanıcı bir yoruma bir kez oy verir |
| `ReviewPhoto` | `review_photos` | Moderasyonlu yorum fotoğrafları (`pending/approved/rejected`) |
| `Report` | `reports` | Şikayetler; hedef polimorfik (`target_type` + `target_id`, FK yok); `reports_reporter_target_key` unique |
| `WaitlistEntry` | `waitlist` | `email` citext unique |
| `ModerationAction` | `moderation_actions` | Admin kararlarının denetim kaydı |

Eşlemede uyulan kurallar:

- Sütun adları açıkça yazılır (`@Column({ name: 'created_at' })`), TypeScript tarafı camelCase.
- Nullability, varsayılan değerler, `CHECK` kısıtları, unique kısıtlar, index'ler ve
  FK adları migration'lardaki adlarla aynıdır (şema farkı kontrolü adla karşılaştırır).
- TypeORM'in ifade edemediği index'ler (GIN, trigram, ifade index'i, `DESC`)
  `@Index(name, { synchronize: false })` ile yalnızca belgelenir.
- Projede PostgreSQL `ENUM` tipi yok; durum alanları `TEXT + CHECK (...)` olarak
  tanımlı ve entity'de `@Check` ile aynen yansıtılır.

```mermaid
erDiagram
    USERS ||--o{ REVIEWS : "yazar (CASCADE)"
    USERS ||--o{ CONSENT_RECORDS : "rıza (CASCADE)"
    USERS ||--o{ REVIEW_HELPFUL : "oy verir (CASCADE)"
    USERS ||--o{ REVIEW_PHOTOS : "yükler (CASCADE)"
    USERS |o--o{ VENUES : "sahibi / doğrulayan (SET NULL)"
    USERS |o--o{ REPORTS : "şikayet eden (SET NULL)"
    USERS |o--o{ MODERATION_ACTIONS : "admin (SET NULL)"
    VENUES ||--o{ REVIEWS : "CASCADE"
    VENUES ||--o{ VENUE_HOURS : "CASCADE"
    VENUES ||--o{ VENUE_PHOTOS : "CASCADE"
    REVIEWS ||--o{ REVIEW_PHOTOS : "CASCADE"
    REVIEWS ||--o{ REVIEW_HELPFUL : "CASCADE"
    REPORTS }o..o| REVIEWS : "target_type='review' (FK yok)"
    REPORTS }o..o| REVIEW_PHOTOS : "target_type='photo' (FK yok)"
    REPORTS }o..o| VENUES : "target_type='venue' (FK yok)"
    DELETION_REQUESTS }o..o| USERS : "user_id (FK yok, denetim kaydı)"

    USERS {
        uuid id PK
        citext email UK
        text role
        timestamptz deleted_at
    }
    VENUES {
        uuid id PK
        varchar slug UK
        geography location
        tsvector search_vector
        numeric average_rating
    }
    REVIEWS {
        uuid id PK
        uuid venue_id FK
        uuid user_id FK
        smallint overall_rating
        int helpful_count
        text status
    }
    REVIEW_PHOTOS {
        uuid id PK
        uuid review_id FK
        text status
        text storage_path
    }
    REVIEW_HELPFUL {
        uuid review_id PK
        uuid user_id PK
    }
    REPORTS {
        uuid id PK
        text target_type
        uuid target_id
        text status
    }
    DELETION_REQUESTS {
        uuid id PK
        uuid user_id
        timestamptz scheduled_for
        int attempts
    }
```

(Kesik çizgiler veritabanında FK olmayan, uygulamanın join ile çözdüğü ilişkilerdir.)

---

## 3. DataSource yapılandırması

`services/api/src/database/data-source.ts` → `buildDataSourceOptions(env)`:

| Ayar | Değer | Neden |
|---|---|---|
| `url` | `DATABASE_URL` | Bağlantı dizesi ortam değişkeninden gelir, koda gömülmez |
| `ssl` | `databaseSslConfig(env)` (`ssl.ts`) | `DATABASE_SSL*` değişkenleri; önceki `pg` havuzuyla aynı TLS davranışı |
| `entities` | `ENTITIES` (12 sınıf) | |
| `synchronize` | `false` | Şemayı yalnızca SQL migration'ları değiştirir |
| `migrationsRun` | `false` | TypeORM migration'ları kullanılmaz |
| `installExtensions` | `false` | `postgis`, `pgcrypto`, `citext`, `pg_trgm` migration 001'de kurulur |
| `poolSize` | `DATABASE_POOL_MAX` (varsayılan 10) | Uygulamadaki **tek** bağlantı havuzu |
| `connectTimeoutMS` / `idleTimeoutMillis` | 5 s / 30 s | Önceki havuzla aynı |

`src/database/database.module.ts` bu ayarlarla `TypeOrmModule.forRootAsync(...)`
ve `TypeOrmModule.forFeature(ENTITIES)` yükler; modül `@Global` olduğu için
servisler `@InjectDataSource()` / `@InjectRepository(Entity)` ile erişir.

### Entity ↔ şema kontrolü (`npm run db:check-entities`)

`src/database/check-entities.ts`, migration'ları uygulanmış veritabanına bağlanır ve
`dataSource.driver.createSchemaBuilder().log()` ile "entity'lere göre şemayı
eşitlemek için çalıştırılacak SQL" listesini ister. Liste boş değilse farkları
yazdırır ve **sıfır olmayan kodla** çıkar. Beklenen çıktı:

```
Entities checked: 12. Pending schema changes: 0
```

CI'daki `api-db` işi (`.github/workflows/ci.yml`) migration'ları up → hepsini down →
tekrar up yaptıktan sonra bu kontrolü çalıştırır; yani bir migration eklenip
entity güncellenmezse (veya tersi) build kırılır. İzin listesi (`ALLOWED_QUERIES`)
boştur.

---

## 4. Ham SQL'in kaldığı yerler

Kural: ham SQL yalnızca ORM'in karşılığı olmayan durumlarda; kullanıcı girdisi
her zaman bağlı parametre (`:q`, `:lat`, `$1`) ile verilir, asla string birleştirme
yapılmaz. Her kullanım `// Raw SQL (allowed): <neden>` yorumuyla işaretlidir
(`grep -rn "Raw SQL (allowed)" services/api/src` hepsini listeler).

### Çalışan API içinde

| Dosya:satır | Ne | Neden ORM değil |
|---|---|---|
| `src/database/database.service.ts:17` | `SELECT version()` | Açılışta sunucu sürümünü loglamak (sorgu değil, teşhis) |
| `src/database/database.service.ts:24` | `SELECT 1` | Sağlık kontrolü (`/health`, `/health/ready`) DB ping |
| `src/database/database.service.ts:37` | `pg_try_advisory_lock($1)` | PostgreSQL advisory lock; ORM karşılığı yok |
| `src/database/database.service.ts:45` | `pg_advisory_unlock($1)` | Aynı bağlantıda kilidi bırakmak |
| `src/modules/search/search.service.ts:10` | `search_vector @@ to_tsquery('simple', :q)` (kelime başına önek: `word:* & word:*`) | PostgreSQL tam metin arama |
| `src/modules/search/search.service.ts:13` | `ts_rank(...)` | Tam metin arama sıralaması |
| `src/modules/search/search.service.ts:42` | `ST_Y/ST_X(v.location::geometry)` | PostGIS nokta → enlem/boylam |
| `src/modules/venues/venues.service.ts:24` | `ST_SetSRID(ST_MakePoint(:lng, :lat), 4326)::geography` | PostGIS arama noktası |
| `src/modules/venues/venues.service.ts:28` | `now() AT TIME ZONE v.timezone` | "Şu an açık mı" için her mekanın kendi saat dilimi |
| `src/modules/venues/venues.service.ts:69` | `ST_Y/ST_X(...)` | PostGIS nokta → enlem/boylam |
| `src/modules/venues/venues.service.ts:168` | `to_tsquery('simple', :q)` (kelime başına önek) | Tam metin arama filtresi |
| `src/modules/venues/venues.service.ts:186` | `kidspot_slugify(v.city) = kidspot_slugify(:city)` | Arama: şehir adı normalizasyonu (DB fonksiyonu, ifade index'i var) |
| `src/modules/venues/venues.service.ts:194` | `ST_DWithin(v.location, ..., :radius)` | PostGIS yarıçap filtresi (GIST index) |
| `src/modules/venues/venues.service.ts:210` | `ST_Distance(...)` | PostGIS mesafe (metre) |
| `src/modules/venues/venues.service.ts:247` | `kidspot_slugify(v.city)` | Şehir listesinde aynı slug anahtarı |

Bu ifadeler bağımsız sorgu değildir; QueryBuilder'ın `where/select` parçası olarak
kullanılır, sorgunun geri kalanını (join, filtre, sıralama, sayfalama) ORM kurar.

### API dışındaki scriptler

| Dosya:satır | Neden |
|---|---|
| `src/database/run-migrations.ts:10` | Migration çalıştırıcı: SQL dosyaları şemanın kaynağı |
| `src/database/seed.ts:14` | Demo verisi (sabit id'li `INSERT ... ON CONFLICT`, PostGIS noktaları) |
| `src/database/grant-admin.ts:29, 39, 41` | İlk admini atayan CLI |
| `src/database/check-entities.ts:37, 43` | Şema kontrol aracı (PostgreSQL kataloğundan generated column ifadesini okur) |

Bu scriptler kendi kısa ömürlü `pg` istemcisini kullanır; çalışan API'de ikinci
bir bağlantı havuzu **yoktur** (eski `DatabaseService` içindeki `pg.Pool` kaldırıldı).

---

## 5. Eş zamanlı veri erişimi

Aynı veriye aynı anda birden fazla istek geldiğinde tutarlılığı altı mekanizma sağlar:

1. **Transaction**: ilgili yazmalar ya hep birlikte ya hiç uygulanır
   (`dataSource.transaction(async (manager) => ...)`; içeride hata fırlarsa ROLLBACK).
2. **Pesimistik kilit** (`setLock('pessimistic_write')` → `SELECT ... FOR UPDATE`):
   okunan satır transaction bitene kadar kilitlenir; aynı satırı kilitlemek isteyen
   ikinci transaction **bekler**, sonra güncel değeri görür.
3. **Unique kısıtlar + hata eşleme**: "bir kez olmalı" kuralını veritabanı garanti eder;
   yarışı kaybeden isteğin INSERT'i `23505 unique_violation` alır, API bunu anlamlı
   bir **409** koduna çevirir. Ya da `ON CONFLICT DO NOTHING` (`.orIgnore()`) ile sessizce atlanır.
4. **Atomik sayaçlar**: `helpful_count = helpful_count + 1` gibi artışlar veritabanında
   hesaplanır (`set({ x: () => 'x + 1' })`); "oku, +1 yap, yaz" yapılmadığı için
   kayıp güncelleme (lost update) olmaz.
5. **Advisory lock**: birden çok API instance'ı ve CLI'dan aynı anda yalnızca bir
   purge işi çalışır.
6. **İyimser kilit (optimistic locking)**: `venues.version` (`@VersionColumn`). Düzenleyen
   kişi yüklediği `version`'ı geri gönderir; `UPDATE ... WHERE id = :id AND version = :version`
   0 satır etkilerse araya başka bir kayıt girmiştir → **409 `version_conflict`**. Kilit
   tutulmaz (kullanıcı formu dakikalarca açık tutabilir), çakışma yazma anında yakalanır.

Ayrıca puan ortalaması (`venues.average_rating/review_count`) bir veritabanı trigger'ında
hesaplanır; orada da pesimistik kilit kullanılır (migration 014, aşağıdaki ilk senaryo).

### Eski SQL → yeni ORM karşılığı

| Yer | Eski (ham SQL) | Yeni (TypeORM) |
|---|---|---|
| `admin.service.ts:397-405` fotoğraf kararı | `SELECT ... FROM review_photos p JOIN reviews r ... FOR UPDATE OF p` | `createQueryBuilder('p').innerJoin(...).setLock('pessimistic_write', undefined, ['p']).getOne()` |
| `admin.service.ts:546-554` şikayet çözme | `SELECT ... FROM reports rp WHERE ... FOR UPDATE` | `createQueryBuilder('rp')...setLock('pessimistic_write').getOne()` |
| `auth.service.ts:76-102` profil senkronu | `INSERT ... ON CONFLICT DO NOTHING` + `SELECT ... FOR UPDATE` | `.insert().orIgnore().returning(['id'])` + `.setLock('pessimistic_write')` |
| `reviews.service.ts:458-477` faydalı oyu | `INSERT INTO review_helpful ... ON CONFLICT DO NOTHING` + `UPDATE reviews SET helpful_count = helpful_count + 1` | `.insert().orIgnore()` + `.update(Review).set({ helpfulCount: () => 'helpful_count + 1' })` |
| `reviews.service.ts:307-308` yorum oluşturma | `INSERT INTO reviews` (23505 → 409) | `manager.insert(Review, ...)` (23505 → 409 `review_exists`) |
| `users.service.ts:118-140` hesap silme | `UPDATE users ... WHERE deleted_at IS NULL` + `INSERT deletion_requests` (tek transaction) | `.update(User).where('... deleted_at IS NULL')` + `.insert().into(DeletionRequest)` (aynı transaction) |
| `purge.service.ts:105-113, 134-136` | `attempts = attempts + 1` | `attempts: () => 'attempts + 1'` |
| `purge.service.ts:57` + `database.service.ts:34-50` | `pg_try_advisory_lock` (ayrı `pg` havuzundan bir bağlantıda) | Aynı SQL, TypeORM `QueryRunner`'ın tuttuğu tek bağlantıda |
| Admin kararları (`admin.service.ts:341, 467, 620`) | `BEGIN; UPDATE ...; INSERT moderation_actions; COMMIT` | `dataSource.transaction` içinde `manager.update` + `manager.insert(ModerationAction, ...)` |

### "İki kullanıcı aynı anda ... yaparsa ne olur?"

**İki ebeveyn aynı mekana aynı anda yorum yazarsa** (puan ortalaması, migration 014)
Her yorum INSERT'i (veya bir yorumun `published` yapılması) `reviews_rating_trigger` →
`refresh_venue_rating(venue_id)` fonksiyonunu çalıştırır; fonksiyon mekanın
`review_count` ve `average_rating` değerini yayınlanmış yorumlardan yeniden hesaplar.
*Sorun (004'teki hali):* READ COMMITTED'da iki transaction aynı anda yorum eklerse her
biri toplamı, diğerinin henüz commit edilmemiş yorumunu **görmeden** hesaplar. İkinci
`UPDATE venues` ilkinin satır kilidini bekler, sonra kendi eski (stale) değerini yazar:
son yazan kazanır, bir yorum sayımdan düşer (kayıp güncelleme).
*Çözüm (014):* fonksiyon önce mekan satırını kilitler
(`PERFORM 1 FROM venues WHERE id = p_venue_id FOR NO KEY UPDATE`), sonra hesaplar.
İkinci transaction kilidi bekler; kilit verildiğinde plpgsql'de READ COMMITTED altında
**her yeni ifade yeni bir snapshot** aldığı için sonraki `UPDATE`, ilk transaction'ın
commit edilmiş yorumunu görür. `FOR UPDATE` değil `FOR NO KEY UPDATE`: yorum INSERT'i
yabancı anahtar kontrolü yüzünden mekan satırında zaten `FOR KEY SHARE` tutar; `FOR UPDATE`
bununla çakışır ve iki eş zamanlı yorum birbirini kilitler (deadlock). `FOR NO KEY UPDATE`
yalnızca kendisiyle çakışır ve `UPDATE`'in zaten aldığı kilittir.
(Doğrulandı: `node services/api/scripts/race-rating.mjs 20 20`, 20 paralel bağlantı aynı
mekana aynı anda yorum ekler / 20 bekleyen yorumu aynı anda yayınlar, 20 tur: 004 ile
**0/20** tur doğru, ör. `stored count=1 | true count=20`; 014 ile **20/20** doğru. `FOR UPDATE`
denemesi `deadlock detected` verdi.)

**Mekan sahibi ve admin aynı mekanı aynı anda düzenlerse** (`PATCH /venues/:id`, migration 015)
İkisi de formu `GET /venues/:id` ile açar ve aynı `version`'ı (ör. 3) alır. İkisi de
`version: 3` ile kaydeder. Her istek tek bir koşullu `UPDATE` çalıştırır
(`venues.service.ts:482-498`):
`UPDATE venues SET ..., version = version + 1 WHERE id = :id AND version = 3`.
İlki satırı kilitleyip `version`'ı 4 yapar. İkincisi satır kilidini bekler; READ COMMITTED
altında PostgreSQL satırın güncel halinde `WHERE` koşulunu yeniden değerlendirir,
`version = 4` olduğu için **0 satır** eşleşir ve API `409 version_conflict` döner. Kaybeden
taraf sayfayı yenileyip değişikliğini tekrar uygular; kimsenin düzenlemesi sessizce
ezilmez. `version` gönderilmeyen istek `400` alır. Admin onayı gibi diğer TypeORM
güncellemeleri de `version`'ı artırır; puan trigger'ı (SQL) artırmaz, yani yorum gelmesi
düzenleme çakışması sayılmaz.
(Doğrulandı: canlı API'ye aynı `version` ile eş zamanlı iki `PATCH`, 20 turun 20'sinde bir
`200` + bir `409 version_conflict`; `version` başarılı her kayıtta tam 1 arttı.)

**İki admin aynı şikayeti aynı anda çözerse** (`resolveReport`)
İlk transaction şikayet satırını `FOR UPDATE` ile kilitler. İkincisi aynı satırı
okumaya çalışırken bekler. İlki içeriği kaldırıp şikayeti `resolved` yapıp commit
edince ikincisi devam eder, satırı **kapanmış** görür ve `409 report_closed` döner.
Sonuç: içerik bir kez kaldırılır, denetim kaydı bir kez yazılır.
(Elle doğrulandı: aynı anda gönderilen iki istekten biri `200`, diğeri `409 report_closed`
aldı; `moderation_actions` tablosunda tek kayıt oluştu.)

**İki admin aynı fotoğrafa aynı anda "reddet" ve "onayla" derse** (`decidePhoto`)
`FOR UPDATE OF p` yalnızca fotoğraf satırını kilitler (join'lenen yorum satırını değil,
böylece yorumla ilgili diğer işlemler gereksiz yere beklemez). Reddetme önce kazanırsa
storage dosyası silinir; onaylama bekledikten sonra durumu `rejected` görür ve
`409 photo_rejected` döner. Dosyası silinmiş bir fotoğraf asla "onaylı" hale gelmez.
(Elle doğrulandı: `200` + `409 photo_rejected`.)

**Bir kullanıcı iki sekmede aynı anda ilk kez giriş yaparsa** (`/auth/sync`)
İki istek de `INSERT ... ON CONFLICT DO NOTHING` dener. PostgreSQL ikinci INSERT'i
birincinin commit'ine kadar bekletir, sonra hiçbir şey eklemez. İkinci istek bunu
görünce satırı `FOR UPDATE` ile kilitleyip günceller. Sonuç: tek profil, tek set rıza
kaydı, iki istek de başarılı. Başka bir hesap aynı e-postayı kullanıyorsa
(`users_email_key`) `409 email_in_use` döner.

**Aynı kullanıcı aynı mekana aynı anda iki yorum gönderirse** (`create`)
İkisi de "zaten yorum var mı" kontrolünü geçebilir; ama `reviews_venue_user_key`
unique kısıtı ikinci INSERT'i reddeder (`23505`), API `409 review_exists` döner.
Kontrolü uygulama değil veritabanı yaptığı için yarış kazanılamaz.

**Bir yoruma çok sayıda kullanıcı aynı anda "faydalı" derse** (`markHelpful`)
Her oy `review_helpful` tablosuna (PK: `review_id, user_id`) eklenir; sayaç
`helpful_count = helpful_count + 1` ile veritabanında artırılır. 100 eş zamanlı oy
sayacı tam 100 artırır (oku-yaz yarışında bazı artışlar kaybolurdu). Aynı kullanıcı
çift tıklarsa ikinci INSERT `ON CONFLICT DO NOTHING` ile atlanır ve sayaç artmaz.

**Kullanıcı hesabını silerken aynı anda tekrar silme isteği gönderirse** (`requestDeletion`)
İlk `UPDATE users ... WHERE deleted_at IS NULL` satırı commit'e kadar kilitler.
İkinci istek bekler, sonra `deleted_at` dolu olduğu için hiçbir satırı eşleştirmez
ve ikinci bir silme kaydı oluşturmaz.

**İki API instance'ı (veya API + CLI) purge işini aynı anda başlatırsa** (`PurgeService.run`)
İkisi de `pg_try_advisory_lock(726001001)` dener; yalnızca biri kilidi alır, diğeri
beklemeden `{ locked: false }` döner ve hiçbir şey yapmaz. Kilit oturum seviyesindedir
ve bir `QueryRunner`'ın tuttuğu **tek bağlantıda** alınıp aynı bağlantıda bırakılır
(havuzdan rastgele bir bağlantıyla bırakmaya çalışmak işe yaramazdı). Her kullanıcının
silinmesi ayrıca kendi transaction'ında yapılır (`DELETE users` + `processed_at`
güncellemesi birlikte), yarıda kalan bir iş bir sonraki çalışmada tekrar denenir.

---

## 6. Doğrulama nasıl yapıldı?

- `npm run lint` / `npm test` / `npm run build` (`--workspace @kidspot/api`).
- Boş bir veritabanında migration'lar up → hepsi down → up, ardından
  `npm run db:check-entities` → `Pending schema changes: 0`, ardından seed.
- Eski (ham SQL) ve yeni (TypeORM) API aynı veritabanına bağlanıp 242 GET isteği
  karşılaştırıldı: yanıtlar alan adı, `null`, sayı/string tipleri dahil birebir aynı.
- `scripts/e2e-auth-review.mjs` ve `scripts/e2e-moderation.mjs` uçtan uca senaryoları.
- `scripts/race-rating.mjs`: puan ortalaması yarışı (N paralel bağlantı, migration 014 öncesi/sonrası).
- Birim testleri `test/orm-mock.ts` ile DataSource/Repository/QueryBuilder'ı taklit eder;
  kilit (`setLock`), `orIgnore`, `returning`, atomik artış ifadeleri test edilir.
