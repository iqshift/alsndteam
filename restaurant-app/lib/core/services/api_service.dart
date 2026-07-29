import 'dart:convert';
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
  final List<void Function(String)> _refreshQueue = [];
  late final Dio _refreshDio;

  ApiService() {
    _dio = Dio(BaseOptions(
      baseUrl: baseUrl,
      connectTimeout: const Duration(seconds: 15),
      receiveTimeout: const Duration(seconds: 15),
    ));

    _refreshDio = Dio(BaseOptions(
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
        if (error.response?.statusCode == 401 && _refreshToken != null) {
          // إذا كان الطلب الفاشل هو نفسه طلب refresh التوكن، لا نكرره ونقوم بالخروج مباشرة
          if (error.requestOptions.path == '/auth/refresh') {
            await clearTokens();
            return handler.next(error);
          }

          if (_isRefreshing) {
            // إضافة الطلب إلى طابور الانتظار ليتم حله فوراً بمجرد انتهاء التجديد
            _refreshQueue.add((newToken) {
              error.requestOptions.headers['Authorization'] = 'Bearer $newToken';
              _dio.fetch(error.requestOptions).then(
                (response) => handler.resolve(response),
                onError: (err) => handler.next(err),
              );
            });
            return;
          }

          _isRefreshing = true;
          try {
            final response = await _refreshDio.post('/auth/refresh', data: {
              'refreshToken': _refreshToken,
            });
            
            _accessToken = response.data['accessToken'];
            _refreshToken = response.data['refreshToken'];
            await _saveTokens();

            final token = _accessToken!;
            
            // حل الطلب الأصلي الذي فشل
            error.requestOptions.headers['Authorization'] = 'Bearer $token';
            final retryResponse = await _dio.fetch(error.requestOptions);
            handler.resolve(retryResponse);

            // حل جميع الطلبات الأخرى المنتظرة في الطابور
            for (final callback in _refreshQueue) {
              callback(token);
            }
            _refreshQueue.clear();
          } catch (_) {
            await clearTokens();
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
    } catch (_) {}
  }

  Future<void> loadTokens() async {
    try {
      _accessToken = await _secureStorage.read(key: 'access_token');
      _refreshToken = await _secureStorage.read(key: 'refresh_token');
    } catch (_) {}
  }

  Future<void> clearTokens() async {
    _accessToken = null;
    _refreshToken = null;
    try {
      await _secureStorage.delete(key: 'access_token');
      await _secureStorage.delete(key: 'refresh_token');
      await _secureStorage.delete(key: 'user_profile');
    } catch (_) {}
  }

  Future<void> saveCachedUser(Map<String, dynamic> user) async {
    try {
      await _secureStorage.write(key: 'user_profile', value: jsonEncode(user));
    } catch (_) {}
  }

  Future<Map<String, dynamic>?> getCachedUser() async {
    try {
      final str = await _secureStorage.read(key: 'user_profile');
      if (str != null && str.isNotEmpty) {
        return jsonDecode(str) as Map<String, dynamic>;
      }
    } catch (_) {}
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

    final response = await _dio.post('/auth/register/restaurant', data: data);
    return response.data;
  }


  Future<Map<String, dynamic>> uploadLogo(String filePath) async {
    final formData = FormData.fromMap({
      'file': await MultipartFile.fromFile(filePath),
    });
    final response = await _dio.post('/auth/register/upload-logo', data: formData);
    return response.data;
  }

  Future<List<dynamic>> getPublicRestaurantZones() async {
    final response = await _dio.get('/zones/restaurant-zones/all');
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
  }) async {
    final response = await _dio.post('/orders', data: {
      'customerPhone': customerPhone,
      'customerAddress': customerAddress,
      'nearestLandmark': nearestLandmark,
      'orderValue': orderValue,
      'zoneId': zoneId,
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
    await clearTokens();
  }

  // ─── FCM Token ───
  Future<void> registerFcmToken(String userId, String token) async {
    await _dio.post('/notifications/register-token', data: {
      'userId': userId,
      'userType': 'restaurant',
      'token': token,
    });
  }
}
