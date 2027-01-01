package com.teamsanad.driver

import android.app.ActivityManager
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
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
import java.io.File
import java.io.FileOutputStream

class MainActivity : FlutterActivity() {
    private val batteryOptimizationChannel = "flutter/battery_optimization"
    private val startupProbeChannel = "driver/startup_probe"
    private val imageCompressChannel = "com.teamsanad.driver/image_compress"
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
                "isIgnoringBatteryOptimizations" -> {
                    result.success(isIgnoringBatteryOptimizations())
                }
                "requestIgnoreBatteryOptimizations" -> {
                    requestIgnoreBatteryOptimizations()
                    result.success(true)
                }
                else -> result.notImplemented()
            }
        }

        MethodChannel(
            flutterEngine.dartExecutor.binaryMessenger,
            imageCompressChannel
        ).setMethodCallHandler { call, result ->
            if (call.method == "compressToWebp") {
                val inputPath = call.argument<String>("path")
                val maxDim = call.argument<Int>("maxDim") ?: 512
                val quality = call.argument<Int>("quality") ?: 72
                if (inputPath.isNullOrEmpty()) {
                    result.error("INVALID_PATH", "Image path is required", null)
                    return@setMethodCallHandler
                }
                try {
                    val outPath = compressImageToWebp(inputPath, maxDim, quality)
                    result.success(outPath)
                } catch (e: Exception) {
                    result.error("COMPRESS_FAILED", e.message, null)
                }
            } else {
                result.notImplemented()
            }
        }
    }

    @Suppress("DEPRECATION")
    private fun compressImageToWebp(inputPath: String, maxDim: Int, quality: Int): String {
        val original = BitmapFactory.decodeFile(inputPath)
            ?: throw IllegalStateException("Could not decode image")

        val width = original.width
        val height = original.height
        val scaled = if (width > maxDim || height > maxDim) {
            val ratio = minOf(maxDim.toFloat() / width, maxDim.toFloat() / height)
            val newW = maxOf(1, (width * ratio).toInt())
            val newH = maxOf(1, (height * ratio).toInt())
            Bitmap.createScaledBitmap(original, newW, newH, true).also {
                if (it !== original) original.recycle()
            }
        } else {
            original
        }

        val outFile = File(cacheDir, "avatar_${System.currentTimeMillis()}.webp")
        val format = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            Bitmap.CompressFormat.WEBP_LOSSY
        } else {
            Bitmap.CompressFormat.WEBP
        }
        FileOutputStream(outFile).use { fos ->
            scaled.compress(format, quality, fos)
            fos.flush()
        }
        scaled.recycle()
        return outFile.absolutePath
    }

    private fun isIgnoringBatteryOptimizations(): Boolean {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) return true
        val powerManager = getSystemService(POWER_SERVICE) as PowerManager
        return powerManager.isIgnoringBatteryOptimizations(packageName)
    }

    private fun requestIgnoreBatteryOptimizations() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) return
        if (isIgnoringBatteryOptimizations()) return

        try {
            val intent = Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS).apply {
                data = Uri.parse("package:$packageName")
            }
            startActivity(intent)
        } catch (_: Exception) {
            try {
                startActivity(Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS))
            } catch (_: Exception) {
            }
        }
    }
}
