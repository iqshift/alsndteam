import 'dart:async';
import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:driver_app/core/utils/price_formatter.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:connectivity_plus/connectivity_plus.dart';
import 'package:driver_app/core/services/api_service.dart';
import 'package:driver_app/core/services/socket_service.dart';
import 'package:driver_app/core/services/location_service.dart';
import 'package:driver_app/core/services/notification_service.dart';
import 'package:driver_app/features/auth/bloc/auth_bloc.dart';
import 'package:driver_app/features/home/bloc/order_bloc.dart';
import 'package:driver_app/features/home/widgets/order_card.dart';
import 'package:driver_app/features/home/widgets/pending_order_card.dart';
import 'package:driver_app/features/home/widgets/driver_live_map.dart';
import 'package:driver_app/features/home/widgets/reward_celebration_dialog.dart';
import 'package:latlong2/latlong.dart' show LatLng;
import 'package:driver_app/features/auth/screens/login_screen.dart';
import 'package:driver_app/features/wallet/screens/wallet_screen.dart';
import 'package:driver_app/features/wallet/bloc/wallet_bloc.dart';
import 'package:driver_app/features/home/screens/order_history_screen.dart';
import 'package:driver_app/features/home/widgets/low_balance_banner.dart';
import 'package:driver_app/core/config/constants.dart';
import 'package:driver_app/features/home/screens/support_chat_screen.dart';
import 'package:driver_app/core/services/update_service.dart';

import 'package:driver_app/features/profile/screens/profile_screen.dart';
import 'package:geolocator/geolocator.dart';
import 'package:driver_app/core/services/new_order_sound_service.dart';
import 'package:driver_app/core/services/startup_probe.dart';
import 'package:driver_app/core/services/home_tab_store.dart';
import 'package:driver_app/core/services/driver_theme_controller.dart';

class HomeScreen extends StatefulWidget {
  const HomeScreen({super.key});

  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _RoundedTopEdgePainter extends CustomPainter {
  final Color color;

  const _RoundedTopEdgePainter(this.color);

  @override
  void paint(Canvas canvas, Size size) {
    const radius = 20.0;
    final path = Path()
      ..moveTo(0, radius)
      ..quadraticBezierTo(0, 0, radius, 0)
      ..lineTo(size.width - radius, 0)
      ..quadraticBezierTo(size.width, 0, size.width, radius);
    canvas.drawPath(
      path,
      Paint()
        ..color = color
        ..style = PaintingStyle.stroke
        ..strokeWidth = 0.5,
    );
  }

  @override
  bool shouldRepaint(covariant _RoundedTopEdgePainter oldDelegate) =>
      oldDelegate.color != color;
}

class _HomeScreenState extends State<HomeScreen> with WidgetsBindingObserver {
  bool _isAvailable = false;
  bool _initializing = false;
  bool _retryProfileAfterInitialization = false;
  bool _changingAvailability = false;
  int _availabilityRevision = 0;
  bool _syncingLocation = false;
  bool _syncingTracking = false;
  bool _locationPromptOpen = false;
  bool _locationPromptShown = false;
  bool _runtimePromptsChecked = false;
  String? _notificationError;
  bool _notificationsReady = false;
  Future<void> _availabilityCacheWrite = Future<void>.value();
  late LocationService _locationService;
  late SocketService _socketService;
  Timer? _orderSyncTimer;
  AppLifecycleState _lifecycle = AppLifecycleState.resumed;
  int _currentIndex = 0;
  bool _walletTabBuilt = false;
  bool _historyTabBuilt = false;
  bool _tabSelectedByUser = false;
  String? _driverId;
  String? _driverName;
  String? _driverPhotoUrl;
  String _driverVehicleType = 'bike';
  Timer? _locationPingTimer; // ← يُبقي الموقع محدثاً حتى عند الوقوف
  Timer? _locationRetryTimer;
  StreamSubscription? _fcmSub;
  StreamSubscription? _notificationTapSub;
  StreamSubscription? _walletRewardSub;
  StreamSubscription? _locationSub;
  StreamSubscription<ServiceStatus>? _locationStatusSub;
  StreamSubscription<List<ConnectivityResult>>? _connectivitySub;
  int _unreadSupportMessagesCount = 0;
  bool _isGovernorateSupported = true;
  String? _unsupportedGovDriverTitle;
  String? _unsupportedGovDriverSub;
  bool _hasInternet = true;
  bool _updateCheckPending = false;
  bool _updateCheckCompleted = false;
  bool _firstConfirmedOrdersFrame = false;
  String? _lastSwitchBlockReason;
  LatLng? _driverLatLng;
  double? _driverHeading;
  final PageController _ordersPageController =
      PageController(viewportFraction: 0.93);
  int _focusedOrderIndex = 0;

