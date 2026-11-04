# KidSpot Mobile (Flutter)

## First-time setup

The Dart sources live in `lib/`; platform folders are generated:

```bash
cd apps/mobile
flutter create . --org com.kidspot --project-name kidspot_mobile
flutter pub get
```

`flutter create .` only adds missing platform folders — it will not overwrite
`lib/`, `pubspec.yaml` or `analysis_options.yaml`.

## Run against the local API

```bash
# Android emulator (10.0.2.2 = host loopback)
flutter run --dart-define=API_BASE_URL=http://10.0.2.2:3000/api/v1

# iOS simulator / desktop
flutter run --dart-define=API_BASE_URL=http://localhost:3000/api/v1
```

## Structure

```
lib/
├── app.dart                     # MaterialApp + theme + routing root
├── main.dart                    # composition root
├── core/
│   ├── config/app_config.dart   # --dart-define values
│   ├── network/api_client.dart  # JSON client, ApiException
│   └── theme/app_theme.dart     # Material 3 light/dark
└── features/
    ├── home/presentation/       # MVP list + search screen
    └── venues/
        ├── data/                # VenuesRepository
        └── domain/              # VenueSummary model
```

Auth (Supabase) and the map view are the next two verticals; both plug into
the same `ApiClient` without changing the repository contract.
