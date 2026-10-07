import 'dart:async';
import 'package:flutter/foundation.dart';
import 'package:socket_io_client/socket_io_client.dart' as io;
import 'package:driver_app/core/config/constants.dart';

class SocketService {
  io.Socket? _socket;
  String? _driverId;
  final Set<String> _orderRooms = {};
  bool get isConnected => _socket?.connected == true;
  io.Socket? get socket => _socket;
  final _orderController = StreamController<Map<String, dynamic>>.broadcast();
  final _statusController = StreamController<Map<String, dynamic>>.broadcast();
  final _orderUnavailableController = StreamController<String>.broadcast();
  final _rewardController = StreamController<Map<String, dynamic>>.broadcast();
  final _connectionController = StreamController<bool>.broadcast();

  Stream<Map<String, dynamic>> get onNewOrder => _orderController.stream;
  Stream<Map<String, dynamic>> get onOrderStatusUpdate =>
      _statusController.stream;
  Stream<String> get onOrderUnavailable => _orderUnavailableController.stream;
  Stream<Map<String, dynamic>> get onWalletReward => _rewardController.stream;
  Stream<bool> get onConnectionStatus => _connectionController.stream;

  void connect(String driverId) {
    if (driverId.isEmpty) return;
    if (_socket != null && _driverId == driverId) {
      if (!_socket!.connected) _socket!.connect();
      return;
    }
    _socket?.dispose();
    if (_driverId != driverId) _orderRooms.clear();
    _driverId = driverId;

    _socket = io.io(AppConstants.socketUrl, <String, dynamic>{
      'transports': ['websocket'],
      'autoConnect': false,
      'reconnection': true, // ← إعادة الاتصال تلقائياً عند الانقطاع
      'forceNew': true,
      'reconnectionAttempts': double.infinity, // ← 20 محاولة قبل الاستسلام
      'reconnectionDelay': 1500, // ← انتظر 1.5 ثانية قبل المحاولة الأولى
      'reconnectionDelayMax': 10000, // ← أقصى تأخير 10 ثوانٍ
      'timeout': 20000, // ← timeout للاتصال 20 ثانية
    });

    _socket!.onConnect((_) {
      if (kDebugMode) debugPrint('Socket connected');
      _connectionController.add(true);
      // إعادة الانضمام لغرفة السائق عند كل اتصال أو إعادة اتصال
      _socket!.emit('join_driver', {'driverId': driverId});
      for (final id in _orderRooms) {
        _socket!.emit('join_order', {'orderId': id});
      }
    });

    _socket!.on('new_order', (data) {
      if (data is Map && data['orderId'] is String) {
        _orderController.add(Map<String, dynamic>.from(data));
      }
    });

    _socket!.on('order_status_update', (data) {
      if (data is Map) _statusController.add(Map<String, dynamic>.from(data));
    });

    _socket!.on('order_no_longer_available', (data) {
      if (data is Map && data['orderId'] is String) {
        _orderUnavailableController.add(data['orderId']);
      }
    });

    _socket!.on('wallet_reward', (data) {
      if (data is Map) _rewardController.add(Map<String, dynamic>.from(data));
    });

    _socket!.onDisconnect((_) {
      if (kDebugMode) debugPrint('Socket disconnected');
      _connectionController.add(false);
    });

    _socket!.onReconnectAttempt((_) {
      if (kDebugMode) debugPrint('Socket reconnecting');
    });

    _socket!.onReconnectError((err) {
      if (kDebugMode) debugPrint('Socket reconnect error: $err');
    });

    _socket!.connect();
  }

  void setOrderRooms(Iterable<String> ids) {
    _orderRooms
      ..clear()
      ..addAll(ids.where((id) => id.isNotEmpty));
    if (isConnected) {
      for (final id in _orderRooms) {
        _socket!.emit('join_order', {'orderId': id});
      }
    }
  }

  void joinOrderRoom(String orderId) {
    _orderRooms.add(orderId);
    _socket?.emit('join_order', {'orderId': orderId});
  }

  void updateLocation(double lat, double lng) {
    if (_driverId != null && isConnected) {
      _socket?.emit('driver_location_update', {
        'driverId': _driverId,
        'lat': lat,
        'lng': lng,
      });
    }
  }

  void disconnect() {
    _socket?.disconnect();
    _socket?.dispose();
    _socket = null;
    _driverId = null;
    _orderRooms.clear();
  }

  void dispose() {
    _orderController.close();
    _statusController.close();
    _orderUnavailableController.close();
    _rewardController.close();
    _connectionController.close();
    disconnect();
  }
}
