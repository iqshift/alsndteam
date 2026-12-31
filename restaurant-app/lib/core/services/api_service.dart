import 'dart:convert';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/foundation.dart';
import 'package:dio/dio.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:restaurant_app/core/config/constants.dart';

class ApiService {
  static const String baseUrl = AppConstants.baseUrl;
  late final Dio _dio;
  String? _accessToken;
  String? _refreshToken;
  final _secureStorage = const FlutterSecureStorage(
    aOptions: AndroidOptions(encryptedSharedPreferences: true),
  );

  bool _isRefreshing = false;
  bool _loggingOut = false;
  Future<void>? _tokenRegistration;
  bool get isLoggingOut => _loggingOut;
  final List<void Function(String?)> _refreshQueue = [];
  late final Dio _refreshDio;

  ApiService({Dio? dio, Dio? refreshDio}) {
    _dio = dio ??
        Dio(BaseOptions(
          baseUrl: baseUrl,
          connectTimeout: const Duration(seconds: 15),
          receiveTimeout: const Duration(seconds: 15),
        ));

    _refreshDio = refreshDio ??
        Dio(BaseOptions(
          baseUrl: baseUrl,
          connectTimeout: const Duration(seconds: 15),
          receiveTimeout: const Duration(seconds: 15),
        ));

    _dio.interceptors.add(InterceptorsWrapper(
      onRequest: (options, handler) {
        if (_accessToken != null) {
          options.headers['Authorization'] = 'Bearer $_accessToken';
        }
        handler.next(options);
      },
      onError: (error, handler) async {
        if (error.response?.statusCode == 401 &&
            _refreshToken != null &&
            error.requestOptions.extra['authRetried'] != true) {
          error.requestOptions.extra['authRetried'] = true;
          // إذا كان الطلب الفاشل هو نفسه طلب refresh التوكن، لا نكرره.
          if (error.requestOptions.path == '/auth/refresh') {
            return handler.next(error);
          }

          if (_isRefreshing) {
            // إضافة الطلب إلى طابور الانتظار ليتم حله فوراً بمجرد انتهاء التجديد
            _refreshQueue.add((newToken) {
              if (newToken == null) {
                handler.next(error);
                return;
              }
              error.requestOptions.headers['Authorization'] =
                  'Bearer $newToken';
              _dio.fetch(error.requestOptions).then(
                    (response) => handler.resolve(response),
                    onError: (err) => handler.next(err),
                  );
            });
            return;
          }

          _isRefreshing = true;
          try {
            final refreshingToken = _refreshToken;
            final response = await _refreshDio.post('/auth/refresh', data: {
              'refreshToken': refreshingToken,
            });

            if (_refreshToken == null || _refreshToken != refreshingToken) {
              throw StateError('Session ended while refreshing');
            }
            _accessToken = response.data['accessToken'];
            _refreshToken = response.data['refreshToken'];
            await _saveTokens();

            final token = _accessToken!;

            // حل الطلب الأصلي الذي فشل
            error.requestOptions.headers['Authorization'] = 'Bearer $token';
            try {
              final retryResponse = await _dio.fetch(error.requestOptions);
              handler.resolve(retryResponse);
            } catch (retryError) {
              handler.next(
                retryError is DioException ? retryError : error,
              );
            }

            // حل جميع الطلبات الأخرى المنتظرة في الطابور
            for (final callback in _refreshQueue) {
              callback(token);
            }
            _refreshQueue.clear();
          } catch (refreshError) {
            if (kDebugMode) {
              debugPrint('Token refresh failed: $refreshError');
            }
            for (final callback in _refreshQueue) {
              callback(null);
            }
            _refreshQueue.clear();
            handler.next(error);
          } finally {
            _isRefreshing = false;
          }
          return;
        }
        handler.next(error);
      },
    ));
  }

  // ─── Token & Profile Storage ───
  Future<void> _saveTokens() async {
    try {
      if (_accessToken != null) {
        await _secureStorage.write(key: 'access_token', value: _accessToken!);
      }
      if (_refreshToken != null) {
        await _secureStorage.write(key: 'refresh_token', value: _refreshToken!);
      }
    } catch (e) {
      if (kDebugMode) debugPrint('Failed to save auth tokens: $e');
    }
  }

