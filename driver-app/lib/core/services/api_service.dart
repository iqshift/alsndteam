import 'dart:convert';
import 'package:dio/dio.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:driver_app/core/config/constants.dart';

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
  Future<Map<String, dynamic>> register({
    required String name,
    required String phone,
    required String password,
  }) async {
    final response = await _dio.post('/auth/register/driver', data: {
      'name': name,
      'phone': phone,
      'password': password,
    });
    _accessToken = response.data['accessToken'];
    _refreshToken = response.data['refreshToken'];
    await _saveTokens();
    return response.data;
  }

  Future<Map<String, dynamic>> login({
    required String phone,
    required String password,
  }) async {
    final response = await _dio.post('/auth/login', data: {
      'phone': phone,
      'password': password,
      'userType': 'driver',
    });
    _accessToken = response.data['accessToken'];
    _refreshToken = response.data['refreshToken'];
    await _saveTokens();
    return response.data;
  }

  Future<void> sendOtp(String phone) async {
    await _dio.post('/auth/otp/send', data: {'phone': phone});
  }

  Future<Map<String, dynamic>> verifyOtp({
    required String phone,
    required String code,
  }) async {
    final response = await _dio.post('/auth/otp/verify', data: {
      'phone': phone,
      'code': code,
      'userType': 'driver',
    });
    _accessToken = response.data['accessToken'];
    _refreshToken = response.data['refreshToken'];
    await _saveTokens();
    return response.data;
  }

  // ─── Profile ───
  Future<Map<String, dynamic>> getProfile() async {
    final response = await _dio.get('/drivers/profile');
    return response.data;
  }

  Future<void> updateProfilePhoto(String filePath) async {
    final formData = FormData.fromMap({
      'file': await MultipartFile.fromFile(
        filePath,
        filename: filePath.split('/').last,
      ),
    });
    await _dio.patch('/drivers/photo', data: formData);
  }

  // ─── Availability ───
  Future<void> updateAvailability(String status) async {
    await _dio.patch('/drivers/availability', data: {'status': status});
  }

  // ─── Location ───
  Future<void> updateLocation(double lat, double lng) async {
    await _dio.patch('/drivers/location', data: {'lat': lat, 'lng': lng});
  }

  // ─── Orders ───
  Future<List<dynamic>> getMyOrders() async {
    final response = await _dio.get('/orders/driver');
    return response.data;
  }

  Future<List<dynamic>> getPendingBroadcasts() async {
    final response = await _dio.get('/orders/driver/broadcasts');
    return response.data;
  }

  Future<Map<String, dynamic>> acceptOrder(String orderId) async {
    final response = await _dio.post('/orders/driver/accept', data: {
      'orderId': orderId,
      'response': 'accepted',
    });
    return response.data;
  }

  Future<void> rejectOrder(String orderId) async {
    await _dio.post('/orders/driver/reject', data: {
      'orderId': orderId,
      'response': 'rejected',
    });
  }

  Future<Map<String, dynamic>> updateOrderStatus(
      String orderId, String status) async {
    final response = await _dio.patch('/orders/driver/$orderId/status', data: {
      'status': status,
    });
    return response.data;
  }

  // ─── Wallet ───
  Future<Map<String, dynamic>> getBalance() async {
    final response = await _dio.get('/wallet/balance');
    return response.data;
  }

  Future<Map<String, dynamic>> recharge(String code) async {
    final response = await _dio.post('/wallet/recharge', data: {'code': code});
    return response.data;
  }

  Future<List<dynamic>> getTransactions() async {
    final response = await _dio.get('/wallet/transactions');
    return response.data;
  }

  // ─── Settings ───
  Future<Map<String, dynamic>> getPublicSettings() async {
    final response = await _dio.get('/settings/public');
    return response.data;
  }

  // ─── Support Chat ───
  Future<List<dynamic>> getSupportMessages() async {
    final response = await _dio.get('/support/messages');
    return response.data;
  }

  Future<Map<String, dynamic>> sendSupportMessage(String content) async {
    final response = await _dio.post('/support/messages', data: {'content': content});
    return response.data;
  }

  Future<String> uploadSupportImage(String filePath) async {
    final formData = FormData.fromMap({
      'file': await MultipartFile.fromFile(
        filePath,
        filename: filePath.split('/').last,
      ),
    });
    final response = await _dio.post('/support/upload', data: formData);
    return response.data['url'];
  }

  // ─── Logout ───
  Future<void> logout() async {
    await clearTokens();
  }

  // ─── FCM Token ───
  Future<void> registerFcmToken(String userId, String token) async {
    await _dio.post('/notifications/register-token', data: {
      'userId': userId,
      'userType': 'driver',
      'token': token,
    });
  }
}
