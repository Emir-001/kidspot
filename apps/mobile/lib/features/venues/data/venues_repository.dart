import '../../../core/network/api_client.dart';
import '../domain/venue_summary.dart';

class VenuePage {
  const VenuePage({
    required this.items,
    required this.page,
    required this.total,
    required this.hasMore,
  });

  final List<VenueSummary> items;
  final int page;
  final int total;
  final bool hasMore;

  factory VenuePage.fromJson(Map<String, dynamic> json) {
    final items = (json['items'] as List<dynamic>? ?? const [])
        .map((item) => VenueSummary.fromJson(item as Map<String, dynamic>))
        .toList();
    return VenuePage(
      items: items,
      page: (json['page'] as num?)?.toInt() ?? 1,
      total: (json['total'] as num?)?.toInt() ?? items.length,
      hasMore: json['hasMore'] as bool? ?? false,
    );
  }
}

class VenuesRepository {
  VenuesRepository(this._api);

  final ApiClient _api;

  Future<VenuePage> listVenues({
    int page = 1,
    int limit = 20,
    double? lat,
    double? lng,
    int? radiusMeters,
    int? age,
    String? venueType,
    bool? openNow,
  }) async {
    final data = await _api.get('/venues', query: {
      'page': page,
      'limit': limit,
      'lat': lat,
      'lng': lng,
      'radiusMeters': radiusMeters,
      'age': age,
      'venueType': venueType,
      'openNow': openNow,
    });
    return VenuePage.fromJson(data as Map<String, dynamic>);
  }

  Future<List<VenueSummary>> search(String query) async {
    final data = await _api.get('/search', query: {'q': query});
    final items = (data as Map<String, dynamic>)['items'] as List<dynamic>? ?? const [];
    return items
        .map((item) => VenueSummary.fromJson(item as Map<String, dynamic>))
        .toList();
  }
}
