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
  final String vehicleType;
  AuthRegisterRequested({
    required this.name,
    required this.phone,
    required this.password,
    this.governorateId,
    this.vehicleType = 'bike',
  });
  @override
  List<Object?> get props => [name, phone, password, governorateId, vehicleType];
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
  final String? actionError;
  AuthAuthenticated({required this.user, this.actionError});
  @override
  List<Object?> get props => [user, actionError];
}

class AuthUnauthenticated extends AuthState {
  final String? warning;
  AuthUnauthenticated({this.warning});

  @override
  List<Object?> get props => [warning];
}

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
  bool _logoutInProgress = false;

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
      if (state is AuthUnauthenticated) return;
      _locationService?.stopTracking();
      _socketService.disconnect();
      await DriverForegroundService.stop();
      if (state is AuthUnauthenticated) return;
      emit(AuthUnauthenticated());
    });
    _expiredSub =
        _apiService.onSessionExpired.listen((_) => add(AuthSessionExpired()));
  }

  Future<void> _onCheckRequested(
      AuthCheckRequested event, Emitter<AuthState> emit) async {
    StartupProbe.mark('auth_check_start');
    try {
      final session = await _apiService.readCachedSession();
      StartupProbe.mark('cached_session_loaded');
      if (!session.hasToken) {
        emit(AuthUnauthenticated());
        StartupProbe.mark('auth_unauthenticated');
      } else if (session.profile != null) {
        emit(AuthAuthenticated(user: session.profile!));
        StartupProbe.mark('auth_ready_from_cache');
      } else {
        // Older installations may have tokens but no cached profile yet.
        // Home refreshes the profile; order actions still require server data.
        emit(AuthAuthenticated(user: const {}));
        StartupProbe.mark('auth_ready_without_profile_cache');
      }
    } catch (e) {
      emit(AuthError(message: 'تعذر قراءة الجلسة المحفوظة؛ أعد تسجيل الدخول'));
      StartupProbe.mark('auth_cache_error');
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
        vehicleType: event.vehicleType,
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
    if (_logoutInProgress || state is AuthUnauthenticated) return;
    final authenticatedUser =
        state is AuthAuthenticated ? (state as AuthAuthenticated).user : null;
    _logoutInProgress = true;
    try {
      try {
        await _apiService.updateAvailability('offline');
      } catch (_) {
        if (!_apiService.isAuthenticated) {
          emit(AuthUnauthenticated(
              warning:
                  'انتهت جلسة الدخول ولم نتأكد من إغلاق فترة العمل. سجّل الدخول وتحقق من حالة التوفر.'));
        } else if (authenticatedUser != null) {
          emit(AuthAuthenticated(
              user: authenticatedUser,
              actionError:
                  'تعذر تأكيد إغلاق فترة العمل. تحقق من الاتصال وأعد تسجيل الخروج.'));
        } else {
          emit(AuthError(
              message:
                  'تعذر تأكيد إغلاق فترة العمل. تحقق من الاتصال وأعد تسجيل الخروج.'));
        }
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
    } finally {
      _logoutInProgress = false;
    }
  }

  @override
  Future<void> close() async {
    await _expiredSub?.cancel();
    await super.close();
  }
}
