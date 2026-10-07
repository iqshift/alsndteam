import 'dart:async';
import 'package:driver_app/core/services/location_service.dart';
import 'package:driver_app/core/services/notification_service.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:equatable/equatable.dart';
import 'package:dio/dio.dart';
import 'package:driver_app/core/services/api_service.dart';
import 'package:driver_app/core/services/foreground_service.dart';
import 'package:driver_app/core/services/socket_service.dart';
import 'package:driver_app/core/services/startup_probe.dart';

// ─── Events ───
abstract class AuthEvent extends Equatable {
  @override
  List<Object?> get props => [];
}

class AuthCheckRequested extends AuthEvent {}

class AuthLoginRequested extends AuthEvent {
  final String phone;
  final String password;
  AuthLoginRequested({required this.phone, required this.password});
  @override
  List<Object?> get props => [phone, password];
}

class AuthRegisterRequested extends AuthEvent {
  final String name;
  final String phone;
  final String password;
  final String? governorateId;
  AuthRegisterRequested({
    required this.name,
    required this.phone,
    required this.password,
    this.governorateId,
  });
  @override
  List<Object?> get props => [name, phone, password, governorateId];
}

class AuthOtpSendRequested extends AuthEvent {
  final String phone;
  AuthOtpSendRequested({required this.phone});
  @override
  List<Object?> get props => [phone];
}

class AuthOtpVerifyRequested extends AuthEvent {
  final String phone;
  final String code;
  AuthOtpVerifyRequested({required this.phone, required this.code});
  @override
  List<Object?> get props => [phone, code];
}

class AuthLogoutRequested extends AuthEvent {}

class AuthSessionExpired extends AuthEvent {}

// ─── States ───
abstract class AuthState extends Equatable {
  @override
  List<Object?> get props => [];
}

class AuthInitial extends AuthState {}

class AuthLoading extends AuthState {}

class AuthAuthenticated extends AuthState {
  final Map<String, dynamic> user;
  AuthAuthenticated({required this.user});
  @override
  List<Object?> get props => [user];
}

class AuthUnauthenticated extends AuthState {}

class AuthError extends AuthState {
  final String message;
  AuthError({required this.message});
  @override
  List<Object?> get props => [message];
}

class AuthOtpSent extends AuthState {
  final String phone;
  AuthOtpSent({required this.phone});
  @override
  List<Object?> get props => [phone];
}

// ─── BLoC ───
class AuthBloc extends Bloc<AuthEvent, AuthState> {
  final ApiService _apiService;
  final SocketService _socketService;
  final LocationService? _locationService;
  StreamSubscription<void>? _expiredSub;

  AuthBloc({
    required ApiService apiService,
    required SocketService socketService,
    LocationService? locationService,
  })  : _apiService = apiService,
        _socketService = socketService,
        _locationService = locationService,
        super(AuthInitial()) {
    on<AuthCheckRequested>(_onCheckRequested);
    on<AuthLoginRequested>(_onLoginRequested);
    on<AuthRegisterRequested>(_onRegisterRequested);
    on<AuthOtpSendRequested>(_onOtpSend);
    on<AuthOtpVerifyRequested>(_onOtpVerify);
    on<AuthLogoutRequested>(_onLogout);
    on<AuthSessionExpired>((event, emit) async {
      _locationService?.stopTracking();
      _socketService.disconnect();
      await DriverForegroundService.stop();
      emit(AuthUnauthenticated());
    });
    _expiredSub =
        _apiService.onSessionExpired.listen((_) => add(AuthSessionExpired()));
  }

