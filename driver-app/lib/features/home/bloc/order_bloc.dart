import 'dart:async';
import 'package:flutter/foundation.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:equatable/equatable.dart';
import 'package:driver_app/core/services/api_service.dart';
import 'package:driver_app/core/services/socket_service.dart';
import 'package:dio/dio.dart';

// ─── Events ───
abstract class OrderEvent extends Equatable {
  @override
  List<Object?> get props => [];
}

class OrderLoadMyOrders extends OrderEvent {
  final bool force;
  OrderLoadMyOrders({this.force = false});
  @override
  List<Object?> get props => [force];
}

class OrderRestoreCached extends OrderEvent {}

class OrderSessionReset extends OrderEvent {}

class OrderNewBroadcastReceived extends OrderEvent {
  final Map<String, dynamic> orderData;
  OrderNewBroadcastReceived({required this.orderData});
  @override
  List<Object?> get props => [orderData];
}

class OrderAcceptRequested extends OrderEvent {
  final String orderId;
  OrderAcceptRequested({required this.orderId});
  @override
  List<Object?> get props => [orderId];
}

class OrderRejectRequested extends OrderEvent {
  final String orderId;
  OrderRejectRequested({required this.orderId});
  @override
  List<Object?> get props => [orderId];
}

class OrderUpdateStatus extends OrderEvent {
  final String orderId;
  final String status;
  OrderUpdateStatus({required this.orderId, required this.status});
  @override
  List<Object?> get props => [orderId, status];
}

class OrderStatusUpdated extends OrderEvent {
  final String orderId;
  final String status;
  OrderStatusUpdated({required this.orderId, required this.status});
  @override
  List<Object?> get props => [orderId, status];
}

class OrderUnavailable extends OrderEvent {
  final String orderId;
  OrderUnavailable({required this.orderId});
  @override
  List<Object?> get props => [orderId];
}

/// يُستدعى عند تغيير حالة التوفر لإطفاء الطلبات المعلقة فوراً
class OrderAvailabilityChanged extends OrderEvent {
  final bool isAvailable;
  OrderAvailabilityChanged({required this.isAvailable});
  @override
  List<Object?> get props => [isAvailable];
}

// ─── States ───
abstract class OrderState extends Equatable {
  @override
  List<Object?> get props => [];
}

class OrderInitial extends OrderState {}

class OrderLoading extends OrderState {}

class OrderActive extends OrderState {
  final Map<String, dynamic>? activeOrder;
  final List<dynamic> orderHistory;
  final List<Map<String, dynamic>> pendingBroadcasts;
  final String? actionError;
  final String? lastUpdatedStatus;
  final List<Map<String, dynamic>> otherActiveOrders;
  final bool isStale;
  final bool isBusy;
  List<Map<String, dynamic>> get activeOrders => [
        if (activeOrder != null) activeOrder!,
        ...otherActiveOrders,
      ];
  OrderActive({
    this.activeOrder,
    this.orderHistory = const [],
    this.pendingBroadcasts = const [],
    this.actionError,
    this.lastUpdatedStatus,
    this.otherActiveOrders = const [],
    this.isStale = false,
    this.isBusy = false,
  });
  @override
  List<Object?> get props => [
        activeOrder,
        orderHistory,
        pendingBroadcasts,
        actionError,
        lastUpdatedStatus,
        otherActiveOrders,
        isStale,
        isBusy
      ];
}

class OrderError extends OrderState {
  final String message;
  OrderError({required this.message});
  @override
  List<Object?> get props => [message];
}

const String noInternetMessage = 'لا يوجد اتصال بالإنترنت';
const int maxAutomaticActiveOrders = 2;

bool _isNetworkError(Object error) {
  if (error is TimeoutException) return true;
  if (error is DioException) {
    return error.type == DioExceptionType.connectionTimeout ||
        error.type == DioExceptionType.receiveTimeout ||
        error.type == DioExceptionType.sendTimeout ||
        error.type == DioExceptionType.connectionError ||
        error.response == null;
  }
  final text = error.toString().toLowerCase();
  return text.contains('socketexception') ||
      text.contains('failed host lookup') ||
      text.contains('connection refused') ||
      text.contains('network is unreachable');
}

String _friendlyErrorMessage(Object error, String fallback) {
  if (_isNetworkError(error)) return noInternetMessage;
  if (error is DioException) {
    final responseData = error.response?.data;
    if (responseData is Map && responseData.containsKey('message')) {
      return responseData['message'].toString();
    }
  }
  return fallback;
}

