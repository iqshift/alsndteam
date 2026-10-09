package com.teamsanad.driver

import android.app.ActivityManager
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Process
import android.os.PowerManager
import android.provider.Settings
import android.util.Log
import io.flutter.embedding.android.FlutterActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodChannel

class MainActivity : FlutterActivity() {
    private val batteryOptimizationChannel = "flutter/battery_optimization"
    private val startupProbeChannel = "driver/startup_probe"
    private val lifecycleTag = "DRIVER_LIFECYCLE"

    override fun onCreate(savedInstanceState: Bundle?) {
        Log.i(lifecycleTag, "onCreate pid=${Process.myPid()} restored=${savedInstanceState != null}")
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            val manager = getSystemService(ACTIVITY_SERVICE) as ActivityManager
            manager.getHistoricalProcessExitReasons(packageName, 0, 1).firstOrNull()?.let {
                Log.i(lifecycleTag, "previousExit pid=${it.pid} reason=${it.reason} time=${it.timestamp}")
            }
        }
        super.onCreate(savedInstanceState)
    }

    override fun onStop() {
        Log.i(lifecycleTag, "onStop pid=${Process.myPid()} finishing=$isFinishing")
        super.onStop()
    }

    override fun onDestroy() {
        Log.i(lifecycleTag, "onDestroy pid=${Process.myPid()} finishing=$isFinishing changingConfig=$isChangingConfigurations")
        super.onDestroy()
    }

    @Deprecated("Observe legacy back navigation without changing it")
    override fun onBackPressed() {
        Log.i(lifecycleTag, "onBackPressed pid=${Process.myPid()}")
        super.onBackPressed()
    }

    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)

        MethodChannel(flutterEngine.dartExecutor.binaryMessenger, startupProbeChannel)
            .setMethodCallHandler { call, result ->
                if (call.method == "log" && call.arguments is String) {
                    Log.i("DRIVER_STARTUP", call.arguments as String)
                    result.success(null)
                } else {
                    result.notImplemented()
                }
            }

        MethodChannel(
            flutterEngine.dartExecutor.binaryMessenger,
            batteryOptimizationChannel
        ).setMethodCallHandler { call, result ->
            when (call.method) {
                "requestIgnoreBatteryOptimizations" -> {
                    requestIgnoreBatteryOptimizations()
                    result.success(true)
                }
                else -> result.notImplemented()
            }
        }
    }

    private fun requestIgnoreBatteryOptimizations() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) return

        val powerManager = getSystemService(POWER_SERVICE) as PowerManager
        if (powerManager.isIgnoringBatteryOptimizations(packageName)) return

        val intent = Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS).apply {
            data = Uri.parse("package:$packageName")
        }
        startActivity(intent)
    }
}
