import 'package:driver_app/core/services/api_service.dart';
import 'package:driver_app/core/services/socket_service.dart';
import 'package:driver_app/features/home/bloc/order_bloc.dart';
import 'package:flutter_test/flutter_test.dart';

class _Api extends ApiService {
  List<dynamic> orders = [];
  int statusWrites = 0;
  int orderReads = 0;

  @override
  Future<List<dynamic>> getMyOrders() async {
    orderReads++;
    return orders;
  }

  @override
  Future<List<dynamic>> getPendingBroadcasts() async => [];

  @override
  Future<void> saveCachedOrders(List<dynamic> orders) async {}

  @override
  Future<List<dynamic>> getCachedOrders() async => orders;

  @override
  Future<Map<String, dynamic>> updateOrderStatus(
      String orderId, String status) async {
    statusWrites++;
    orders = orders.map((order) {
      if (order['id'] != orderId) return order;
      return {...order, 'status': status};
    }).toList();
    return Map<String, dynamic>.from(
        orders.firstWhere((o) => o['id'] == orderId));
  }
}

class _Socket extends SocketService {
  @override
  void setOrderRooms(Iterable<String> ids) {}
}

Future<OrderActive> _waitFor(
    OrderBloc bloc, bool Function(OrderActive) match) async {
  final state = bloc.state;
  if (state is OrderActive && match(state)) return state;
  return bloc.stream
      .where((s) => s is OrderActive)
      .cast<OrderActive>()
      .firstWhere(match)
      .timeout(const Duration(seconds: 3));
}

void main() {
  test('all assigned journeys remain visible after a reload', () async {
    final api = _Api()
      ..orders = [
        {'id': 'a', 'status': 'assigned'},
        {'id': 'b', 'status': 'heading_to_customer'},
      ];
    final bloc = OrderBloc(apiService: api, socketService: _Socket());
    addTearDown(bloc.close);

    bloc.add(OrderLoadMyOrders());
    final state = await _waitFor(bloc, (s) => s.activeOrders.length == 2);
    expect(state.activeOrders.map((o) => o['id']), ['a', 'b']);
  });

  test('duplicate delivery taps perform one status write', () async {
    final api = _Api()
      ..orders = [
        {'id': 'a', 'status': 'heading_to_customer'},
      ];
    final bloc = OrderBloc(apiService: api, socketService: _Socket());
    addTearDown(bloc.close);

    bloc.add(OrderLoadMyOrders());
    await _waitFor(bloc, (s) => s.activeOrder?['id'] == 'a');
    bloc.add(OrderUpdateStatus(orderId: 'a', status: 'delivered'));
    bloc.add(OrderUpdateStatus(orderId: 'a', status: 'delivered'));
    await _waitFor(bloc, (s) => s.orderHistory.any((o) => o['id'] == 'a'));
    await Future<void>.delayed(const Duration(milliseconds: 20));
    expect(api.statusWrites, 1);
  });

  test('background refreshes coalesce but a requested refresh runs', () async {
    final api = _Api()
      ..orders = [
        {'id': 'a', 'status': 'assigned'},
      ];
    final bloc = OrderBloc(apiService: api, socketService: _Socket());
    addTearDown(bloc.close);

    bloc.add(OrderLoadMyOrders());
    await _waitFor(bloc, (s) => s.activeOrder?['id'] == 'a');
    bloc.add(OrderLoadMyOrders());
    await Future<void>.delayed(const Duration(milliseconds: 20));
    expect(api.orderReads, 1);

    bloc.add(OrderLoadMyOrders(force: true));
    await Future<void>.delayed(const Duration(milliseconds: 20));
    expect(api.orderReads, 2);
  });

  test('restored journey stays read-only until server reload', () async {
    final api = _Api()
      ..orders = [
        {'id': 'a', 'status': 'assigned'},
      ];
    final bloc = OrderBloc(apiService: api, socketService: _Socket());
    addTearDown(bloc.close);

    bloc.add(OrderRestoreCached());
    final cached = await _waitFor(bloc, (s) => s.isStale);
    expect(cached.activeOrder?['id'], 'a');
    bloc.add(OrderUpdateStatus(orderId: 'a', status: 'arrived_at_restaurant'));
    await _waitFor(bloc, (s) => !s.isStale);
    expect(api.statusWrites, 0);
    expect(api.orderReads, 1);
  });
}
