import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:equatable/equatable.dart';
import 'package:dio/dio.dart';
import 'package:driver_app/core/services/api_service.dart';

// ─── Events ───
abstract class WalletEvent extends Equatable {
  @override
  List<Object?> get props => [];
}

class WalletLoadBalance extends WalletEvent {}

class WalletSessionReset extends WalletEvent {}

class WalletLoadTransactions extends WalletEvent {}

class WalletRechargeRequested extends WalletEvent {
  final String code;
  WalletRechargeRequested({required this.code});
  @override
  List<Object?> get props => [code];
}

// ─── States ───
abstract class WalletState extends Equatable {
  @override
  List<Object?> get props => [];
}

class WalletInitial extends WalletState {}

class WalletLoading extends WalletState {}

class WalletLoaded extends WalletState {
  final double balance;
  final List<dynamic> transactions;
  WalletLoaded({required this.balance, this.transactions = const []});
  @override
  List<Object?> get props => [balance, transactions];
}

class WalletError extends WalletState {
  final String message;
  final double? balance;
  final List<dynamic>? transactions;

  WalletError({
    required this.message,
    this.balance,
    this.transactions,
  });

  @override
  List<Object?> get props => [message, balance, transactions];
}

class WalletRechargeSuccess extends WalletState {
  final double newBalance;
  WalletRechargeSuccess({required this.newBalance});
  @override
  List<Object?> get props => [newBalance];
}

// ─── BLoC ───
class WalletBloc extends Bloc<WalletEvent, WalletState> {
  final ApiService _apiService;

  WalletBloc({required ApiService apiService})
      : _apiService = apiService,
        super(WalletInitial()) {
    on<WalletEvent>((event, emit) async {
      if (event is WalletSessionReset) {
        emit(WalletInitial());
      }
      if (event is WalletLoadBalance) await _onLoadBalance(event, emit);
      if (event is WalletLoadTransactions) {
        await _onLoadTransactions(event, emit);
      }
      if (event is WalletRechargeRequested) await _onRecharge(event, emit);
    }, transformer: (events, mapper) => events.asyncExpand(mapper));
  }

  Future<void> _onLoadBalance(
      WalletLoadBalance event, Emitter<WalletState> emit) async {
    final generation = _apiService.sessionGeneration;
    emit(WalletLoading());
    try {
      final result = await _apiService.getBalance();
      final balance = double.tryParse(result['balance'].toString()) ?? 0.0;
      final transactions = await _apiService.getTransactions();
      if (generation != _apiService.sessionGeneration) return;
      emit(WalletLoaded(balance: balance, transactions: transactions));
    } catch (e) {
      if (generation != _apiService.sessionGeneration) return;
      String message =
          'فشل تحميل بيانات المحفظة. يرجى التحقق من اتصالك بالإنترنت';
      if (e is DioException) {
        final responseData = e.response?.data;
        if (responseData is Map && responseData.containsKey('message')) {
          message = responseData['message'].toString();
        }
      }
      emit(WalletError(message: message));
    }
  }

  Future<void> _onLoadTransactions(
      WalletLoadTransactions event, Emitter<WalletState> emit) async {
    final generation = _apiService.sessionGeneration;
    final currentState = state;
    double? oldBalance;
    List<dynamic>? oldTransactions;
    if (currentState is WalletLoaded) {
      oldBalance = currentState.balance;
      oldTransactions = currentState.transactions;
    }
    try {
      final balanceRes = await _apiService.getBalance();
      final newBalance =
          double.tryParse(balanceRes['balance']?.toString() ?? '') ??
              oldBalance ??
              0.0;
      final transactions = await _apiService.getTransactions();
      if (generation != _apiService.sessionGeneration) return;
      emit(WalletLoaded(
        balance: newBalance,
        transactions: transactions,
      ));
    } catch (e) {
      if (generation != _apiService.sessionGeneration) return;
      String message = 'فشل تحديث المعاملات الأخيرة';
      if (e is DioException) {
        final responseData = e.response?.data;
        if (responseData is Map && responseData.containsKey('message')) {
          message = responseData['message'].toString();
        }
      }
      emit(WalletError(
        message: message,
        balance: oldBalance,
        transactions: oldTransactions,
      ));
    }
  }

  Future<void> _onRecharge(
      WalletRechargeRequested event, Emitter<WalletState> emit) async {
    final generation = _apiService.sessionGeneration;
    final currentState = state;
    double? oldBalance;
    List<dynamic>? oldTransactions;
    if (currentState is WalletLoaded) {
      oldBalance = currentState.balance;
      oldTransactions = currentState.transactions;
    } else if (currentState is WalletError) {
      oldBalance = currentState.balance;
      oldTransactions = currentState.transactions;
    }

    emit(WalletLoading());
    try {
      final result = await _apiService.recharge(event.code);
      final newBalance = double.tryParse(result['balance'].toString()) ?? 0.0;
      if (generation != _apiService.sessionGeneration) return;
      emit(WalletRechargeSuccess(newBalance: newBalance));
      // A history refresh failure must never turn a confirmed recharge into failure.
      List<dynamic> transactions = oldTransactions ?? [];
      try {
        transactions = await _apiService.getTransactions();
      } catch (_) {}
      if (generation != _apiService.sessionGeneration) return;
      emit(WalletLoaded(balance: newBalance, transactions: transactions));
    } catch (e) {
      if (generation != _apiService.sessionGeneration) return;
      String message = 'فشل الاتصال بالخادم، يرجى المحاولة لاحقاً';
      if (e is DioException) {
        final responseData = e.response?.data;
        if (responseData is Map && responseData.containsKey('message')) {
          final backendMsg = responseData['message'].toString();
          if (backendMsg == 'Invalid recharge code') {
            message = 'كود الشحن المدخل غير صحيح';
          } else if (backendMsg == 'Code already used') {
            message = 'كود الشحن هذا مستخدم بالفعل';
          } else {
            message = backendMsg;
          }
        } else if (e.type == DioExceptionType.connectionTimeout ||
            e.type == DioExceptionType.receiveTimeout) {
          message = 'انتهت مهلة الاتصال بالخادم، يرجى التحقق من الإنترنت';
        }
      } else {
        message = e.toString();
      }
      emit(WalletError(
        message: message,
        balance: oldBalance,
        transactions: oldTransactions,
      ));
    }
  }
}