// All events share one queue: status changes and reloads cannot overwrite each other.
class OrderBloc extends Bloc<OrderEvent, OrderState> {
  final ApiService _apiService;
  final SocketService _socketService;
  final List<StreamSubscription<dynamic>> _subscriptions = [];
  bool _isDriverAvailable = false;
  bool _reloadQueued = false;
  DateTime? _lastOrdersLoadStarted;
  static const minimumBackgroundRefreshInterval = Duration(seconds: 3);

  OrderBloc(
      {required ApiService apiService, required SocketService socketService})
      : _apiService = apiService,
        _socketService = socketService,
        super(OrderInitial()) {
    on<OrderEvent>(_handle,
        transformer: (events, mapper) => events.asyncExpand(mapper));
    _subscriptions.addAll([
      _socketService.onNewOrder
          .listen((data) => add(OrderNewBroadcastReceived(orderData: data))),
      _socketService.onOrderStatusUpdate.listen((data) {
        if (data['orderId'] is String && data['status'] is String) {
          add(OrderStatusUpdated(
              orderId: data['orderId'], status: data['status']));
        }
      }),
      _socketService.onOrderUnavailable
          .listen((id) => add(OrderUnavailable(orderId: id))),
      _socketService.onConnectionStatus.listen((connected) {
        if (connected) _reload();
      }),
    ]);
  }

  void _reload() {
    if (_reloadQueued || isClosed) return;
    _reloadQueued = true;
    add(OrderLoadMyOrders(force: true));
  }

  List<dynamic> _orders(OrderActive? current) => [
        ...?current?.activeOrders,
        ...?current?.orderHistory,
      ];

  OrderActive _snapshot(
    List<dynamic> orders, {
    List<Map<String, dynamic>> pending = const [],
    String? error,
    String? status,
    bool stale = false,
    bool busy = false,
  }) {
    final active = orders
        .where((o) => [
              'assigned',
              'arrived_at_restaurant',
              'heading_to_customer'
            ].contains(o['status']))
        .map((o) => Map<String, dynamic>.from(o as Map))
        .toList();
    return OrderActive(
      activeOrder: active.isEmpty ? null : active.first,
      otherActiveOrders: active.skip(1).toList(),
      orderHistory: orders
          .where((o) => ['delivered', 'cancelled'].contains(o['status']))
          .toList(),
      pendingBroadcasts: active.length < maxAutomaticActiveOrders &&
              _isDriverAvailable && !stale
          ? pending
          : const [],
      actionError: error,
      lastUpdatedStatus: status,
      isStale: stale,
      isBusy: busy,
    );
  }

  Future<void> _cache(List<dynamic> orders) async {
    try {
      await _apiService.saveCachedOrders(orders);
    } catch (e) {
      if (kDebugMode) debugPrint('Order cache unavailable: $e');
    }
  }

