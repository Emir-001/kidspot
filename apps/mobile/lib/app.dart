import 'package:flutter/material.dart';

import 'core/theme/app_theme.dart';
import 'features/home/presentation/home_screen.dart';
import 'features/venues/data/venues_repository.dart';

class KidSpotApp extends StatelessWidget {
  const KidSpotApp({super.key, required this.venuesRepository});

  final VenuesRepository venuesRepository;

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'KidSpot',
      debugShowCheckedModeBanner: false,
      theme: AppTheme.light(),
      darkTheme: AppTheme.dark(),
      themeMode: ThemeMode.system,
      home: HomeScreen(repository: venuesRepository),
    );
  }
}