  Future<void> loadTokens() async {
    try {
      _accessToken = await _secureStorage.read(key: 'access_token');
      _refreshToken = await _secureStorage.read(key: 'refresh_token');
    } catch (e) {
      if (kDebugMode) debugPrint('Failed to load auth tokens: $e');
    }
  }

  Future<void> clearTokens() async {
    _accessToken = null;
    _refreshToken = null;
    try {
      await _secureStorage.delete(key: 'access_token');
      await _secureStorage.delete(key: 'refresh_token');
      await _secureStorage.delete(key: 'user_profile');
    } catch (e) {
      if (kDebugMode) debugPrint('Failed to clear auth storage: $e');
    }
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
      if (kDebugMode) debugPrint('Failed to cache user profile: $e');
    }
  }

  Future<Map<String, dynamic>?> getCachedUser() async {
    try {
      final str = await _secureStorage.read(key: 'user_profile');
      if (str != null && str.isNotEmpty) {
        final decoded = jsonDecode(str);
        if (decoded is! Map<String, dynamic>) return null;

        if (decoded['user'] is Map<String, dynamic>) {
          return Map<String, dynamic>.from(decoded['user'] as Map);
        }

        // Backward compatibility for profiles saved before cache metadata.
        await saveCachedUser(decoded);
        return decoded;
      }
    } catch (e) {
      if (kDebugMode) debugPrint('Failed to read cached user profile: $e');
    }
    return null;
  }

  bool get isAuthenticated => _accessToken != null;

  // ─── Auth ───
  Future<Map<String, dynamic>> login({
    required String phone,
    required String password,
  }) async {
    final response = await _dio.post('/auth/login', data: {
      'phone': phone,
      'password': password,
      'userType': 'restaurant',
    });
    _accessToken = response.data['accessToken'];
    _refreshToken = response.data['refreshToken'];
    await _saveTokens();
    return response.data;
  }

  // ─── Guest/Public Registration Methods ───
  Future<Map<String, dynamic>> registerRestaurant({
    required String name,
    required String phone,
    required String password,
    required double lat,
    required double lng,
    required String businessType,
    String? imageUrl,
    String? restaurantZoneId,
    String? governorateId,
  }) async {
    final Map<String, dynamic> data = {
      'name': name,
      'phone': phone,
      'password': password,
      'lat': lat,
      'lng': lng,
      'businessType': businessType,
    };
    if (imageUrl != null && imageUrl.trim().isNotEmpty) {
      data['imageUrl'] = imageUrl;
    }
    if (restaurantZoneId != null && restaurantZoneId.trim().isNotEmpty) {
      data['restaurantZoneId'] = restaurantZoneId;
    }
    if (governorateId != null && governorateId.trim().isNotEmpty) {
      data['governorateId'] = governorateId;
    }

    final response = await _dio.post('/auth/register/restaurant', data: data);
    return response.data;
  }

  Future<Map<String, dynamic>> uploadLogo(String filePath) async {
    final formData = FormData.fromMap({
      'file': await MultipartFile.fromFile(filePath),
    });
    final response =
        await _dio.post('/auth/register/upload-logo', data: formData);
    return response.data;
  }

  Future<List<dynamic>> getPublicGovernorates() async {
    try {
      final response = await _dio.get('/governorates/public');
      return response.data;
    } catch (e) {
      if (kDebugMode) debugPrint('Failed to load public governorates: $e');
      return [];
    }
  }

  Future<List<dynamic>> getPublicRestaurantZones(
      {double? lat, double? lng, String? governorateId}) async {
    final queryParams = <String, String>{};
    if (lat != null) queryParams['lat'] = lat.toString();
    if (lng != null) queryParams['lng'] = lng.toString();
    if (governorateId != null && governorateId.isNotEmpty) {
      queryParams['governorateId'] = governorateId;
    }
    final response = await _dio.get(
      '/zones/restaurant-zones/all',
      queryParameters: queryParams.isNotEmpty ? queryParams : null,
    );
    return response.data;
  }

  // ─── Profile ───
  Future<Map<String, dynamic>> getProfile() async {
    final response = await _dio.get('/restaurants/profile');
    return response.data;
  }

  // ─── Zones ───
  Future<List<dynamic>> getZones() async {
    final response = await _dio.get('/restaurants/zones');
    return response.data;
  }

  // ─── Settings ───
  Future<Map<String, dynamic>> getRestaurantSettings() async {
    final response = await _dio.get('/restaurants/settings');
    return response.data;
  }

  Future<Map<String, dynamic>> getPublicSettings() async {
    final response = await _dio.get('/settings/public');
    return response.data;
  }

  // ─── Orders ───
  Future<Map<String, dynamic>> createOrder({
    required String customerPhone,
    required String customerAddress,
    String? nearestLandmark,
    required double orderValue,
    required String zoneId,
    String vehicleType = 'bike',
  }) async {
    final response = await _dio.post('/orders', data: {
      'customerPhone': customerPhone,
      'customerAddress': customerAddress,
      'nearestLandmark': nearestLandmark,
      'orderValue': orderValue,
      'zoneId': zoneId,
      'vehicleType': vehicleType,
    });
    return response.data;
  }

  Future<List<dynamic>> getMyOrders() async {
    final response = await _dio.get('/orders/restaurant');
    return response.data;
  }

  Future<void> cancelOrder(String orderId) async {
    await _dio.post('/orders/$orderId/cancel');
  }

  Future<Map<String, dynamic>> updateLocation({
    required double lat,
    required double lng,
  }) async {
    final response = await _dio.patch('/restaurants/location', data: {
      'lat': lat,
      'lng': lng,
    });
    return response.data;
  }

  // ─── Logout ───
  Future<void> logout() async {
    _loggingOut = true;
    try {
      try {
        await _tokenRegistration;
      } catch (_) {}
      final token = await _secureStorage.read(key: 'fcm_token');
      if (token != null && token.isNotEmpty) {
        try {
          await _dio
              .post('/notifications/unregister-token', data: {'token': token});
        } catch (e) {
          if (kDebugMode) debugPrint('FCM unregister failed: $e');
        }
      }
      try {
        await _secureStorage.write(key: 'delete_fcm_pending', value: 'true');
        await FirebaseMessaging.instance.deleteToken();
        await _secureStorage.delete(key: 'delete_fcm_pending');
      } catch (e) {
        if (kDebugMode) debugPrint('FCM token deletion failed: $e');
      }
    } catch (e) {
      if (kDebugMode) debugPrint('Notification logout cleanup failed: $e');
    } finally {
      await clearTokens();
      _loggingOut = false;
    }
  }

  // ─── FCM Token ───
  Future<void> finishPendingNotificationDeletion() async {
    if (await _secureStorage.read(key: 'delete_fcm_pending') == 'true') {
      await FirebaseMessaging.instance.deleteToken();
      await _secureStorage.delete(key: 'delete_fcm_pending');
    }
  }

  Future<void> registerFcmToken(String userId, String token) {
    if (_loggingOut || !isAuthenticated) return Future.value();
    final previous = _tokenRegistration;
    final operation = () async {
      try {
        await previous;
      } catch (_) {}
      if (_loggingOut || !isAuthenticated) return;
      await _registerFcmToken(userId, token);
    }();
    _tokenRegistration = operation;
    return operation;
  }

  Future<void> _registerFcmToken(String userId, String token) async {
    await _secureStorage.write(key: 'fcm_token', value: token);
    if (_loggingOut || !isAuthenticated) return;
    await _dio.post('/notifications/register-token', data: {
      'userId': userId,
      'userType': 'restaurant',
      'token': token,
    });
  }

  Future<Map<String, dynamic>> getBanners() async {
    final response = await _dio.get('/banners/restaurant');
    return response.data;
  }
}
