import 'dart:convert';

import 'package:http/http.dart' as http;

import '../config/app_config.dart';

class ApiException implements Exception {
  ApiException(this.statusCode, this.message);

  final int statusCode;
  final String message;

  @override
  String toString() => 'ApiException($statusCode): $message';
}

/// Thin JSON client for the KidSpot API.
/// Auth tokens are supplied by the caller until the Supabase session layer
/// lands; the header contract is already in place.
class ApiClient {
  ApiClient({http.Client? httpClient, this.accessToken})
      : _http = httpClient ?? http.Client();

  final http.Client _http;
  final String? accessToken;

  Uri _uri(String path, [Map<String, dynamic>? query]) {
    final base = Uri.parse(AppConfig.apiBaseUrl);
    final cleaned = <String, String>{};
    query?.forEach((key, value) {
      if (value != null) cleaned[key] = value.toString();
    });
    return base.replace(
      path: '${base.path}$path',
      queryParameters: cleaned.isEmpty ? null : cleaned,
    );
  }

  Map<String, String> get _headers => {
        'Content-Type': 'application/json',
        if (accessToken != null) 'Authorization': 'Bearer $accessToken',
      };

  Future<dynamic> get(String path, {Map<String, dynamic>? query}) async {
    final response = await _http.get(_uri(path, query), headers: _headers);
    return _decode(response);
  }

  Future<dynamic> post(String path, {Object? body}) async {
    final response = await _http.post(
      _uri(path),
      headers: _headers,
      body: body == null ? null : jsonEncode(body),
    );
    return _decode(response);
  }

  Future<dynamic> patch(String path, {Object? body}) async {
    final response = await _http.patch(
      _uri(path),
      headers: _headers,
      body: body == null ? null : jsonEncode(body),
    );
    return _decode(response);
  }

  dynamic _decode(http.Response response) {
    final text = response.body;
    final decoded = text.isEmpty ? null : jsonDecode(text);
    if (response.statusCode >= 200 && response.statusCode < 300) {
      return decoded;
    }

    var message = 'Request failed';
    if (decoded is Map<String, dynamic>) {
      final raw = decoded['message'];
      message = raw is List ? raw.join(', ') : (raw?.toString() ?? message);
    }
    throw ApiException(response.statusCode, message);
  }

  void close() => _http.close();
}
