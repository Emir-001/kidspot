class VenueSummary {
  const VenueSummary({
    required this.id,
    required this.name,
    required this.venueType,
    required this.city,
    required this.country,
    required this.ageMin,
    required this.ageMax,
    required this.priceRange,
    required this.averageRating,
    required this.reviewCount,
    required this.lat,
    required this.lng,
    this.distanceMeters,
    this.isOpenNow,
    this.photoUrl,
    this.verified = false,
  });

  final String id;
  final String name;
  final String venueType;
  final String city;
  final String country;
  final int ageMin;
  final int ageMax;
  final String priceRange;
  final double averageRating;
  final int reviewCount;
  final double lat;
  final double lng;
  final int? distanceMeters;
  final bool? isOpenNow;
  final String? photoUrl;
  final bool verified;

  factory VenueSummary.fromJson(Map<String, dynamic> json) {
    return VenueSummary(
      id: json['id'] as String,
      name: json['name'] as String,
      venueType: json['venueType'] as String,
      city: json['city'] as String,
      country: json['country'] as String,
      ageMin: (json['ageMin'] as num).toInt(),
      ageMax: (json['ageMax'] as num).toInt(),
      priceRange: json['priceRange'] as String,
      averageRating: (json['averageRating'] as num?)?.toDouble() ?? 0,
      reviewCount: (json['reviewCount'] as num?)?.toInt() ?? 0,
      lat: (json['lat'] as num).toDouble(),
      lng: (json['lng'] as num).toDouble(),
      distanceMeters: (json['distanceMeters'] as num?)?.toInt(),
      isOpenNow: json['isOpenNow'] as bool?,
      photoUrl: json['photoUrl'] as String?,
      verified: json['verified'] as bool? ?? false,
    );
  }

  String get ageLabel => '$ageMin-$ageMax yaş';

  String get distanceLabel {
    final meters = distanceMeters;
    if (meters == null) return '';
    if (meters < 1000) return '$meters m';
    return '${(meters / 1000).toStringAsFixed(1)} km';
  }
}