  Future<void> _onCheckRequested(
      AuthCheckRequested event, Emitter<AuthState> emit) async {
    StartupProbe.mark('auth_check_start');
    try {
      await _apiService.loadTokens();
      StartupProbe.mark('tokens_loaded');
      if (_apiService.isAuthenticated) {
        final cachedUser = await _apiService.getCachedUser();

        try {
          final user = await _apiService.getProfile();
          StartupProbe.mark('auth_profile_loaded');
          await _apiService.saveCachedUser(user);
          emit(AuthAuthenticated(user: user));
          StartupProbe.mark('auth_ready');
          return;
        } catch (e) {
          if (!_apiService.isAuthenticated ||
              (e is DioException && e.response?.statusCode == 401)) {
            emit(AuthUnauthenticated());
          StartupProbe.mark('auth_unauthenticated');
            return;
          }
          if (cachedUser != null) {
            emit(AuthAuthenticated(user: cachedUser));
            StartupProbe.mark('auth_ready_from_cache');
            return;
          }
          emit(AuthError(
              message:
                  'تعذر استعادة الحساب؛ تحقق من الاتصال وأعد تسجيل الدخول'));
          return;
        }
      } else {
        emit(AuthUnauthenticated());
        StartupProbe.mark('auth_unauthenticated');
      }
    } catch (e) {
      if (_apiService.isAuthenticated) {
        emit(AuthError(message: 'تعذر استعادة الحساب؛ أعد تسجيل الدخول'));
      } else {
        emit(AuthUnauthenticated());
      }
    }
  }

  Future<void> _onLoginRequested(
      AuthLoginRequested event, Emitter<AuthState> emit) async {
    emit(AuthLoading());
    try {
      await _apiService.login(phone: event.phone, password: event.password);
      final user = await _apiService.getProfile();
      await _apiService.saveCachedUser(user);
      emit(AuthAuthenticated(user: user));
    } catch (e) {
      String errMsg = 'فشل تسجيل الدخول. يرجى التحقق من البيانات والاتصال.';
      if (e is DioException) {
        if (e.response?.data is Map && e.response?.data['message'] != null) {
          final serverMsg = e.response?.data['message'];
          if (serverMsg == 'Invalid credentials') {
            errMsg = 'رقم الهاتف أو كلمة المرور غير صحيحة';
          } else if (serverMsg == 'Account suspended') {
            errMsg = 'تم تعليق هذا الحساب. يرجى التواصل مع الإدارة.';
          } else {
            errMsg = serverMsg.toString();
          }
        }
      }
      emit(AuthError(message: errMsg));
    }
  }

  Future<void> _onRegisterRequested(
      AuthRegisterRequested event, Emitter<AuthState> emit) async {
    emit(AuthLoading());
    try {
      await _apiService.register(
        name: event.name,
        phone: event.phone,
        password: event.password,
        governorateId: event.governorateId,
      );
      final user = await _apiService.getProfile();
      await _apiService.saveCachedUser(user);
      emit(AuthAuthenticated(user: user));
    } catch (e) {
      emit(AuthError(message: e.toString()));
    }
  }

  Future<void> _onOtpSend(
      AuthOtpSendRequested event, Emitter<AuthState> emit) async {
    emit(AuthLoading());
    try {
      await _apiService.sendOtp(event.phone);
      emit(AuthOtpSent(phone: event.phone));
    } catch (e) {
      emit(AuthError(message: e.toString()));
    }
  }

  Future<void> _onOtpVerify(
      AuthOtpVerifyRequested event, Emitter<AuthState> emit) async {
    emit(AuthLoading());
    try {
      await _apiService.verifyOtp(phone: event.phone, code: event.code);
      final user = await _apiService.getProfile();
      await _apiService.saveCachedUser(user);
      emit(AuthAuthenticated(user: user));
    } catch (e) {
      emit(AuthError(message: e.toString()));
    }
  }

  Future<void> _onLogout(
      AuthLogoutRequested event, Emitter<AuthState> emit) async {
    try {
      await _apiService.updateAvailability('offline');
    } catch (_) {
      emit(AuthError(
          message:
              'تعذر تأكيد إغلاق فترة العمل. تحقق من الاتصال وأعد تسجيل الخروج.'));
      return;
    }
    await NotificationService(_apiService).unregisterCurrentDevice();
    _locationService?.stopTracking();
    try {
      await DriverForegroundService.stop();
    } catch (_) {}
    try {
      _socketService.disconnect();
    } catch (_) {}
    await _apiService.logout();
    emit(AuthUnauthenticated());
  }

  @override
  Future<void> close() async {
    await _expiredSub?.cancel();
    await super.close();
  }
}
