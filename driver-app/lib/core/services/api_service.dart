import 'dart:async';
import 'dart:convert';
import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:driver_app/core/services/home_tab_store.dart';
import 'package:driver_app/core/config/constants.dart';
import 'package:driver_app/core/services/startup_probe.dart';

class ApiService {
  static const _launchProfileKey = 'driver_launch_profile_v1';
  static const _ordersCacheVersion = 1;
  static const String baseUrl = AppConstants.baseUrl;
  late final Dio _dio;
  String? _accessToken;
  String? _refreshToken;
  String? _cachedDriverId;
  final FlutterSecureStorage _secureStorage;
  Future<String?>? _refreshFuture;
  int _sessionGeneration = 0;
  int get sessionGeneration => _sessionGeneration;
  final _sessionExpired = StreamController<void>.broadcast();
  Stream<void> get onSessionExpired => _sessionExpired.stream;
  late final Dio _refreshDio;

  ApiService({Dio? dio, Dio? refreshDio, FlutterSecureStorage? storage})
      : _secureStorage = storage ??
            const FlutterSecureStorage(
              aOptions: AndroidOptions(encryptedSharedPreferences: true),
            ) {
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

    _refreshDio.interceptors.add(InterceptorsWrapper(
      onRequest: (options, handler) {
        StartupProbe.request(options.method, options.path);
        handler.next(options);
      },
    ));

    _dio.interceptors.add(InterceptorsWrapper(
      onRequest: (options, handler) {
        StartupProbe.request(options.method, options.path);
        if (_accessToken != null) {
          options.headers['Authorization'] = 'Bearer $_accessToken';
        }
        handler.next(options);
      },
      onError: (error, handler) async {
        final request = error.requestOptions;
        if (error.response?.statusCode != 401 ||
            request.path.startsWith('/auth/')) {
          return handler.next(error);
        }
        final generation = _sessionGeneration;
        if (request.extra['authRetried'] == true || _refreshToken == null) {
          await _expireSession();
          return handler.next(error);
        }
        try {
          final sentToken = request.headers['Authorization'];
          String? token;
          if (_accessToken != null && sentToken != 'Bearer $_accessToken') {
            token = _accessToken;
          } else {
            final refresh = _refreshFuture ??= _refreshAccessToken();
            try {
              token = await refresh;
            } finally {
              if (identical(_refreshFuture, refresh)) _refreshFuture = null;
            }
          }
          if (generation != _sessionGeneration || token == null) {
            return handler.next(error);
          }
          request.extra['authRetried'] = true;
          request.headers['Authorization'] = 'Bearer $token';
          handler.resolve(await _dio.fetch(request));
        } on DioException catch (retryError) {
          handler.next(retryError);
        } catch (_) {
          handler.next(error);
        }
      },
    ));
  }

  Future<String?> _refreshAccessToken() async {
    final generation = _sessionGeneration;
    try {
      final response = await _refreshDio.post('/auth/refresh', data: {
        'refreshToken': _refreshToken,
      });
      if (generation != _sessionGeneration) return null;
      final access = response.data['accessToken'];
      final refresh = response.data['refreshToken'];
      if (access is! String ||
          access.isEmpty ||
          refresh is! String ||
          refresh.isEmpty) {
        throw const FormatException('Invalid token response');
      }
      _accessToken = access;
      _refreshToken = refresh;
      await _saveTokens();
      return access;
    } on DioException catch (error) {
      if (generation == _sessionGeneration &&
          error.response?.statusCode == 401) {
        await _expireSession();
      }
      rethrow;
    }
  }

  Future<void> _expireSession() async {
    if (_accessToken == null && _refreshToken == null) return;
    await clearTokens();
    _sessionExpired.add(null);
  }

  Future<void> saveCachedOrders(List<dynamic> orders) async {
    final id = _cachedDriverId ?? (await getCachedUser())?['id']?.toString();
    if (id == null || id.isEmpty) return;
    await _secureStorage.write(
        key: 'driver_orders',
        value: jsonEncode({
          'version': _ordersCacheVersion,
          'userId': id,
          'orders': orders,
        }));
  }

