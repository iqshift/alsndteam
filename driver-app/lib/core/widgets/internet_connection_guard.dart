import 'dart:async';

import 'package:driver_app/features/home/bloc/order_bloc.dart';
import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';

/// Displays one app-wide dialog while the network or the service is unreachable.
class InternetConnectionGuard extends StatefulWidget {
  const InternetConnectionGuard({
    super.key,
    required this.child,
    required this.navigatorKey,
    required this.connectionChanges,
    required this.checkTransport,
    required this.verifyConnection,
    required this.onRecovered,
  });

  final Widget child;
  final GlobalKey<NavigatorState> navigatorKey;
  final Stream<bool> connectionChanges;
  final Future<bool> Function() checkTransport;
  final Future<bool> Function() verifyConnection;
  final VoidCallback onRecovered;

  @override
  State<InternetConnectionGuard> createState() =>
      _InternetConnectionGuardState();
}

class _InternetConnectionGuardState extends State<InternetConnectionGuard>
    with WidgetsBindingObserver {
  StreamSubscription<bool>? _subscription;
  bool _offline = false;
  bool _checking = false;
  bool _serviceUnavailable = false;
  bool _transportConnected = true;
  int _connectionRevision = 0;
  DialogRoute<void>? _dialogRoute;
  final ValueNotifier<int> _dialogRevision = ValueNotifier<int>(0);

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _subscription = widget.connectionChanges.listen((connected) {
      _connectionRevision++;
      _transportConnected = connected;
      if (!connected) {
        _showOffline();
      } else if (_offline) {
        unawaited(_retry());
      }
    });
    unawaited(_checkInitialTransport());
  }

  Future<void> _checkInitialTransport() async {
    final revision = _connectionRevision;
    try {
      final connected = await widget.checkTransport();
      if (revision != _connectionRevision) return;
      _transportConnected = connected;
      if (!connected) _showOffline();
    } catch (_) {
      if (revision == _connectionRevision) _showOffline();
    }
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state != AppLifecycleState.resumed) return;
    unawaited(_checkOnResume());
  }

  Future<void> _checkOnResume() async {
    try {
      final connected = await widget.checkTransport();
      if (!mounted) return;
      _transportConnected = connected;
      _connectionRevision++;
      if (!connected) {
        _showOffline();
      } else if (_offline) {
        await _retry();
      }
    } catch (_) {
      _showOffline();
    }
  }

  void _showOffline({bool serviceUnavailable = false}) {
    if (!mounted) return;
    if (!_offline || _serviceUnavailable != serviceUnavailable) {
      _offline = true;
      _serviceUnavailable = serviceUnavailable;
      _syncDialog();
    }
  }

  void _syncDialog() {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      final navigator = widget.navigatorKey.currentState;
      if (navigator == null) return;
      if (_offline && _dialogRoute == null) {
        final route = DialogRoute<void>(
          context: navigator.context,
          barrierDismissible: false,
          builder: (_) => ValueListenableBuilder<int>(
            valueListenable: _dialogRevision,
            builder: (_, __, ___) => _buildDialog(),
          ),
        );
        _dialogRoute = route;
        navigator.push(route).whenComplete(() {
          if (!mounted) return;
          if (identical(_dialogRoute, route)) _dialogRoute = null;
          if (_offline) _syncDialog();
        });
      } else if (!_offline && _dialogRoute != null) {
        final route = _dialogRoute!;
        _dialogRoute = null;
        if (route.isActive) navigator.removeRoute(route);
      } else if (_dialogRoute != null) {
        _dialogRevision.value++;
      }
    });
    WidgetsBinding.instance.scheduleFrame();
  }

  Future<void> _retry() async {
    if (_checking) return;
    final revision = _connectionRevision;
    _checking = true;
    _syncDialog();
    bool hasTransport = false;
    bool reachable = false;
    try {
      hasTransport = await widget.checkTransport();
      if (hasTransport) reachable = await widget.verifyConnection();
    } catch (_) {
      reachable = false;
    }
    if (!mounted) return;
    if (revision != _connectionRevision && !_transportConnected) {
      hasTransport = false;
      reachable = false;
    }
    _checking = false;
    _offline = !reachable;
    _serviceUnavailable = hasTransport && !reachable;
    _syncDialog();
    if (reachable) widget.onRecovered();
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _subscription?.cancel();
    final route = _dialogRoute;
    final navigator = widget.navigatorKey.currentState;
    if (route != null && navigator != null && route.isActive) {
      navigator.removeRoute(route);
    }
    _dialogRevision.dispose();
    super.dispose();
  }

  Widget _buildDialog() {
    return PopScope(
      canPop: false,
      child: Dialog(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const Icon(Icons.wifi_off_rounded,
                  size: 52, color: Color(0xFFEF4444)),
              const SizedBox(height: 16),
              Text(
                _serviceUnavailable
                    ? 'تعذر الاتصال بالخدمة'
                    : 'لا يوجد اتصال بالإنترنت',
                textAlign: TextAlign.center,
                style: const TextStyle(
                    fontFamily: 'Cairo',
                    fontSize: 18,
                    fontWeight: FontWeight.bold),
              ),
              const SizedBox(height: 8),
              const Text('تحقق من اتصالك ثم أعد المحاولة.',
                  textAlign: TextAlign.center),
              const SizedBox(height: 20),
              ElevatedButton.icon(
                onPressed: _checking ? null : _retry,
                icon: _checking
                    ? const SizedBox(
                        width: 18,
                        height: 18,
                        child: CircularProgressIndicator(strokeWidth: 2))
                    : const Icon(Icons.refresh_rounded),
                label: Text(_checking ? 'جارٍ التحقق' : 'إعادة المحاولة'),
              ),
            ],
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return BlocListener<OrderBloc, OrderState>(
      listenWhen: (_, state) =>
          (state is OrderError && state.message == noInternetMessage) ||
          (state is OrderActive &&
              state.isStale &&
              state.actionError == noInternetMessage),
      listener: (_, __) => _showOffline(serviceUnavailable: true),
      child: widget.child,
    );
  }
}