  Future<void> _checkPendingRegistrationBonus() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final raw = prefs.getString('pending_registration_bonus');
      if (raw == null || raw.isEmpty) return;
      await prefs.remove('pending_registration_bonus');
      final decoded = jsonDecode(raw);
      if (decoded is! Map || !mounted) return;
      final amount = decoded['amount'];
      final message = decoded['message']?.toString() ??
          'أهلاً بك في زون دليفري! هذه مكافأة التسجيل الترحيبية في محفظتك';
      final denom = decoded['denomination'] is num
          ? (decoded['denomination'] as num).toInt()
          : int.tryParse(decoded['denomination']?.toString() ?? '');
      if (!mounted) return;
      showDialog(
        context: context,
        barrierDismissible: false,
        builder: (ctx) => RewardCelebrationDialog(
          amount: amount,
          message: message,
          denomination: denom,
          isRegistrationBonus: true,
          onConfirm: () {
            Navigator.pop(ctx);
            context.read<WalletBloc>().add(WalletLoadBalance());
          },
        ),
      );
    } catch (_) {}
  }

  Future<void> _loadInitialMapPosition() async {
    try {
      final perm = await Geolocator.checkPermission();
      if (perm != LocationPermission.always &&
          perm != LocationPermission.whileInUse) {
        return;
      }
      final last = await Geolocator.getLastKnownPosition();
      if (last != null && mounted) {
        setState(() {
          _driverLatLng = LatLng(last.latitude, last.longitude);
        });
      }
      final current = await Geolocator.getCurrentPosition(
        desiredAccuracy: LocationAccuracy.medium,
        timeLimit: const Duration(seconds: 8),
      );
      if (mounted) {
        setState(() {
          _driverLatLng = LatLng(current.latitude, current.longitude);
        });
      }
    } catch (_) {
      // Keep last known position or Baghdad fallback on the map
    }
  }

  ({LatLng location, String name})? _extractRestaurantTargetFromOrder(
      Map<String, dynamic>? source) {
    if (source == null) return null;

    final restaurantMap = source['restaurant'] is Map
        ? Map<String, dynamic>.from(source['restaurant'] as Map)
        : null;
    final rawLat = source['restaurantLat'] ?? restaurantMap?['lat'];
    final rawLng = source['restaurantLng'] ?? restaurantMap?['lng'];
    final lat = rawLat is num
        ? rawLat.toDouble()
        : double.tryParse(rawLat?.toString() ?? '');
    final lng = rawLng is num
        ? rawLng.toDouble()
        : double.tryParse(rawLng?.toString() ?? '');
    if (lat == null || lng == null || (lat == 0 && lng == 0)) return null;

    final name =
        (source['restaurantName'] ?? restaurantMap?['name'] ?? 'المطعم')
            .toString();
    return (location: LatLng(lat, lng), name: name);
  }

  bool _canChangeAvailability(OrderActive state) {
    final reason = state.activeOrders.isNotEmpty
        ? 'active_order'
        : _changingAvailability
            ? 'availability_request'
            : !_isAvailable && state.isStale
                ? 'orders_unconfirmed'
                : !_isAvailable && _driverId == null
                    ? 'profile_not_ready'
                    : 'ready';
    if (reason != _lastSwitchBlockReason) {
      _lastSwitchBlockReason = reason;
      StartupProbe.mark('availability_switch_$reason');
    }
    return reason == 'ready';
  }

  Future<void> _checkUpdateAfterOrders() async {
    if (_updateCheckPending || _updateCheckCompleted || !mounted) return;
    _updateCheckPending = true;
    try {
      final orders = context.read<OrderBloc>();
      OrderState state = orders.state;
      if (state is! OrderActive && state is! OrderError) {
        state = await orders.stream
            .firstWhere((next) => next is OrderActive || next is OrderError)
            .timeout(const Duration(seconds: 12));
      }
      if (!mounted || state is! OrderActive || state.isStale) return;
      _updateCheckCompleted = true;
      StartupProbe.mark('update_check_start');
      await UpdateService.checkAndPromptUpdate(context,
          hasActiveOrder: state.activeOrders.isNotEmpty);
      StartupProbe.mark('update_check_done');
    } catch (_) {
      // Unknown order state must not trigger a forced update during a trip.
    } finally {
      _updateCheckPending = false;
    }
  }

  void _loadUnreadSupportCount() async {
    try {
      final apiService = context.read<ApiService>();
      final messages = await apiService.getSupportMessages();
      final count = messages
          .where((m) => m['sender'] == 'admin' && m['isRead'] == false)
          .length;
      if (mounted) {
        setState(() {
          _unreadSupportMessagesCount = count;
        });
      }
    } catch (_) {}
  }

  void _onNewSupportMessage(dynamic data) {
    if (!mounted) return;
    if (SupportChatScreen.isActive) return;
    final message = Map<String, dynamic>.from(data);
    if (message['driverId'] == _driverId && message['sender'] == 'admin') {
      setState(() {
        _unreadSupportMessagesCount++;
      });
    }
  }

  @override
  void initState() {
    super.initState();
    StartupProbe.mark('home_init');
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) StartupProbe.usefulFrame('home');
      if (mounted) unawaited(_checkUpdateAfterOrders());
      if (mounted) unawaited(_checkPendingRegistrationBonus());
      if (mounted) unawaited(_ensurePlayCompliantRuntimePermissions());
      if (mounted) context.read<WalletBloc>().add(WalletLoadBalance());
    });
    _locationService = context.read<LocationService>();
    _socketService = context.read<SocketService>();
    _locationStatusSub = Geolocator.getServiceStatusStream().listen((status) {
      if (!mounted || (!_isAvailable && !_hasActiveOrder)) return;
      if (status == ServiceStatus.disabled) {
        _retryLocationSilently();
        unawaited(_showLocationSettingsDialog());
      } else if (status == ServiceStatus.enabled) {
        _locationPromptShown = false;
        unawaited(_syncTracking());
      }
    }, onError: (Object _) {});
    final authState = context.read<AuthBloc>().state;
    if (authState is AuthAuthenticated) {
      _driverName = authState.user['name']?.toString();
      final vt = authState.user['vehicleType']?.toString();
      if (vt == 'car' || vt == 'bike') {
        _driverVehicleType = vt!;
      }
      final photo = authState.user['photo']?.toString();
      if (photo != null && photo.isNotEmpty) {
        _driverPhotoUrl = '${AppConstants.socketUrl}$photo';
      }
    }
    unawaited(_restoreTab());
    WidgetsBinding.instance.addObserver(this);
    _orderSyncTimer = Timer.periodic(const Duration(seconds: 30), (_) {
      if (mounted && _lifecycle == AppLifecycleState.resumed) {
        context.read<OrderBloc>().add(OrderLoadMyOrders());
      }
    });
    _initConnectivityWatcher();
    _initServices();
    unawaited(_loadInitialMapPosition());
    context.read<OrderBloc>().add(OrderRestoreCached());
    context.read<OrderBloc>().add(OrderLoadMyOrders());

    // الاستماع الفوري للإشعارات وتحديث القائمة تلقائياً دون سحب الشاشة
    _fcmSub = NotificationService.onNotificationReceived.listen((msg) {
      if (mounted) {
        context.read<OrderBloc>().add(OrderLoadMyOrders(force: true));
      }
    });

    _notificationTapSub = NotificationService.onNotificationTapped.listen(
      _handleNotificationTap,
    );
    WidgetsBinding.instance.addPostFrameCallback((_) {
      final initialTap = NotificationService.takeInitialNotificationTap();
      if (initialTap != null) {
        _handleNotificationTap(initialTap);
      }
    });
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    _lifecycle = state;
    if (state == AppLifecycleState.resumed) {
      StartupProbe.mark('home_resumed');
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) StartupProbe.mark('home_resume_frame');
      });
      if (_driverId != null && !_socketService.isConnected) {
        _socketService.connect(_driverId!);
      }
      _retryMissingProfile();
      if (_isAvailable || _hasActiveOrder) {
        unawaited(_syncTracking());
      }
      context.read<OrderBloc>().add(OrderLoadMyOrders());
      unawaited(_checkUpdateAfterOrders());
    }
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _ordersPageController.dispose();
    _fcmSub?.cancel();
    _notificationTapSub?.cancel();
    _walletRewardSub?.cancel();
    _locationSub?.cancel();
    _locationStatusSub?.cancel();
    _connectivitySub?.cancel();
    _locationPingTimer?.cancel();
    _locationRetryTimer?.cancel();
    _orderSyncTimer?.cancel();
    _locationService.stopTracking();
    _socketService.socket?.off('new_support_message', _onNewSupportMessage);
    unawaited(NewOrderSoundService.instance.stopAll());
    super.dispose();
  }

  void _handleNotificationTap(Map<String, dynamic> data) {
    if (!mounted) return;
    final type = data['type']?.toString();
    final hasOrderId = (data['orderId'] ?? data['id']) != null;
    if (type == 'new_order' || hasOrderId) {
      _selectTab(0);
      context.read<OrderBloc>().add(OrderLoadMyOrders(force: true));
      if (_driverId != null) {
        context.read<SocketService>().connect(_driverId!);
      }
    }
  }

  Future<void> _initConnectivityWatcher() async {
    final connectivity = Connectivity();
    try {
      final result = await connectivity.checkConnectivity();
      _applyConnectivityResult(result);
    } catch (_) {}

    _connectivitySub = connectivity.onConnectivityChanged.listen((result) {
      _applyConnectivityResult(result);
    });
  }

  void _applyConnectivityResult(List<ConnectivityResult> result) {
    final online = result.any((item) => item != ConnectivityResult.none);
    final wasOffline = !_hasInternet;
    if (mounted && online != _hasInternet) {
      setState(() {
        _hasInternet = online;
      });
    }
    if (online && wasOffline) _retryMissingProfile();
  }

  Future<void> _retryAfterNoInternet() async {
    try {
      final result = await Connectivity().checkConnectivity();
      _applyConnectivityResult(result);
    } catch (_) {}
    if (!mounted) return;
    _retryMissingProfile();
    context.read<OrderBloc>().add(OrderLoadMyOrders(force: true));
    context.read<WalletBloc>().add(WalletLoadBalance());
  }

  void _selectTab(int index) {
    if (!mounted) return;
    _tabSelectedByUser = true;
    setState(() {
      _currentIndex = index;
      if (index == 1) _walletTabBuilt = true;
      if (index == 2) _historyTabBuilt = true;
    });
    unawaited(HomeTabStore.write(index));
  }

  Future<void> _restoreTab() async {
    try {
      final index = await HomeTabStore.read();
      if (!mounted || _tabSelectedByUser || index == 0) return;
      setState(() {
        _currentIndex = index;
        _walletTabBuilt = index == 1;
        _historyTabBuilt = index == 2;
      });
    } catch (_) {}
  }

  void _retryMissingProfile() {
    if (!mounted || _driverId != null) return;
    if (_initializing) {
      _retryProfileAfterInitialization = true;
    } else {
      _initServices();
    }
  }

  void _initServices() async {
    if (!mounted || _initializing || _changingAvailability) return;
    _initializing = true;
    final availabilityRevision = _availabilityRevision;
    try {
      final apiService = context.read<ApiService>();
      final socketService = context.read<SocketService>();

      try {
        final profile = await apiService.getProfile();
        StartupProbe.mark('home_profile_ready');
        if (!mounted || !apiService.isAuthenticated) return;
        await apiService.saveCachedUser(profile);
        if (!mounted) return;
        final isAvailable = ['available', 'on_delivery']
            .contains(profile['availabilityStatus']);
        final updateAvailability = !_changingAvailability &&
            availabilityRevision == _availabilityRevision;
        setState(() {
          _driverId = profile['id'];
          _driverName = profile['name'];
          if (updateAvailability) _isAvailable = isAvailable;
          _isGovernorateSupported = profile['isGovernorateSupported'] ?? true;
          _unsupportedGovDriverTitle = profile['unsupportedGovDriverTitle'];
          _unsupportedGovDriverSub = profile['unsupportedGovDriverSub'];
          final photoPath = profile['photo'];
          if (photoPath != null && photoPath.isNotEmpty) {
            _driverPhotoUrl = '${AppConstants.socketUrl}$photoPath';
          }
        });
        // ← مزامنة حالة التوفر مع الـ BLoC فور تحميل الـ Profile
        if (mounted && updateAvailability) {
          context.read<OrderBloc>().add(
                OrderAvailabilityChanged(isAvailable: isAvailable),
              );
        }
        socketService.connect(profile['id']);
        _loadUnreadSupportCount();
        socketService.socket?.off('new_support_message', _onNewSupportMessage);
        socketService.socket?.on('new_support_message', _onNewSupportMessage);

        // تهيئة ومزامنة الإشعارات - تمرير userId مباشرة لضمان التسجيل
        final notificationService = NotificationService(apiService);
        final notificationReady =
            await notificationService.init(userId: profile['id'].toString());
        if (!mounted) return;
        setState(() {
          _notificationsReady = notificationReady;
          _notificationError = notificationReady
              ? null
              : 'تنبيهات الطلبات غير جاهزة. تحقق من إعدادات Firebase والإشعارات.';
        });

        // الاستماع لمكافآت المحفظة وعرض إشعار منبثق فوري
        if (!mounted) return;
        await _walletRewardSub?.cancel();
        _walletRewardSub = socketService.onWalletReward.listen((data) {
          if (mounted) {
            final denom = data['denomination'] is num
                ? (data['denomination'] as num).toInt()
                : int.tryParse(data['denomination']?.toString() ?? '');
            showDialog(
              context: context,
              barrierDismissible: false,
              builder: (ctx) => RewardCelebrationDialog(
                amount: data['amount'],
                message: (data['message'] ?? 'مبروك لقد حصلت على مكافأة')
                    .toString(),
                denomination: denom,
                onConfirm: () {
                  Navigator.pop(ctx);
                  context.read<WalletBloc>().add(WalletLoadBalance());
                },
              ),
            );
          }
        });
      } catch (_) {}

      if (mounted) await _syncTracking();
    } finally {
      _initializing = false;
      if (_retryProfileAfterInitialization && mounted && _driverId == null) {
        _retryProfileAfterInitialization = false;
        _initServices();
      } else {
        _retryProfileAfterInitialization = false;
      }
    }
  }

  bool get _hasActiveOrder {
    final state = context.read<OrderBloc>().state;
    return state is OrderActive && state.activeOrders.isNotEmpty;
  }

  Future<void> _ensurePlayCompliantRuntimePermissions() async {
    if (_runtimePromptsChecked || !mounted) return;
    _runtimePromptsChecked = true;
    await Future<void>.delayed(const Duration(milliseconds: 1400));
    if (!mounted) return;

    // 1. صلاحيات الإشعارات و Full-Screen Intent
    await NotificationService.requestDeliveryRuntimePermissions(
      includeBattery: false,
    );
    if (!mounted) return;

    // 2. إفصاح Google Play الواضح للموقع في الخلفية (Prominent Disclosure)
    try {
      final perm = await Geolocator.checkPermission();
      if (perm != LocationPermission.always && mounted) {
        final prefs = await SharedPreferences.getInstance();
        final disclosed =
            prefs.getBool('bg_location_disclosure_seen_v1') ?? false;
        if (!disclosed && mounted) {
          await prefs.setBool('bg_location_disclosure_seen_v1', true);
          final accepted = await _showBackgroundLocationDisclosureDialog();
          if (accepted == true && mounted) {
            if (perm == LocationPermission.denied) {
              await Geolocator.requestPermission();
            } else {
              await Geolocator.openAppSettings();
            }
          }
        }
      }
    } catch (_) {}

    if (!mounted) return;

    // 3. التحقق من استثناء تحسينات البطارية (Android)
    try {
      final ignored = await NotificationService.isBatteryOptimizationIgnored();
      if (!ignored && mounted) {
        final prefs = await SharedPreferences.getInstance();
        final lastAskedMs = prefs.getInt('battery_prompt_last_ms') ?? 0;
        final nowMs = DateTime.now().millisecondsSinceEpoch;
        // لا نُزعج السائق أكثر من مرة كل 24 ساعة إذا اختار «لاحقاً»
        if (nowMs - lastAskedMs >= const Duration(hours: 24).inMilliseconds) {
          await prefs.setInt('battery_prompt_last_ms', nowMs);
          final go = await _showBatteryOptimizationDialog();
          if (go == true && mounted) {
            await NotificationService.requestBatteryOptimizationExemption();
          }
        }
      }
    } catch (_) {}
  }

  Future<bool?> _showBackgroundLocationDisclosureDialog() {
    final primary = Theme.of(context).primaryColor;
    return showDialog<bool>(
      context: context,
      barrierDismissible: false,
      builder: (dialogContext) => AlertDialog(
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
        title: Row(
          children: [
            Container(
              padding: const EdgeInsets.all(8),
              decoration: BoxDecoration(
                color: primary.withValues(alpha: 0.12),
                shape: BoxShape.circle,
              ),
              child: Icon(Icons.location_on_rounded, color: primary, size: 22),
            ),
            const SizedBox(width: 10),
            const Expanded(
              child: Text(
                'صلاحية الموقع في الخلفية',
                style: TextStyle(
                  fontFamily: 'Cairo',
                  fontSize: 16,
                  fontWeight: FontWeight.w800,
                ),
              ),
            ),
          ],
        ),
        content: const Text(
          'يجمع تطبيق زون كابتن بيانات موقعك الجغرافي حتى عند إغلاق التطبيق أو عدم استخدامه، وذلك لتلقي طلبات التوصيل القريبة منك وتحديث مسار الوصول للمطعم بدقة.\n\nيرجى اختيار «السماح طوال الوقت» لضمان وصول الطلبات بدون انقطاع.',
          style: TextStyle(
            fontFamily: 'Cairo',
            fontSize: 13.5,
            height: 1.6,
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(dialogContext, false),
            child: const Text(
              'لاحقاً',
              style: TextStyle(fontFamily: 'Cairo', fontWeight: FontWeight.w600),
            ),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(dialogContext, true),
            style: FilledButton.styleFrom(backgroundColor: primary),
            child: const Text(
              'موافق والمتابعة',
              style: TextStyle(fontFamily: 'Cairo', fontWeight: FontWeight.w700),
            ),
          ),
        ],
      ),
    );
  }

  Future<bool?> _showBatteryOptimizationDialog() {
    const amber = Color(0xFFD97706);
    return showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
        title: Row(
          children: [
            Container(
              padding: const EdgeInsets.all(8),
              decoration: BoxDecoration(
                color: amber.withValues(alpha: 0.12),
                shape: BoxShape.circle,
              ),
              child: const Icon(
                Icons.battery_charging_full_rounded,
                color: amber,
                size: 22,
              ),
            ),
            const SizedBox(width: 10),
            const Expanded(
              child: Text(
                'تجاهل تحسينات البطارية',
                style: TextStyle(
                  fontFamily: 'Cairo',
                  fontSize: 16,
                  fontWeight: FontWeight.w800,
                ),
              ),
            ),
          ],
        ),
        content: const Text(
          'لضمان وصول إشعارات الطلبات الجديدة فورياً وعدم توقف تتبع الموقع عند قفل الشاشة، يُرجى استثناء «زون كابتن» من تحسينات البطارية.',
          style: TextStyle(
            fontFamily: 'Cairo',
            fontSize: 13.5,
            height: 1.6,
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(dialogContext, false),
            child: const Text(
              'لاحقاً',
              style: TextStyle(fontFamily: 'Cairo', fontWeight: FontWeight.w600),
            ),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(dialogContext, true),
            style: FilledButton.styleFrom(
              backgroundColor: Theme.of(context).primaryColor,
            ),
            child: const Text(
              'تفعيل الآن',
              style: TextStyle(fontFamily: 'Cairo', fontWeight: FontWeight.w700),
            ),
          ),
        ],
      ),
    );
  }

  Future<void> _showLocationSettingsDialog(
      {bool permissionIssue = false}) async {
    if (!mounted || _locationPromptOpen || _locationPromptShown) return;
    _locationPromptOpen = true;
    _locationPromptShown = true;
    try {
      await showDialog<void>(
        context: context,
        builder: (dialogContext) => AlertDialog(
          shape:
              RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
          title: const Text(
            'تفعيل الموقع',
            style: TextStyle(fontFamily: 'Cairo', fontWeight: FontWeight.w800),
          ),
          content: Text(
            permissionIssue
                ? 'يحتاج تطبيق زون كابتن إلى صلاحية الوصول للموقع (يفضّل السماح طوال الوقت) لاستقبال الطلبات القريبة منك.'
                : 'خدمة الموقع (GPS) مغلقة. فعّلها ليتمكن التطبيق من تحديد موقعك وإرسال الطلبات القريبة.',
            style: const TextStyle(fontFamily: 'Cairo', height: 1.6),
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(dialogContext),
              child: const Text('لاحقاً', style: TextStyle(fontFamily: 'Cairo')),
            ),
            FilledButton(
              onPressed: () async {
                Navigator.pop(dialogContext);
                if (permissionIssue) {
                  await Geolocator.openAppSettings();
                } else {
                  await Geolocator.openLocationSettings();
                }
              },
              child: const Text(
                'فتح الإعدادات',
                style: TextStyle(fontFamily: 'Cairo'),
              ),
            ),
          ],
        ),
      );
    } finally {
      _locationPromptOpen = false;
    }
  }

  void _retryLocationSilently() {
    if (!mounted || (!_isAvailable && !_hasActiveOrder)) return;
    _locationRetryTimer ??= Timer.periodic(const Duration(seconds: 10), (_) {
      if (!mounted || _lifecycle != AppLifecycleState.resumed) return;
      if (_locationService.isTracking) {
        unawaited(_sendCurrentLocation());
      } else {
        unawaited(_syncTracking());
      }
    });
  }

  void _locationReady() {
    _locationRetryTimer?.cancel();
    _locationRetryTimer = null;
    _locationPromptShown = false;
  }

  Future<void> _handleLocationFailure() async {
    _retryLocationSilently();
    try {
      if (!await Geolocator.isLocationServiceEnabled()) {
        await _showLocationSettingsDialog();
      } else if (![
        LocationPermission.always,
        LocationPermission.whileInUse,
      ].contains(await Geolocator.checkPermission())) {
        await _showLocationSettingsDialog(permissionIssue: true);
      }
    } catch (_) {
      // A temporary GPS failure is retried without showing an error.
    }
  }

  Future<void> _sendCurrentLocation() async {
    if (_syncingLocation || !mounted || (!_isAvailable && !_hasActiveOrder)) {
      return;
    }
    _syncingLocation = true;
    final api = context.read<ApiService>();
    try {
      final positionTimer = Stopwatch()..start();
      late final Position? position;
      try {
        position = await _locationService.getCurrentPosition(
            activeTrip: _hasActiveOrder);
      } finally {
        StartupProbe.duration(
            'background_location_position', positionTimer.elapsed);
      }
      if (!mounted ||
          !api.isAuthenticated ||
          (!_isAvailable && !_hasActiveOrder)) {
        return;
      }
      final resolvedPos = position;
      if (resolvedPos == null) {
        unawaited(_handleLocationFailure());
        return;
      }
      if (mounted) {
        setState(() {
          _driverLatLng = LatLng(resolvedPos.latitude, resolvedPos.longitude);
          if (resolvedPos.heading >= 0 && resolvedPos.speed > 0.8) {
            _driverHeading = resolvedPos.heading;
          }
        });
      }
      _locationReady();
      // A failed upload does not mean the phone's location permission is broken.
      try {
        final uploadTimer = Stopwatch()..start();
        try {
          await api.updateLocation(resolvedPos.latitude, resolvedPos.longitude);
        } finally {
          StartupProbe.duration(
              'background_location_upload', uploadTimer.elapsed);
        }
      } catch (_) {}
    } catch (_) {
      if (mounted) unawaited(_handleLocationFailure());
    } finally {
      _syncingLocation = false;
    }
  }

  Future<void> _syncTracking() async {
    if (!mounted || _syncingTracking) return;
    _syncingTracking = true;
    try {
      if (!_isAvailable && !_hasActiveOrder) {
        _locationPingTimer?.cancel();
        _locationPingTimer = null;
        _locationRetryTimer?.cancel();
        _locationRetryTimer = null;
        await _locationSub?.cancel();
        _locationSub = null;
        _locationService.stopTracking();
        _locationPromptShown = false;
        return;
      }
      _locationPingTimer ??= Timer.periodic(const Duration(minutes: 1), (_) {
        if (mounted) {
          unawaited(_sendCurrentLocation());
          if (!_locationService.isTracking &&
              _lifecycle == AppLifecycleState.resumed) {
            unawaited(_syncTracking());
          }
        }
      });
      _locationSub ??= _locationService.onLocationUpdate.listen((position) {
        if (!mounted || (!_isAvailable && !_hasActiveOrder)) return;
        setState(() {
          _driverLatLng = LatLng(position.latitude, position.longitude);
          if (position.heading >= 0 && position.speed > 0.8) {
            _driverHeading = position.heading;
          }
        });
        _locationReady();
        if (_socketService.isConnected) {
          _socketService.updateLocation(position.latitude, position.longitude);
        } else {
          // HTTP heartbeat also works when the socket transport is unavailable.
          unawaited(_sendCurrentLocation());
        }
      }, onError: (Object error) {
        if (mounted) unawaited(_handleLocationFailure());
      });
      try {
        if (!await _locationService.startTracking(
            activeTrip: _hasActiveOrder)) {
          throw StateError('location permission');
        }
        await _sendCurrentLocation();
      } catch (_) {
        if (mounted) unawaited(_handleLocationFailure());
      }
    } finally {
      _syncingTracking = false;
    }
  }

  Future<void> _changeAvailability(bool value) async {
    final orderState = context.read<OrderBloc>().state;
    if (_changingAvailability ||
        _hasActiveOrder ||
        (value &&
            (orderState is! OrderActive ||
                orderState.isStale ||
                _driverId == null))) {
      return;
    }
    _availabilityRevision++;
    setState(() => _changingAvailability = true);
    final api = context.read<ApiService>();
    final orders = context.read<OrderBloc>();
    var reconcileNeeded = false;
    final total = Stopwatch()..start();
    final prefix = value ? 'availability_open' : 'availability_close';
    Future<T> measured<T>(String step, Future<T> Function() operation) async {
      final timer = Stopwatch()..start();
      try {
        return await operation();
      } finally {
        StartupProbe.duration('${prefix}_$step', timer.elapsed);
      }
    }

    try {
      if (value) {
        if (!_notificationsReady) {
          final ready = await measured('notification_init',
              () => NotificationService(api).init(userId: _driverId));
          if (!ready) throw StateError('تنبيهات الطلبات غير جاهزة');
          setState(() {
            _notificationsReady = true;
            _notificationError = null;
          });
        }
        final balance = await measured('balance', api.getBalance);
        if ((double.tryParse(balance['balance'].toString()) ?? 0) <= 0) {
          throw StateError('يرجى شحن المحفظة قبل فتح فترة العمل');
        }
        if (!await measured('notification_permission',
            NotificationService.requestPermissionExplicitly)) {
          throw StateError('فعّل الإشعارات لاستقبال تنبيهات الطلبات');
        }
      }
      if (!mounted || !api.isAuthenticated) return;
      await measured('server_confirmation',
          () => api.updateAvailability(value ? 'available' : 'offline'));
      if (!mounted) return;
      setState(() => _isAvailable = value);
      StartupProbe.mark('${prefix}_confirmed');
      orders.add(OrderAvailabilityChanged(isAvailable: value));
      _availabilityCacheWrite = _availabilityCacheWrite
          .then((_) => _cacheConfirmedAvailability(api, value));
      unawaited(_availabilityCacheWrite);
    } catch (_) {
      // Keep the last confirmed state, then reconcile ambiguous network failures.
      reconcileNeeded = true;
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(
            content: Text(
          value
              ? 'تعذر فتح فترة العمل. تحقق من الرصيد والإنترنت والإشعارات.'
              : 'لم يتم تأكيد إغلاق فترة العمل؛ قد تبقى متاحاً على الخادم. أعد المحاولة.',
        )));
      }
    } finally {
      StartupProbe.duration('${prefix}_total', total.elapsed);
      if (mounted) {
        setState(() => _changingAvailability = false);
        unawaited(_syncTracking());
        // A timed-out write may still have reached the server.
        if (reconcileNeeded) _initServices();
      }
    }
  }

  Future<void> _cacheConfirmedAvailability(ApiService api, bool value) async {
    try {
      final profile = await api.getCachedUser();
      if (profile == null) return;
      profile['availabilityStatus'] = value ? 'available' : 'offline';
      await api.saveCachedUser(profile);
    } catch (_) {
      // The next profile refresh repairs the optional launch cache.
    }
  }

  void _contactSupport() async {
    if (_driverId != null) {
      setState(() {
        _unreadSupportMessagesCount = 0;
      });
      await Navigator.push(
        context,
        MaterialPageRoute(
          builder: (_) => SupportChatScreen(
            driverId: _driverId!,
            driverName: _driverName ?? 'شريك التوصيل',
          ),
        ),
      );
      _loadUnreadSupportCount();
    }
  }

  @override
  Widget build(BuildContext context) {
    return PopScope(
      canPop: false,
      onPopInvokedWithResult: (didPop, _) {
        if (didPop) return;
        if (_currentIndex != 0) {
          _selectTab(0);
          return;
        }
        ScaffoldMessenger.of(context)
          ..hideCurrentSnackBar()
          ..showSnackBar(const SnackBar(
            content: Text('للعودة إلى الخلفية استخدم زر الرئيسية في الهاتف'),
          ));
      },
      child: BlocListener<AuthBloc, AuthState>(
        listener: (context, state) {
          if (state is AuthAuthenticated && state.actionError != null) {
            ScaffoldMessenger.of(context)
                .showSnackBar(SnackBar(content: Text(state.actionError!)));
          } else if (state is AuthError) {
            ScaffoldMessenger.of(context)
                .showSnackBar(SnackBar(content: Text(state.message)));
          }
          if (state is AuthUnauthenticated) {
            context.read<OrderBloc>().add(OrderSessionReset());
            context.read<WalletBloc>().add(WalletSessionReset());
            Navigator.pushAndRemoveUntil(
              context,
              MaterialPageRoute(builder: (_) => const LoginScreen()),
              (route) => false,
            );
          }
        },
        child: Scaffold(
          backgroundColor: Theme.of(context).scaffoldBackgroundColor,
          appBar: AppBar(
            centerTitle: false,
            title: Row(
              children: [
                GestureDetector(
                  onTap: () async {
                    await Navigator.push(
                      context,
                      MaterialPageRoute(builder: (_) => const ProfileScreen()),
                    );
                    _initServices();
                  },
                  child: Container(
                    decoration: BoxDecoration(
                      shape: BoxShape.circle,
                      border: Border.all(
                          color: Theme.of(context)
                              .primaryColor
                              .withValues(alpha: 0.2),
                          width: 1.5),
                    ),
                    child: CircleAvatar(
                      radius: 20,
                      backgroundColor: Colors.white,
                      backgroundImage: _driverPhotoUrl != null
                          ? NetworkImage(_driverPhotoUrl!)
                          : null,
                      child: _driverPhotoUrl == null
                          ? const Icon(Icons.person_rounded,
                              size: 20, color: Color(0xFF94A3B8))
                          : null,
                    ),
                  ),
                ),
                const SizedBox(width: 10),
                Flexible(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      const Text(
                        'مرحباً بك شريكنا المتميز',
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(
                          fontFamily: 'Cairo',
                          fontSize: 10,
                          color: Color(0xFF64748B),
                        ),
                      ),
                      Text(
                        _driverName ?? 'شريك التوصيل',
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(
                          fontFamily: 'Cairo',
                          fontSize: 14,
                          fontWeight: FontWeight.w900,
                          color: Theme.of(context).colorScheme.onSurface,
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
            actions: [
              Badge(
                label: Text('$_unreadSupportMessagesCount'),
                isLabelVisible: _unreadSupportMessagesCount > 0,
                backgroundColor: const Color(0xFFEF4444),
                child: IconButton(
                  icon: Icon(Icons.support_agent_rounded,
                      color: Theme.of(context).primaryColor),
                  tooltip: 'الدعم الفني',
                  onPressed: _contactSupport,
                ),
              ),
              IconButton(
                icon: Icon(Icons.history_rounded,
                    color: _currentIndex == 2
                        ? Theme.of(context).primaryColor
                        : const Color(0xFF64748B)),
                tooltip: 'السجل',
                onPressed: () => _selectTab(2),
              ),
              IconButton(
                icon: Icon(
                  Theme.of(context).brightness == Brightness.dark
                      ? Icons.light_mode_rounded
                      : Icons.dark_mode_rounded,
                  color: Theme.of(context).brightness == Brightness.dark
                      ? const Color(0xFFFFD166)
                      : const Color(0xFF64748B),
                ),
                tooltip: Theme.of(context).brightness == Brightness.dark
                    ? 'الوضع المضيء'
                    : 'الوضع المظلم',
                onPressed: () async {
                  try {
                    await context.read<DriverThemeController>().toggle();
                  } catch (_) {
                    if (context.mounted) {
                      ScaffoldMessenger.of(context).showSnackBar(
                        const SnackBar(content: Text('تعذر حفظ إعداد المظهر')),
                      );
                    }
                  }
                },
              ),
            ],
          ),
          body: IndexedStack(
            index: _currentIndex,
            children: [
              _buildHomeTab(),
              _walletTabBuilt ? const WalletScreen() : const SizedBox.shrink(),
              _historyTabBuilt
                  ? const OrderHistoryScreen()
                  : const SizedBox.shrink(),
            ],
          ),
          bottomNavigationBar: _buildBottomBar(),
        ),
      ),
    );
  }

  Widget _buildBottomBar() {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final backgroundColor =
        isDark ? DriverThemeController.darkBackground : Colors.white;
    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: SystemUiOverlayStyle(
        systemNavigationBarColor: backgroundColor,
        systemNavigationBarIconBrightness:
            isDark ? Brightness.light : Brightness.dark,
      ),
      child: CustomPaint(
        foregroundPainter: _RoundedTopEdgePainter(
          isDark ? Colors.white : DriverThemeController.darkBackground,
        ),
        child: Container(
          decoration: BoxDecoration(
            color: backgroundColor,
            borderRadius: const BorderRadius.vertical(top: Radius.circular(20)),
          ),
          child: SafeArea(
            top: false,
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 9),
              child: Row(
                children: [
                  Expanded(
                    child: _buildBottomDestination(
                      icon: Icons.home_rounded,
                      label: 'الرئيسية',
                      index: 0,
                    ),
                  ),
                  BlocBuilder<OrderBloc, OrderState>(
                    builder: (context, state) =>
                        _buildAvailabilityButton(state),
                  ),
                  Expanded(
                    child: _buildBottomDestination(
                      icon: Icons.account_balance_wallet_rounded,
                      label: 'المحفظة',
                      index: 1,
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }

  Widget _buildBottomDestination({
    required IconData icon,
    required String label,
    required int index,
  }) {
    final selected = _currentIndex == index;
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final color = selected
        ? (isDark ? const Color(0xFF39D6C8) : const Color(0xFF008F89))
        : (isDark ? Colors.white70 : const Color(0xFF4A5A6B));
    return InkWell(
      borderRadius: BorderRadius.circular(14),
      onTap: () => _selectTab(index),
      child: SizedBox(
        height: 56,
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Icon(icon, size: 24, color: color),
            const SizedBox(height: 2),
            Text(label,
                style: TextStyle(
                    color: color,
                    fontFamily: 'Cairo',
                    fontSize: 11,
                    fontWeight: selected ? FontWeight.w800 : FontWeight.w600)),
          ],
        ),
      ),
    );
  }

  Widget _buildAvailabilityButton(OrderState state) {
    final canChange = state is OrderActive && _canChangeAvailability(state);
    final checking = state is! OrderActive;
    final label = _changingAvailability
        ? 'جارٍ التحديث'
        : checking
            ? 'جارٍ التحقق'
            : _isAvailable
                ? 'مفتوح'
                : 'مغلق';
    return Semantics(
      button: true,
      enabled: canChange,
      label: 'فترة العمل: $label',
      child: InkWell(
        borderRadius: BorderRadius.circular(30),
        onTap: canChange ? () => _changeAvailability(!_isAvailable) : null,
        child: AnimatedContainer(
          duration: const Duration(milliseconds: 220),
          width: 142,
          height: 48,
          padding: const EdgeInsets.symmetric(horizontal: 6),
          decoration: BoxDecoration(
            color: _isAvailable
                ? const Color(0xFF00AFA5)
                : const Color(0xFF414A5C),
            borderRadius: BorderRadius.circular(30),
            border: Border.all(
              color: _isAvailable
                  ? const Color(0xFF6BFFEA)
                  : Colors.white.withValues(alpha: 0.22),
            ),
            boxShadow: _isAvailable
                ? [
                    BoxShadow(
                      color: const Color(0xFF00D9C8).withValues(alpha: 0.48),
                      blurRadius: 18,
                      spreadRadius: 1,
                    ),
                  ]
                : null,
          ),
          child: Stack(
            children: [
              AnimatedAlign(
                duration: const Duration(milliseconds: 220),
                curve: Curves.easeInOut,
                alignment:
                    _isAvailable ? Alignment.centerRight : Alignment.centerLeft,
                child: SizedBox(
                  width: 86,
                  child: Text(label,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      textAlign: TextAlign.center,
                      style: const TextStyle(
                          color: Colors.white,
                          fontFamily: 'Cairo',
                          fontSize: 13,
                          fontWeight: FontWeight.w800)),
                ),
              ),
              AnimatedAlign(
                duration: const Duration(milliseconds: 220),
                curve: Curves.easeInOut,
                alignment:
                    _isAvailable ? Alignment.centerLeft : Alignment.centerRight,
                child: CircleAvatar(
                  radius: 17,
                  backgroundColor: Colors.white,
                  child: _changingAvailability
                      ? const SizedBox(
                          width: 16,
                          height: 16,
                          child: CircularProgressIndicator(strokeWidth: 2),
                        )
                      : Icon(Icons.power_settings_new_rounded,
                          size: 20,
                          color: _isAvailable
                              ? const Color(0xFF008F86)
                              : const Color(0xFF555E70)),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildHomeTab() {
    return BlocConsumer<OrderBloc, OrderState>(
      listener: (context, state) {
        if (state is OrderActive) {
          if (!state.isStale) _retryMissingProfile();
          final activeTrip = state.activeOrders.isNotEmpty;
          if (_locationService.isTracking &&
              _locationService.activeTripMode != activeTrip) {
            unawaited(_locationService.startTracking(activeTrip: activeTrip));
          }
          if (!state.isStale && !_firstConfirmedOrdersFrame) {
            _firstConfirmedOrdersFrame = true;
            WidgetsBinding.instance.addPostFrameCallback((_) {
              if (mounted) StartupProbe.mark('orders_confirmed_frame');
            });
          }
          if (state.actionError != null &&
              state.actionError != noInternetMessage) {
            ScaffoldMessenger.of(context).showSnackBar(
              SnackBar(
                content: Text(
                  state.actionError!,
                  style: const TextStyle(fontFamily: 'Cairo'),
                ),
                backgroundColor: Colors.red,
              ),
            );
          }
          if (state.lastUpdatedStatus == 'delivered' ||
              state.lastUpdatedStatus == 'cancelled') {
            _initServices();
            context.read<WalletBloc>().add(WalletLoadBalance());
            // ─── إجبار السائق على فحص التحديث فور إتمام التوصيل ───
            UpdateService.checkAndPromptUpdate(context,
                hasActiveOrder: state.activeOrders.isNotEmpty);
          }
        }
      },
      builder: (context, state) {
        if (state is OrderInitial || state is OrderLoading) {
          if (!_hasInternet) {
            return _buildNoInternetView();
          }
          return const Center(child: CircularProgressIndicator());
        }

        if (state is OrderActive) {
          final isDark = Theme.of(context).brightness == Brightness.dark;
          final hasPending = state.pendingBroadcasts.isNotEmpty &&
              state.activeOrders.length < maxAutomaticActiveOrders;
          final hasActive = state.activeOrder != null;
          final carouselItems =
              <({bool isPending, Map<String, dynamic> order})>[
            if (hasPending)
              ...state.pendingBroadcasts
                  .map((o) => (isPending: true, order: o)),
            if (hasActive)
              ...state.activeOrders.map((o) => (isPending: false, order: o)),
          ];
          final hasOrderPanel = carouselItems.isNotEmpty;
          final safeIndex = hasOrderPanel
              ? _focusedOrderIndex.clamp(0, carouselItems.length - 1)
              : 0;
          final focusedItem = hasOrderPanel ? carouselItems[safeIndex] : null;
          final target = _extractRestaurantTargetFromOrder(focusedItem?.order);

          final screenHeight = MediaQuery.of(context).size.height;
          final focusedRawNotes =
              (focusedItem?.order['nearestLandmark']?.toString().trim() ?? '')
                  .replaceFirst(
                      RegExp(r'^المركبة\s*:\s*(دراجة|سيارة)\s*(\|\s*)?'), '')
                  .trim();
          final focusedHasNotes =
              focusedRawNotes.isNotEmpty && focusedRawNotes != 'لا يوجد';
          final cardViewportHeight = focusedItem == null
              ? 0.0
              : (focusedItem.isPending
                      ? (focusedHasNotes ? 225.0 : 184.0)
                      : (focusedHasNotes ? 186.0 : 138.0))
                  .clamp(132.0, screenHeight * 0.36);
          final bottomOverlayPad =
              hasOrderPanel ? (cardViewportHeight + 52.0) : 16.0;

          return Stack(
            children: [
              // 1. خريطة OpenStreetMap الحية بثيم نظيف وموقع السائق ومسار المطعم
              Positioned.fill(
                child: DriverLiveMap(
                  driverLocation: _driverLatLng,
                  driverHeading: _driverHeading,
                  driverVehicleType: _driverVehicleType,
                  restaurantLocation: target?.location,
                  restaurantName: target?.name,
                  isActiveTrip: focusedItem != null && !focusedItem.isPending,
                  bottomOverlayPadding: bottomOverlayPad,
                  onRecenterPressed: _loadInitialMapPosition,
                ),
              ),

              // 2. تنبيهات علوية خفيفة (رصيد منخفض / مزامنة)
              Positioned(
                top: target != null ? 58 : 10,
                left: 12,
                right: 12,
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    if (state.isBusy)
                      const Padding(
                        padding: EdgeInsets.only(bottom: 6),
                        child: ClipRRect(
                          borderRadius: BorderRadius.all(Radius.circular(99)),
                          child: LinearProgressIndicator(minHeight: 3),
                        ),
                      ),
                    LowBalanceBanner(onTapRecharge: () => _selectTab(1)),
                    if (_notificationError != null)
                      Container(
                        margin: const EdgeInsets.only(top: 6),
                        padding: const EdgeInsets.symmetric(
                            horizontal: 12, vertical: 8),
                        decoration: BoxDecoration(
                          color: Colors.red.shade50,
                          borderRadius: BorderRadius.circular(12),
                          border: Border.all(color: Colors.red.shade200),
                        ),
                        child: Text(
                          _notificationError!,
                          style: const TextStyle(
                              color: Colors.red,
                              fontSize: 12,
                              fontFamily: 'Cairo'),
                        ),
                      ),
                  ],
                ),
              ),

              // 3. بطاقات الطلبات العائمة بالتقليب الأفقي (تظهر فقط عند وجود طلبات)
              if (hasOrderPanel)
                Positioned(
                  left: 0,
                  right: 0,
                  bottom: 0,
                  child: Container(
                    padding: const EdgeInsets.only(top: 8, bottom: 10),
                    decoration: BoxDecoration(
                      color: isDark
                          ? const Color(0xFF0F172A).withValues(alpha: 0.94)
                          : Colors.white.withValues(alpha: 0.95),
                      borderRadius:
                          const BorderRadius.vertical(top: Radius.circular(24)),
                      boxShadow: [
                        BoxShadow(
                          color: Colors.black.withValues(alpha: 0.16),
                          blurRadius: 20,
                          offset: const Offset(0, -4),
                        ),
                      ],
                    ),
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Padding(
                          padding: const EdgeInsets.fromLTRB(16, 2, 16, 6),
                          child: Row(
                            children: [
                              Container(
                                width: 8,
                                height: 8,
                                decoration: BoxDecoration(
                                  color: focusedItem!.isPending
                                      ? const Color(0xFFF59E0B)
                                      : const Color(0xFF10B981),
                                  shape: BoxShape.circle,
                                ),
                              ),
                              const SizedBox(width: 8),
                              Text(
                                focusedItem.isPending
                                    ? 'طلبات متاحة (${state.pendingBroadcasts.length})'
                                    : 'طلباتي النشطة (${state.activeOrders.length})',
                                style: TextStyle(
                                  fontSize: 13.5,
                                  fontWeight: FontWeight.w900,
                                  color:
                                      Theme.of(context).colorScheme.onSurface,
                                  fontFamily: 'Cairo',
                                ),
                              ),
                              const Spacer(),
                              if (carouselItems.length > 1)
                                Container(
                                  padding: const EdgeInsets.symmetric(
                                      horizontal: 9, vertical: 3),
                                  decoration: BoxDecoration(
                                    color: Theme.of(context)
                                        .primaryColor
                                        .withValues(alpha: 0.1),
                                    borderRadius: BorderRadius.circular(999),
                                  ),
                                  child: Text(
                                    '${safeIndex + 1} / ${carouselItems.length}',
                                    style: TextStyle(
                                      fontSize: 11.5,
                                      fontWeight: FontWeight.w800,
                                      color: Theme.of(context).primaryColor,
                                      fontFamily: 'Cairo',
                                    ),
                                  ),
                                ),
                            ],
                          ),
                        ),
                        SizedBox(
                          height: cardViewportHeight,
                          child: PageView.builder(
                            controller: _ordersPageController,
                            itemCount: carouselItems.length,
                            onPageChanged: (index) {
                              if (mounted && _focusedOrderIndex != index) {
                                setState(() => _focusedOrderIndex = index);
                              }
                            },
                            itemBuilder: (context, index) {
                              final item = carouselItems[index];
                              return SingleChildScrollView(
                                padding:
                                    const EdgeInsets.symmetric(horizontal: 2),
                                child: item.isPending
                                    ? PendingOrderCard(
                                        key: ValueKey(item.order['orderId']),
                                        order: item.order,
                                        enabled:
                                            !state.isStale && !state.isBusy,
                                        onAccept: () {
                                          context.read<OrderBloc>().add(
                                                OrderAcceptRequested(
                                                    orderId:
                                                        item.order['orderId']),
                                              );
                                        },
                                        onReject: () {
                                          context.read<OrderBloc>().add(
                                                OrderRejectRequested(
                                                    orderId:
                                                        item.order['orderId']),
                                              );
                                        },
                                      )
                                    : OrderCard(
                                        key: ValueKey(item.order['id']),
                                        order: item.order,
                                        canUpdate:
                                            !state.isStale && !state.isBusy,
                                      ),
                              );
                            },
                          ),
                        ),
                        if (carouselItems.length > 1)
                          Padding(
                            padding: const EdgeInsets.only(top: 6),
                            child: Row(
                              mainAxisAlignment: MainAxisAlignment.center,
                              children: List.generate(
                                carouselItems.length,
                                (idx) {
                                  final active = idx == safeIndex;
                                  return AnimatedContainer(
                                    duration: const Duration(milliseconds: 200),
                                    margin: const EdgeInsets.symmetric(
                                        horizontal: 3),
                                    width: active ? 20 : 7,
                                    height: 7,
                                    decoration: BoxDecoration(
                                      color: active
                                          ? Theme.of(context).primaryColor
                                          : const Color(0xFFCBD5E1),
                                      borderRadius: BorderRadius.circular(99),
                                    ),
                                  );
                                },
                              ),
                            ),
                          ),
                      ],
                    ),
                  ),
                ),
            ],
          );
        }

        if (state is OrderError &&
            (state.message == noInternetMessage || !_hasInternet)) {
          return _buildNoInternetView();
        }

        if (state is OrderError) {
          return _buildErrorView(state.message);
        }

        return _buildErrorView('خطأ في تحميل البيانات');
      },
    );
  }

  Widget _buildNoInternetView() {
    return RefreshIndicator(
      onRefresh: _retryAfterNoInternet,
      child: ListView(
        physics: const AlwaysScrollableScrollPhysics(),
        padding: const EdgeInsets.all(24),
        children: [
          SizedBox(height: MediaQuery.of(context).size.height * 0.18),
          Center(
            child: Column(
              children: [
                Container(
                  padding: const EdgeInsets.all(26),
                  decoration: BoxDecoration(
                    color: const Color(0xFFEF4444).withValues(alpha: 0.08),
                    shape: BoxShape.circle,
                  ),
                  child: const Icon(
                    Icons.wifi_off_rounded,
                    size: 68,
                    color: Color(0xFFEF4444),
                  ),
                ),
                const SizedBox(height: 22),
                Text(
                  'لا يوجد اتصال بالإنترنت',
                  textAlign: TextAlign.center,
                  style: TextStyle(
                    fontFamily: 'Cairo',
                    fontSize: 19,
                    fontWeight: FontWeight.w900,
                    color: Theme.of(context).colorScheme.onSurface,
                  ),
                ),
                const SizedBox(height: 8),
                const Text(
                  'تحقق من الشبكة ثم اضغط تحديث لإعادة تحميل الطلبات.',
                  textAlign: TextAlign.center,
                  style: TextStyle(
                    fontFamily: 'Cairo',
                    fontSize: 13,
                    height: 1.6,
                    color: Color(0xFF64748B),
                  ),
                ),
                const SizedBox(height: 22),
                ElevatedButton.icon(
                  onPressed: _retryAfterNoInternet,
                  icon: const Icon(Icons.refresh_rounded),
                  label: const Text(
                    'تحديث',
                    style: TextStyle(
                      fontFamily: 'Cairo',
                      fontWeight: FontWeight.bold,
                    ),
                  ),
                  style: ElevatedButton.styleFrom(
                    backgroundColor: Theme.of(context).primaryColor,
                    foregroundColor: Colors.white,
                    padding: const EdgeInsets.symmetric(
                      horizontal: 28,
                      vertical: 13,
                    ),
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(14),
                    ),
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildErrorView(String message) {
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Icon(
              Icons.error_outline_rounded,
              size: 58,
              color: Color(0xFFEF4444),
            ),
            const SizedBox(height: 14),
            Text(
              message,
              textAlign: TextAlign.center,
              style: TextStyle(
                fontFamily: 'Cairo',
                fontSize: 15,
                fontWeight: FontWeight.bold,
                color: Theme.of(context).colorScheme.onSurface,
              ),
            ),
            const SizedBox(height: 18),
            OutlinedButton.icon(
              onPressed: _retryAfterNoInternet,
              icon: const Icon(Icons.refresh_rounded),
              label: const Text('تحديث'),
            ),
          ],
        ),
      ),
    );
  }
}