  Future<List<dynamic>> getCachedOrders() async {
    try {
      final id = _cachedDriverId ?? (await getCachedUser())?['id']?.toString();
      final raw = await _secureStorage.read(key: 'driver_orders');
      if (raw == null || id == null) return [];
      final data = jsonDecode(raw);
      if (data is Map &&
          data['version'] == _ordersCacheVersion &&
          data['userId']?.toString() == id &&
          data['orders'] is List) {
        return List<dynamic>.from(data['orders']);
      }
    } catch (_) {}
    return [];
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
      Future<String?> timedRead(String key) async {
        final timer = Stopwatch()..start();
        try {
          return await _secureStorage.read(key: key);
        } finally {
          StartupProbe.duration('secure_${key}_read', timer.elapsed);
        }
      }

      final tokens = await Future.wait([
        timedRead('access_token'),
        timedRead('refresh_token'),
      ]);
      _accessToken = tokens[0];
      _refreshToken = tokens[1];
    } catch (e) {
      if (kDebugMode) debugPrint('Failed to load auth tokens: $e');
    }
  }

  /// One local read path for the launch session and its cached driver profile.
  Future<({bool hasToken, Map<String, dynamic>? profile})>
      readCachedSession() async {
    final timer = Stopwatch()..start();
    try {
      try {
        final readTimer = Stopwatch()..start();
        final values = await _secureStorage.readAll();
        StartupProbe.duration('secure_all_keys_read', readTimer.elapsed);
        _accessToken = values['access_token'];
        _refreshToken = values['refresh_token'];
        if (isAuthenticated) {
          final profile = _decodeCachedUser(values['user_profile']);
          if (profile != null) {
            _cachedDriverId = profile['id']?.toString();
            return (hasToken: true, profile: profile);
          }
        }
      } catch (_) {
        // A damaged unrelated cache entry must not block the credentials.
        await loadTokens();
      }
      if (!isAuthenticated) return (hasToken: false, profile: null);
      final prefs = await SharedPreferences.getInstance();
      final launchProfile =
          _decodeCachedUser(prefs.getString(_launchProfileKey));
      if (launchProfile != null) {
        _cachedDriverId = launchProfile['id']?.toString();
        return (hasToken: true, profile: launchProfile);
      }
      // Migrate existing installations once; detailed profile stays encrypted.
      final profile = await getCachedUser();
      if (profile != null) await _saveLaunchProfile(profile);
      return (hasToken: true, profile: profile);
    } finally {
      StartupProbe.duration('cached_session_total', timer.elapsed);
    }
  }

  Future<void> clearTokens() async {
    _sessionGeneration++;
    _accessToken = null;
    _refreshToken = null;
    _cachedDriverId = null;
    _refreshFuture = null;
    try {
      await _secureStorage.delete(key: 'access_token');
      await _secureStorage.delete(key: 'refresh_token');
      await _secureStorage.delete(key: 'user_profile');
      await _secureStorage.delete(key: 'driver_orders');
    } catch (e) {
      if (kDebugMode) debugPrint('Failed to clear auth storage: $e');
    }
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.remove(_launchProfileKey);
      await HomeTabStore.clear();
    } catch (e) {
      if (kDebugMode) debugPrint('Failed to clear launch profile: $e');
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
      await _saveLaunchProfile(user);
    } catch (e) {
      if (kDebugMode) debugPrint('Failed to cache user profile: $e');
    }
  }

  Future<void> _saveLaunchProfile(Map<String, dynamic> user) async {
    final id = user['id']?.toString();
    if (id == null || id.isEmpty) return;
    _cachedDriverId = id;
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(
        _launchProfileKey,
        jsonEncode({
          'id': id,
          'name': user['name'],
          'photo': user['photo'],
          'availabilityStatus': user['availabilityStatus'],
          'isGovernorateSupported': user['isGovernorateSupported'],
          'unsupportedGovDriverTitle': user['unsupportedGovDriverTitle'],
          'unsupportedGovDriverSub': user['unsupportedGovDriverSub'],
        }));
  }

  Future<Map<String, dynamic>?> getCachedUser() async {
    try {
      final readTimer = Stopwatch()..start();
      final str = await _secureStorage.read(key: 'user_profile');
      StartupProbe.duration('secure_profile_read', readTimer.elapsed);
      return _decodeCachedUser(str);
    } catch (e) {
      if (kDebugMode) debugPrint('Failed to read cached user profile: $e');
    }
    return null;
  }

  Map<String, dynamic>? _decodeCachedUser(String? raw) {
    if (raw == null || raw.isEmpty) return null;
    final timer = Stopwatch()..start();
    try {
      final decoded = jsonDecode(raw);
      if (decoded is! Map) return null;
      final user = decoded['user'];
      if (user is Map) return Map<String, dynamic>.from(user);
      // Older versions stored the profile without a metadata wrapper.
      return Map<String, dynamic>.from(decoded);
    } finally {
      StartupProbe.duration('profile_json_decode', timer.elapsed);
    }
  }

  bool get isAuthenticated => _accessToken != null;

  // ─── Auth ───
  Future<List<dynamic>> getPublicGovernorates() async {
    try {
      final response = await _dio.get('/governorates/public');
      return response.data as List<dynamic>;
    } catch (_) {
      return [];
    }
  }

  Future<Map<String, dynamic>> register({
    required String name,
    required String phone,
    required String password,
    String? governorateId,
    String vehicleType = 'bike',
  }) async {
    final response = await _dio.post('/auth/register/driver', data: {
      'name': name,
      'phone': phone,
      'password': password,
      if (governorateId != null && governorateId.isNotEmpty)
        'governorateId': governorateId,
      'vehicleType': vehicleType,
    });
    await clearTokens();
    _accessToken = response.data['accessToken'];
    _refreshToken = response.data['refreshToken'];
    await _saveTokens();
    if (response.data is Map && response.data['registrationBonus'] is Map) {
      try {
        final prefs = await SharedPreferences.getInstance();
        await prefs.setString(
          'pending_registration_bonus',
          jsonEncode(response.data['registrationBonus']),
        );
      } catch (_) {}
    }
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
    await clearTokens();
    _accessToken = response.data['accessToken'];
    _refreshToken = response.data['refreshToken'];
    await _saveTokens();
    if (response.data is Map && response.data['registrationBonus'] is Map) {
      try {
        final prefs = await SharedPreferences.getInstance();
        await prefs.setString(
          'pending_registration_bonus',
          jsonEncode(response.data['registrationBonus']),
        );
      } catch (_) {}
    }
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
    await clearTokens();
    _accessToken = response.data['accessToken'];
    _refreshToken = response.data['refreshToken'];
    await _saveTokens();
    if (response.data is Map && response.data['registrationBonus'] is Map) {
      try {
        final prefs = await SharedPreferences.getInstance();
        await prefs.setString(
          'pending_registration_bonus',
          jsonEncode(response.data['registrationBonus']),
        );
      } catch (_) {}
    }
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

  Future<Map<String, dynamic>> getDriverStats(String period) async {
    final response =
        await _dio.get('/drivers/stats', queryParameters: {'period': period});
    return response.data;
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
    final response =
        await _dio.post('/support/messages', data: {'content': content});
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

  Future<void> unregisterFcmToken(String token) async {
    await _dio.post('/notifications/unregister-token', data: {'token': token});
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
