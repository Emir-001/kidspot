/**
 * Idempotent demo seed: one venue-owner account plus three Istanbul venues.
 * Run after `npm run db:migrate`.
 */
import { config as loadEnv } from 'dotenv';
import { Client } from 'pg';

loadEnv();

const OWNER_ID = '00000000-0000-4000-8000-000000000001';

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
  city: string;
  country: string;
  priceRange: string;
  indoor: boolean;
  outdoor: boolean;
  parking: boolean;
  babyChanging: boolean;
  accessible: boolean;
}

const VENUES: SeedVenue[] = [
  {
    id: '00000000-0000-4000-8000-000000000101',
    name: 'Pati Park Kafe',
    description:
      'Bahçeli, oyun alanı olan aile kafesi. Bebek bakım odası ve kapalı oyun alanı mevcuttur.',
    venueType: 'cafe',
    ageMin: 0,
    ageMax: 10,
    lat: 41.0431,
    lng: 29.0094,
    address: 'Beşiktaş, İstanbul',
    city: 'Istanbul',
    country: 'TR',
    priceRange: 'medium',
    indoor: true,
    outdoor: true,
    parking: false,
    babyChanging: true,
    accessible: true,
  },
  {
    id: '00000000-0000-4000-8000-000000000102',
    name: 'Minik Kaşifler Müzesi',
    description:
      '3-12 yaş için interaktif bilim ve keşif sergileri. Hafta sonu atölyeleri düzenlenir.',
    venueType: 'museum',
    ageMin: 3,
    ageMax: 12,
    lat: 41.0082,
    lng: 28.9784,
    address: 'Fatih, İstanbul',
    city: 'Istanbul',
    country: 'TR',
    priceRange: 'low',
    indoor: true,
    outdoor: false,
    parking: true,
    babyChanging: true,
    accessible: true,
  },
  {
    id: '00000000-0000-4000-8000-000000000103',
    name: 'Yeşil Vadi Oyun Parkı',
    description:
      'Ücretsiz açık hava oyun parkı. Gölgelik alanlar, su çeşmesi ve piknik masaları bulunur.',
    venueType: 'playground',
    ageMin: 0,
    ageMax: 12,
    lat: 41.0789,
    lng: 29.0501,
    address: 'Sarıyer, İstanbul',
    city: 'Istanbul',
    country: 'TR',
    priceRange: 'free',
    indoor: false,
    outdoor: true,
    parking: true,
    babyChanging: false,
    accessible: true,
  },
];

async function main(): Promise<void> {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('DATABASE_URL is not set.');
  }

  const client = new Client({ connectionString });
  await client.connect();

  try {
    await client.query('BEGIN');

    await client.query(
      `INSERT INTO users (id, email, display_name, role, locale, age_verified)
       VALUES ($1, $2, $3, 'venue_owner', 'tr', TRUE)
       ON CONFLICT (id) DO NOTHING`,
      [OWNER_ID, 'owner@kidspot.dev', 'Demo Venue Owner'],
    );

    for (const venue of VENUES) {
      await client.query(
        `INSERT INTO venues (
           id, owner_user_id, name, description, venue_type, age_min, age_max,
           location, address, city, country, price_range,
           has_parking, has_baby_changing, is_accessible, is_indoor, is_outdoor,
           status, verified
         ) VALUES (
           $1, $2, $3, $4, $5, $6, $7,
           ST_SetSRID(ST_MakePoint($9, $8), 4326)::geography,
           $10, $11, $12, $13,
           $14, $15, $16, $17, $18,
           'published', TRUE
         )
         ON CONFLICT (id) DO NOTHING`,
        [
          venue.id,
          OWNER_ID,
          venue.name,
          venue.description,
          venue.venueType,
          venue.ageMin,
          venue.ageMax,
          venue.lat,
          venue.lng,
          venue.address,
          venue.city,
          venue.country,
          venue.priceRange,
          venue.parking,
          venue.babyChanging,
          venue.accessible,
          venue.indoor,
          venue.outdoor,
        ],
      );

      for (let day = 0; day <= 6; day += 1) {
        const weekend = day === 0 || day === 6;
        await client.query(
          `INSERT INTO venue_hours (venue_id, day_of_week, opens_at, closes_at, is_closed)
           VALUES ($1, $2, $3, $4, FALSE)
           ON CONFLICT (venue_id, day_of_week) DO NOTHING`,
          [venue.id, day, weekend ? '10:00' : '09:00', weekend ? '19:00' : '18:00'],
        );
      }
    }

    await client.query('COMMIT');
    console.log(`Seeded ${VENUES.length} venues for owner ${OWNER_ID}.`);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    await client.end();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
