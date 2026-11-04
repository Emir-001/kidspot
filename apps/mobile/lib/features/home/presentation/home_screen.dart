import 'package:flutter/material.dart';

import '../../../core/network/api_client.dart';
import '../../venues/data/venues_repository.dart';
import '../../venues/domain/venue_summary.dart';

/// MVP home: search field + venue list.
/// The map view lands next; this screen establishes the data flow and states
/// (loading / empty / error) that the map will reuse.
class HomeScreen extends StatefulWidget {
  const HomeScreen({super.key, required this.repository});

  final VenuesRepository repository;

  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends State<HomeScreen> {
  final TextEditingController _searchController = TextEditingController();
  List<VenueSummary> _venues = const [];
  bool _loading = true;
  String? _error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _searchController.dispose();
    super.dispose();
  }

  Future<void> _load([String? query]) async {
    setState(() {
      _loading = true;
      _error = null;
    });

    try {
      final results = query != null && query.trim().length >= 2
          ? await widget.repository.search(query.trim())
          : (await widget.repository.listVenues()).items;
      if (!mounted) return;
      setState(() {
        _venues = results;
        _loading = false;
      });
    } on ApiException catch (error) {
      if (!mounted) return;
      setState(() {
        _error = error.message;
        _loading = false;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _error = 'Bağlantı kurulamadı. İnternetini kontrol edip tekrar dene.';
        _loading = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('KidSpot'),
        bottom: PreferredSize(
          preferredSize: const Size.fromHeight(72),
          child: Padding(
            padding: const EdgeInsets.fromLTRB(16, 0, 16, 12),
            child: TextField(
              controller: _searchController,
              textInputAction: TextInputAction.search,
              onSubmitted: (value) => _load(value),
              decoration: InputDecoration(
                hintText: 'Çocuk dostu mekan ara…',
                prefixIcon: const Icon(Icons.search),
                suffixIcon: IconButton(
                  tooltip: 'Ara',
                  icon: const Icon(Icons.arrow_forward),
                  onPressed: () => _load(_searchController.text),
                ),
              ),
            ),
          ),
        ),
      ),
      body: RefreshIndicator(
        onRefresh: () => _load(_searchController.text),
        child: _buildBody(),
      ),
    );
  }

  Widget _buildBody() {
    if (_loading) {
      return const Center(child: CircularProgressIndicator());
    }

    if (_error != null) {
      return ListView(
        children: [
          const SizedBox(height: 120),
          Icon(Icons.cloud_off, size: 48, color: Theme.of(context).colorScheme.outline),
          const SizedBox(height: 12),
          Center(child: Text(_error!, textAlign: TextAlign.center)),
          const SizedBox(height: 16),
          Center(
            child: FilledButton.tonal(
              onPressed: () => _load(_searchController.text),
              child: const Text('Tekrar dene'),
            ),
          ),
        ],
      );
    }

    if (_venues.isEmpty) {
      return ListView(
        children: const [
          SizedBox(height: 140),
          Icon(Icons.child_care, size: 48),
          SizedBox(height: 12),
          Center(child: Text('Yakında burada mekanlar olacak.')),
        ],
      );
    }

    return ListView.separated(
      padding: const EdgeInsets.all(16),
      itemCount: _venues.length,
      separatorBuilder: (_, __) => const SizedBox(height: 12),
      itemBuilder: (context, index) => _VenueCard(venue: _venues[index]),
    );
  }
}

class _VenueCard extends StatelessWidget {
  const _VenueCard({required this.venue});

  final VenueSummary venue;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return Card(
      color: scheme.surfaceContainerHighest,
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Expanded(
                  child: Text(
                    venue.name,
                    style: Theme.of(context).textTheme.titleMedium,
                  ),
                ),
                if (venue.verified)
                  Icon(Icons.verified, size: 18, color: scheme.primary),
              ],
            ),
            const SizedBox(height: 6),
            Text(
              '${venue.city} · ${venue.ageLabel} · ${venue.priceRange}',
              style: Theme.of(context).textTheme.bodySmall,
            ),
            const SizedBox(height: 10),
            Row(
              children: [
                Icon(Icons.star, size: 18, color: scheme.tertiary),
                const SizedBox(width: 4),
                Text(venue.averageRating.toStringAsFixed(1)),
                const SizedBox(width: 4),
                Text('(${venue.reviewCount})', style: Theme.of(context).textTheme.bodySmall),
                const Spacer(),
                if (venue.distanceLabel.isNotEmpty) Text(venue.distanceLabel),
              ],
            ),
          ],
        ),
      ),
    );
  }
}
