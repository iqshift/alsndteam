import 'package:driver_app/core/services/api_service.dart';
import 'package:driver_app/core/services/socket_service.dart';
import 'package:driver_app/features/home/bloc/order_bloc.dart';
import 'package:flutter_test/flutter_test.dart';

class _Api extends ApiService {
  List<dynamic> orders = [];
  List<dynamic> broadcasts = [];
  int statusWrites = 0;
  int acceptanceWrites = 0;
  int orderReads = 0;

  @override
  Future<List<dynamic>> getMyOrders() async {
    orderReads++;
    return orders;
  }

  @override
  Future<List<dynamic>> getPendingBroadcasts() async => broadcasts;

  @override
  Future<Map<String, dynamic>> acceptOrder(String orderId) async {
    acceptanceWrites++;
    broadcasts = broadcasts.where((offer) => offer['orderId'] != orderId).toList();
    final accepted = <String, dynamic>{'id': orderId, 'status': 'assigned'};
    orders = [accepted, ...orders];
    return accepted;
  }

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

  test('a driver with one journey can accept another and update it separately', () async {
    final api = _Api()
      ..orders = [
        {'id': 'a', 'status': 'assigned'},
      ]
      ..broadcasts = [
        {'orderId': 'b'},
      ];
    final bloc = OrderBloc(apiService: api, socketService: _Socket());
    addTearDown(bloc.close);

    bloc.add(OrderLoadMyOrders());
    await _waitFor(bloc, (state) => state.activeOrders.length == 1);
    bloc.add(OrderAvailabilityChanged(isAvailable: true));
    await _waitFor(bloc, (state) => state.pendingBroadcasts.isNotEmpty);
    bloc.add(OrderAcceptRequested(orderId: 'b'));
    await _waitFor(bloc, (state) => state.activeOrders.length == 2);
    expect(api.acceptanceWrites, 1);

    bloc.add(OrderUpdateStatus(orderId: 'b', status: 'arrived_at_restaurant'));
    final updated = await _waitFor(bloc, (state) =>
        state.activeOrders.any((order) =>
            order['id'] == 'b' && order['status'] == 'arrived_at_restaurant'));
    expect(updated.activeOrders.firstWhere((order) => order['id'] == 'a')['status'], 'assigned');
    expect(api.statusWrites, 1);
  });

  test('a driver with two journeys does not see or accept another offer', () async {
    final api = _Api()
      ..orders = [
        {'id': 'a', 'status': 'assigned'},
        {'id': 'b', 'status': 'assigned'},
      ]
      ..broadcasts = [
        {'orderId': 'c'},
      ];
    final bloc = OrderBloc(apiService: api, socketService: _Socket());
    addTearDown(bloc.close);

    bloc.add(OrderAvailabilityChanged(isAvailable: true));
    final state = await _waitFor(bloc, (state) => state.activeOrders.length == 2);
    expect(state.pendingBroadcasts, isEmpty);
    bloc.add(OrderAcceptRequested(orderId: 'c'));
    await Future<void>.delayed(const Duration(milliseconds: 20));
    expect(api.acceptanceWrites, 0);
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
