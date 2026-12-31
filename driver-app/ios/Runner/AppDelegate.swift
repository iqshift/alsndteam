import Flutter
import UIKit

@main
@objc class AppDelegate: FlutterAppDelegate, FlutterImplicitEngineDelegate {
  override func application(
    _ application: UIApplication,
    didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?
  ) -> Bool {
    let launched = super.application(application, didFinishLaunchingWithOptions: launchOptions)
    application.registerForRemoteNotifications()
    return launched
  }

  func didInitializeImplicitFlutterEngine(_ engineBridge: FlutterImplicitEngineBridge) {
    GeneratedPluginRegistrant.register(with: engineBridge.pluginRegistry)

    let compressChannel = FlutterMethodChannel(
      name: "com.teamsanad.driver/image_compress",
      binaryMessenger: engineBridge.applicationRegistrar.messenger()
    )
    compressChannel.setMethodCallHandler { call, result in
      guard call.method == "compressToWebp" else {
        result(FlutterMethodNotImplemented)
        return
      }
      guard
        let args = call.arguments as? [String: Any],
        let rawPath = args["path"] as? String,
        !rawPath.isEmpty
      else {
        result(FlutterError(code: "INVALID_ARGS", message: "مسار الصورة غير صالح", details: nil))
        return
      }
      let maxDim = CGFloat((args["maxDim"] as? Int) ?? 512)
      let qualityInt = (args["quality"] as? Int) ?? 72
      let quality = max(0.2, min(1.0, CGFloat(qualityInt) / 100.0))

      DispatchQueue.global(qos: .userInitiated).async {
        guard let image = UIImage(contentsOfFile: rawPath) else {
          DispatchQueue.main.async {
            result(FlutterError(code: "DECODE_FAILED", message: "تعذر قراءة الصورة", details: nil))
          }
          return
        }

        let originalSize = image.size
        let maxSide = max(originalSize.width, originalSize.height)
        let targetSize: CGSize
        if maxSide > maxDim && maxSide > 0 {
          let ratio = maxDim / maxSide
          targetSize = CGSize(
            width: floor(originalSize.width * ratio),
            height: floor(originalSize.height * ratio)
          )
        } else {
          targetSize = originalSize
        }

        let format = UIGraphicsImageRendererFormat()
        format.scale = 1.0
        format.opaque = true
        let renderer = UIGraphicsImageRenderer(size: targetSize, format: format)
        let resized = renderer.image { _ in
          image.draw(in: CGRect(origin: .zero, size: targetSize))
        }

        guard let compressedData = resized.jpegData(compressionQuality: quality) else {
          DispatchQueue.main.async {
            result(FlutterError(code: "ENCODE_FAILED", message: "تعذر ضغط الصورة", details: nil))
          }
          return
        }

        let outUrl = FileManager.default.temporaryDirectory
          .appendingPathComponent("driver_photo_\(Int(Date().timeIntervalSince1970 * 1000)).jpg")
        do {
          try compressedData.write(to: outUrl, options: .atomic)
          DispatchQueue.main.async {
            result(outUrl.path)
          }
        } catch {
          DispatchQueue.main.async {
            result(FlutterError(code: "WRITE_FAILED", message: error.localizedDescription, details: nil))
          }
        }
      }
    }
  }
}
