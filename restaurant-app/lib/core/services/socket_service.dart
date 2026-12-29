import 'dart:async';
import 'package:flutter/foundation.dart';
import 'package:socket_io_client/socket_io_client.dart' as io;
import 'package:restaurant_app/core/config/constants.dart';

class SocketService {
  io.Socket? _socket;
  final _statusController = StreamController<Map<String, dynamic>>.broadcast();
  final _acceptedController =
      StreamController<Map<String, dynamic>>.broadcast();
  final _connectionController = StreamController<bool>.broadcast();
  final Set<String> _joinedRooms =
      {}; // قائمة الغرف التي تم الانضمام إليها لمنع ضياعها في حال تأخر الاتصال

  final _approveController = StreamController<Map<String, dynamic>>.broadcast();
  final _rejectController = StreamController<Map<String, dynamic>>.broadcast();

  Stream<Map<String, dynamic>> get onOrderStatusUpdate =>
      _statusController.stream;
  Stream<Map<String, dynamic>> get onOrderAccepted =>
      _acceptedController.stream;
  Stream<bool> get onConnectionStatus => _connectionController.stream;
  Stream<Map<String, dynamic>> get onAccountApproved =>
      _approveController.stream;
  Stream<Map<String, dynamic>> get onAccountRejected =>
      _rejectController.stream;

  void connect(String restaurantId) {
    // منع إنشاء اتصال مكرر إذا كان الـ Socket موصولاً بالفعل
    if (_socket != null && _socket!.connected) return;
    if (_socket != null) {
      _socket!.connect();
      return;
    }

    _socket = io.io(AppConstants.socketUrl, <String, dynamic>{
      'transports': ['websocket'],
      'autoConnect': false,
      'reconnection': true, // ← إعادة الاتصال تلقائياً عند الانقطاع
      'reconnectionAttempts': 20, // ← 20 محاولة قبل الاستسلام
      'reconnectionDelay': 1500, // ← انتظر 1.5 ثانية قبل المحاولة الأولى
      'reconnectionDelayMax':
          10000, // ← أقصى تأخير 10 ثوانٍ (Exponential Backoff)
      'timeout': 20000, // ← timeout للاتصال 20 ثانية
    });

    _socket!.onConnect((_) {
      if (kDebugMode) debugPrint('Socket connected');
      _connectionController.add(true);

      // إعادة الانضمام لغرفة المطعم الخاصة عند كل اتصال (أو إعادة اتصال)
      _socket?.emit('join_restaurant', {'restaurantId': restaurantId});
      if (kDebugMode) {
        debugPrint('Joined restaurant socket room for ID: $restaurantId');
      }

      // إعادة الانضمام لجميع غرف الطلبات النشطة عند إعادة الاتصال
      for (var orderId in _joinedRooms) {
        _socket?.emit('join_order', {'orderId': orderId});
        if (kDebugMode) debugPrint('Auto re-joined order room: $orderId');
      }
    });

    _socket!.on('order_status_update', (data) {
      _statusController.add(Map<String, dynamic>.from(data));
    });

    _socket!.on('order_accepted', (data) {
      _acceptedController.add(Map<String, dynamic>.from(data));
    });

    _socket!.on('account_approved', (data) {
      _approveController.add(Map<String, dynamic>.from(data));
    });

    _socket!.on('account_rejected', (data) {
      _rejectController.add(Map<String, dynamic>.from(data));
    });

    _socket!.onDisconnect((_) {
      if (kDebugMode) debugPrint('Socket disconnected');
      _connectionController.add(false);
    });

    _socket!.onReconnect((_) {
      if (kDebugMode) debugPrint('Socket reconnected');
    });

    _socket!.onReconnectAttempt((_) {
      if (kDebugMode) debugPrint('Socket reconnecting');
    });

    _socket!.onReconnectError((err) {
      if (kDebugMode) debugPrint('Socket reconnect error: $err');
    });

    _socket!.connect();
  }

  void joinOrderRoom(String orderId) {
    _joinedRooms.add(orderId);
    if (_socket != null && _socket!.connected) {
      _socket!.emit('join_order', {'orderId': orderId});
      if (kDebugMode) debugPrint('Emitted join_order for: $orderId');
    }
  }

  void disconnect() {
    _socket?.disconnect();
    _socket?.dispose();
    _socket = null;
    _joinedRooms.clear();
  }

  void dispose() {
    _statusController.close();
    _acceptedController.close();
    _connectionController.close();
    _approveController.close();
    disconnect();
  }
}
