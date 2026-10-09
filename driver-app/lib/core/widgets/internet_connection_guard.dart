import 'dart:async';

import 'package:flutter/material.dart';

/// Displays one app-wide dialog only while the phone has no network transport.
class InternetConnectionGuard extends StatefulWidget {
  const InternetConnectionGuard({
    super.key,
    required this.child,
    required this.navigatorKey,
    required this.connectionChanges,
    required this.checkTransport,
    required this.onRecovered,
  });

  final Widget child;
  final GlobalKey<NavigatorState> navigatorKey;
  final Stream<bool> connectionChanges;
  final Future<bool> Function() checkTransport;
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

  void _showOffline() {
    if (!mounted) return;
    if (!_offline) {
      _offline = true;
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
    try {
      hasTransport = await widget.checkTransport();
    } catch (_) {
      hasTransport = false;
    }
    if (!mounted) return;
    if (revision != _connectionRevision && !_transportConnected) {
      hasTransport = false;
    }
    _checking = false;
    _offline = !hasTransport;
    _syncDialog();
    if (hasTransport) widget.onRecovered();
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
              const Text(
                'لا يوجد اتصال بالإنترنت',
                textAlign: TextAlign.center,
                style: TextStyle(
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
    return widget.child;
  }
}
