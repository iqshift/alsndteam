import 'package:audioplayers/audioplayers.dart';
import 'package:flutter/foundation.dart';

class NewOrderSoundService {
  NewOrderSoundService._();

  static final NewOrderSoundService instance = NewOrderSoundService._();

  final AudioPlayer _player = AudioPlayer();
  final Set<String> _activeOrderKeys = <String>{};
  bool _isConfigured = false;
  bool _isPlaying = false;

  Future<void> startForOrder(String orderKey) async {
    if (orderKey.isEmpty) return;
    _activeOrderKeys.add(orderKey);
    if (_isPlaying) return;

    try {
      if (!_isConfigured) {
        await _player.setReleaseMode(ReleaseMode.loop);
        _isConfigured = true;
      }
      await _player.play(AssetSource('sounds/new_order_alarm.wav'));
      _isPlaying = true;
    } catch (e) {
      if (kDebugMode) debugPrint('Failed to play new order alarm: $e');
    }
  }

  Future<void> stopForOrder(String orderKey) async {
    if (orderKey.isEmpty) return;
    _activeOrderKeys.remove(orderKey);
    if (_activeOrderKeys.isNotEmpty || !_isPlaying) return;

    try {
      await _player.stop();
    } catch (e) {
      if (kDebugMode) debugPrint('Failed to stop new order alarm: $e');
    } finally {
      _isPlaying = false;
    }
  }

  Future<void> stopAll() async {
    _activeOrderKeys.clear();
    if (!_isPlaying) return;

    try {
      await _player.stop();
    } catch (e) {
      if (kDebugMode) debugPrint('Failed to stop all new order alarms: $e');
    } finally {
      _isPlaying = false;
    }
  }
}