  Future<void> _handle(OrderEvent event, Emitter<OrderState> emit) async {
    final generation = _apiService.sessionGeneration;
    bool valid() => !emit.isDone && generation == _apiService.sessionGeneration;
    final current = state is OrderActive ? state as OrderActive : null;
    if (event is OrderSessionReset) {
      _isDriverAvailable = false;
      _socketService.setOrderRooms(const []);
      emit(OrderInitial());
    } else if (event is OrderRestoreCached) {
      if (state is! OrderInitial) return;
      final cached = await _apiService.getCachedOrders();
      if (!valid()) return;
      if (cached.isNotEmpty) emit(_snapshot(cached, stale: true));
    } else if (event is OrderLoadMyOrders) {
      final now = DateTime.now();
      if (!event.force &&
          current != null &&
          !current.isStale &&
          _lastOrdersLoadStarted != null &&
          now.difference(_lastOrdersLoadStarted!) <
              minimumBackgroundRefreshInterval) {
        return;
      }
      _lastOrdersLoadStarted = now;
      _reloadQueued = true;
      if (current == null) emit(OrderLoading());
      try {
        final orders =
            await _apiService.getMyOrders().timeout(const Duration(seconds: 8));
        if (!valid()) return;
        _socketService.setOrderRooms(
            _snapshot(orders).activeOrders.map((o) => o['id'].toString()));
        await _cache(orders);
        if (!valid()) return;
        // Publish the confirmed journey even when the broadcasts endpoint fails.
        emit(_snapshot(orders));
        try {
          final pending = await _apiService
              .getPendingBroadcasts()
              .timeout(const Duration(seconds: 3));
          if (valid()) {
            emit(_snapshot(orders,
                pending: pending
                    .map((o) => Map<String, dynamic>.from(o as Map))
                    .toList()));
          }
        } catch (_) {/* Confirmed orders are still usable. */}
      } catch (error) {
        final cached = current != null
            ? _orders(current)
            : await _apiService.getCachedOrders();
        if (!valid()) return;
        if (cached.isNotEmpty) {
          emit(_snapshot(cached,
              stale: true,
              error: _friendlyErrorMessage(error, 'تعذر تحديث الطلبات')));
        } else {
          emit(OrderError(
              message: _friendlyErrorMessage(
                  error, 'تعذر تحميل الطلبات؛ حاول مجدداً')));
        }
      } finally {
        _reloadQueued = false;
      }
    } else if (event is OrderAvailabilityChanged) {
      _isDriverAvailable = event.isAvailable;
      if (current != null) {
        emit(_snapshot(_orders(current),
            pending: current.pendingBroadcasts, stale: current.isStale));
      }
      if (event.isAvailable) _reload();
    } else if (event is OrderNewBroadcastReceived) {
      if (!_isDriverAvailable) return;
      if ((current?.activeOrders.length ?? 0) >= maxAutomaticActiveOrders) return;
      // Socket events are hints; show only offers confirmed by the HTTP API.
      _reload();
    } else if (event is OrderUnavailable) {
      if (current == null) return;
      emit(_snapshot(_orders(current),
          stale: current.isStale,
          pending: current.pendingBroadcasts
              .where((o) => o['orderId'] != event.orderId)
              .toList()));
      if (current.activeOrders.any((o) => o['id'] == event.orderId)) _reload();
    } else if (event is OrderStatusUpdated) {
      // Socket payloads are hints; confirm against the authenticated HTTP endpoint.
      _reload();
    } else if (event is OrderAcceptRequested ||
        event is OrderUpdateStatus ||
        event is OrderRejectRequested) {
      if (current == null || current.isStale) {
        _reload();
        return;
      }
      final orders = _orders(current);
      if (event is OrderAcceptRequested &&
          (!_isDriverAvailable ||
              current.activeOrders.length >= maxAutomaticActiveOrders ||
              !current.pendingBroadcasts
                  .any((o) => o['orderId'] == event.orderId))) {
        return;
      }
      if (event is OrderUpdateStatus) {
        final matches =
            current.activeOrders.where((o) => o['id'] == event.orderId);
        if (matches.isEmpty) return;
        const transitions = {
          'assigned': ['arrived_at_restaurant', 'cancelled'],
          'arrived_at_restaurant': ['heading_to_customer'],
          'heading_to_customer': ['delivered'],
        };
        if (!(transitions[matches.first['status']] ?? [])
            .contains(event.status)) {
          return;
        }
      }
      emit(_snapshot(orders, pending: current.pendingBroadcasts, busy: true));
      try {
        if (event is OrderRejectRequested) {
          await _apiService.rejectOrder(event.orderId);
          if (valid()) {
            emit(_snapshot(orders,
                pending: current.pendingBroadcasts
                    .where((o) => o['orderId'] != event.orderId)
                    .toList()));
          }
        } else {
          final String id;
          final Map<String, dynamic> updated;
          if (event is OrderAcceptRequested) {
            id = event.orderId;
            updated = await _apiService.acceptOrder(id);
          } else {
            final change = event as OrderUpdateStatus;
            id = change.orderId;
            updated = await _apiService.updateOrderStatus(id, change.status);
          }
          if (!valid()) return;
          final previous = orders.where((o) => o['id'] == id);
          final merged = <String, dynamic>{
            if (previous.isNotEmpty)
              ...Map<String, dynamic>.from(previous.first),
            ...updated
          };
          orders.removeWhere((o) => o['id'] == id);
          orders.insert(0, merged);
          await _cache(orders);
          if (!valid()) return;
          final next = _snapshot(orders, status: updated['status']?.toString());
          _socketService
              .setOrderRooms(next.activeOrders.map((o) => o['id'].toString()));
          emit(next);
          _reload();
        }
      } catch (error) {
        if (!valid()) return;
        // A timeout may follow a successful write. Never retry the write automatically.
        emit(_snapshot(orders,
            stale: true,
            error: _friendlyErrorMessage(
                error, 'تعذر تأكيد العملية؛ جارٍ التحقق من حالة الطلب')));
        _reload();
      }
    }
  }

  @override
  Future<void> close() async {
    for (final subscription in _subscriptions) {
      await subscription.cancel();
    }
    await super.close();
  }
}
