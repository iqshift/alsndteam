import 'dart:async';
import 'dart:io';

import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';

/// Small launch probe. Read DRIVER_STARTUP lines from logcat in profile mode.
class StartupProbe {
  StartupProbe._();

  static final Stopwatch _clock = Stopwatch();
  static bool _started = false;
  static bool _firstUsefulFrame = false;
  static int _networkRequests = 0;
  static bool _nativeLogReady = false;
  static const MethodChannel _nativeLog = MethodChannel('driver/startup_probe');
  static final Completer<void> _firstUsefulCompleter = Completer<void>();

  static Future<void> get whenFirstUsefulFrame => _firstUsefulCompleter.future;

  static void enableNativeLogging() => _nativeLogReady = true;

  static void _record(String message) {
    debugPrint(message);
    if (!kProfileMode || !_nativeLogReady) return;
    unawaited(_nativeLog
        .invokeMethod<void>('log', message)
        .catchError((Object _) {}));
  }

  static void start() {
    if (_started) return;
    _started = true;
    _clock.start();
    mark('main_start');
  }

  static void mark(String step) {
    if (!_started) start();
    if (!kProfileMode && !kReleaseMode) return;
    _record('DRIVER_STARTUP pid=$pid step=$step '
        'elapsedMs=${_clock.elapsedMilliseconds} requests=$_networkRequests');
  }

  static void duration(String step, Duration elapsed) {
    if (!kProfileMode && !kReleaseMode) return;
    _record('DRIVER_STORAGE step=$step durationUs=${elapsed.inMicroseconds}');
  }

  static void request(String method, String path) {
    if (!_started) start();
    if (_firstUsefulFrame) return;
    _networkRequests++;
    if (!kProfileMode && !kReleaseMode) return;
    _record('DRIVER_STARTUP pid=$pid request=$_networkRequests '
        'method=$method path=$path elapsedMs=${_clock.elapsedMilliseconds}');
  }

  static void usefulFrame(String screen) {
    if (_firstUsefulFrame) return;
    _firstUsefulFrame = true;
    mark('first_useful_frame_$screen');
    _firstUsefulCompleter.complete();
  }
}
