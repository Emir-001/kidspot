import 'package:flutter/material.dart';

import 'app.dart';
import 'core/network/api_client.dart';
import 'features/venues/data/venues_repository.dart';

void main() {
  final apiClient = ApiClient();
  runApp(KidSpotApp(venuesRepository: VenuesRepository(apiClient)));
}
