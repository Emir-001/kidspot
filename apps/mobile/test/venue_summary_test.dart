import 'package:flutter_test/flutter_test.dart';
import 'package:kidspot_mobile/features/venues/domain/venue_summary.dart';

void main() {
  Map<String, dynamic> json({Object? distance}) => {
        'id': '6f2e1e3a-0000-4000-8000-000000000001',
        'name': 'Pati Park Kafe',
        'venueType': 'cafe',
        'city': 'Istanbul',
        'country': 'TR',
        'ageMin': 0,
        'ageMax': 8,
        'priceRange': 'medium',
        'averageRating': 4.5,
        'reviewCount': 12,
        'lat': 41.04,
        'lng': 29.0,
        'distanceMeters': distance,
        'isOpenNow': true,
      };

  test('parses the API payload', () {
    final venue = VenueSummary.fromJson(json(distance: 850));

    expect(venue.name, 'Pati Park Kafe');
    expect(venue.ageLabel, '0-8 yaş');
    expect(venue.distanceLabel, '850 m');
    expect(venue.isOpenNow, isTrue);
  });

  test('omits the distance label when the API has no origin', () {
    expect(VenueSummary.fromJson(json()).distanceLabel, '');
  });

  test('formats distances above a kilometre', () {
    expect(VenueSummary.fromJson(json(distance: 2340)).distanceLabel, '2.3 km');
  });
}
