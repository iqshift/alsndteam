import 'dart:convert';

import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:pos_app/core/config/constants.dart';

class ApiService {
  static const String baseUrl = AppConstants.baseUrl;
  late final Dio _dio;
  String? _accessToken;
  String? _refreshToken;
  final _secureStorage = const FlutterSecureStorage();

  bool _isRefreshing = false;
  final List<void Function(String?)> _refreshQueue = [];
  late final Dio _refreshDio;

  ApiService() {
    _dio = Dio(
      BaseOptions(
        baseUrl: baseUrl,
        connectTimeout: const Duration(seconds: 10),
        receiveTimeout: const Duration(seconds: 10),
      ),
    );

    _refreshDio = Dio(
      BaseOptions(
        baseUrl: baseUrl,
        connectTimeout: const Duration(seconds: 10),
        receiveTimeout: const Duration(seconds: 10),
      ),
    );

    _dio.interceptors.add(
      InterceptorsWrapper(
        onRequest: (options, handler) {
          if (_accessToken != null) {
            options.headers['Authorization'] = 'Bearer $_accessToken';
          }
          return handler.next(options);
        },
        onError: (DioException e, handler) async {
          if (e.response?.statusCode == 401 &&
              _refreshToken != null &&
              !e.requestOptions.path.contains('login')) {
            if (e.requestOptions.path == '/auth/refresh') {
              return handler.next(e);
            }

            if (_isRefreshing) {
              _refreshQueue.add((newToken) {
                if (newToken == null) {
                  handler.next(e);
                  return;
                }
                e.requestOptions.headers['Authorization'] = 'Bearer $newToken';
                _dio
                    .fetch(e.requestOptions)
                    .then(
                      (response) => handler.resolve(response),
                      onError: (err) => handler.next(err),
                    );
              });
              return;
            }

            _isRefreshing = true;
            try {
              final response = await _refreshDio.post(
                '/auth/refresh',
                data: {'refreshToken': _refreshToken},
              );

              final newAccessToken = response.data['accessToken'];
              final newRefreshToken = response.data['refreshToken'];
              await _saveTokens(newAccessToken, newRefreshToken);

              e.requestOptions.headers['Authorization'] =
                  'Bearer $newAccessToken';
              try {
                final retryResponse = await _dio.fetch(e.requestOptions);
                handler.resolve(retryResponse);
              } catch (retryError) {
                handler.next(retryError is DioException ? retryError : e);
              }

              for (final callback in _refreshQueue) {
                callback(newAccessToken);
              }
              _refreshQueue.clear();
            } catch (refreshError) {
              if (kDebugMode) {
                debugPrint('POS token refresh failed: $refreshError');
              }
              for (final callback in _refreshQueue) {
                callback(null);
              }
              _refreshQueue.clear();
              handler.next(e);
            } finally {
              _isRefreshing = false;
            }
            return;
          }
          return handler.next(e);
        },
      ),
    );
  }

  Future<void> init() async {
    try {
      _accessToken = await _secureStorage.read(key: 'access_token');
      _refreshToken = await _secureStorage.read(key: 'refresh_token');
    } catch (e) {
      if (kDebugMode) debugPrint('Failed to load POS tokens: $e');
    }
  }

  bool get isAuthenticated => _accessToken != null;

  Future<void> login(String phone, String password) async {
    final response = await _dio.post(
      '/auth/login',
      data: {'phone': phone, 'password': password, 'userType': 'employee'},
    );

    final accessToken = response.data['accessToken'];
    final refreshToken = response.data['refreshToken'];

    await _saveTokens(accessToken, refreshToken);
  }

  Future<void> logout() async {
    _accessToken = null;
    _refreshToken = null;
    await Future.wait([
      _secureStorage.delete(key: 'access_token'),
      _secureStorage.delete(key: 'refresh_token'),
      _secureStorage.delete(key: 'user_profile'),
    ]);
  }

  Future<Map<String, dynamic>> getProfile() async {
    final response = await _dio.get('/employees/profile');
    return response.data;
  }

  Future<Map<String, dynamic>> createCode(double value) async {
    final response = await _dio.post(
      '/employees/codes',
      data: {'value': value},
    );
    return response.data;
  }

  Future<List<Map<String, dynamic>>> getMyCodesToday() async {
    final response = await _dio.get('/employees/my-codes');
    return List<Map<String, dynamic>>.from(response.data);
  }

  Future<void> _saveTokens(String accessToken, String refreshToken) async {
    _accessToken = accessToken;
    _refreshToken = refreshToken;
    await Future.wait([
      _secureStorage.write(key: 'access_token', value: accessToken),
      _secureStorage.write(key: 'refresh_token', value: refreshToken),
    ]);
  }

  Future<void> saveCachedUser(Map<String, dynamic> user) async {
    try {
      await _secureStorage.write(
        key: 'user_profile',
        value: jsonEncode({
          'cachedAt': DateTime.now().toUtc().toIso8601String(),
          'user': user,
        }),
      );
    } catch (e) {
      if (kDebugMode) debugPrint('Failed to cache POS user: $e');
    }
  }

  Future<Map<String, dynamic>?> getCachedUser() async {
    try {
      final raw = await _secureStorage.read(key: 'user_profile');
      if (raw == null || raw.isEmpty) return null;
      final decoded = jsonDecode(raw);
      if (decoded is! Map<String, dynamic>) return null;
      if (decoded['user'] is Map<String, dynamic>) {
        return Map<String, dynamic>.from(decoded['user'] as Map);
      }
      await saveCachedUser(decoded);
      return decoded;
    } catch (e) {
      if (kDebugMode) debugPrint('Failed to read cached POS user: $e');
      return null;
    }
  }

  // ─── Settings ───
  Future<Map<String, dynamic>> getPublicSettings() async {
    final response = await _dio.get('/settings/public');
    return response.data;
  }
}
