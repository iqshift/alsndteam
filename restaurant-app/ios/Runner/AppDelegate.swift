import Flutter
import Photos
import UIKit

@main
@objc class AppDelegate: FlutterAppDelegate, FlutterImplicitEngineDelegate {
  override func application(
    _ application: UIApplication,
    didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?
  ) -> Bool {
    let launched = super.application(application, didFinishLaunchingWithOptions: launchOptions)
    // Explicitly start APNs registration. Firebase swizzling receives the token
    // and maps it to the FCM token used by the backend.
    application.registerForRemoteNotifications()
    return launched
  }

  func didInitializeImplicitFlutterEngine(_ engineBridge: FlutterImplicitEngineBridge) {
    GeneratedPluginRegistrant.register(with: engineBridge.pluginRegistry)

    let galleryChannel = FlutterMethodChannel(
      name: "com.teamsanad.restaurant/gallery",
      binaryMessenger: engineBridge.applicationRegistrar.messenger()
    )
    galleryChannel.setMethodCallHandler { [weak self] call, result in
      guard call.method == "saveImage" else {
        result(FlutterMethodNotImplemented)
        return
      }
      guard
        let args = call.arguments as? [String: Any],
        let typedData = args["bytes"] as? FlutterStandardTypedData
      else {
        result(FlutterError(code: "INVALID_ARGS", message: "بيانات الصورة غير صالحة", details: nil))
        return
      }
      let fileName = (args["fileName"] as? String) ?? "zone_prices.png"
      self?.saveImageToPhotoLibrary(data: typedData.data, fileName: fileName, result: result)
    }
  }

  private func saveImageToPhotoLibrary(
    data: Data,
    fileName: String,
    result: @escaping FlutterResult
  ) {
    let performSave = {
      PHPhotoLibrary.shared().performChanges({
        let request = PHAssetCreationRequest.forAsset()
        let options = PHAssetResourceCreationOptions()
        options.originalFilename = fileName
        request.addResource(with: .photo, data: data, options: options)
      }) { success, error in
        DispatchQueue.main.async {
          if success {
            result(true)
          } else {
            result(
              FlutterError(
                code: "SAVE_FAILED",
                message: error?.localizedDescription ?? "تعذر حفظ الصورة في المعرض",
                details: nil
              )
            )
          }
        }
      }
    }

    if #available(iOS 14, *) {
      PHPhotoLibrary.requestAuthorization(for: .addOnly) { status in
        if status == .authorized || status == .limited {
          performSave()
        } else {
          DispatchQueue.main.async {
            result(
              FlutterError(
                code: "PERMISSION_DENIED",
                message: "يرجى السماح بالوصول إلى الصور لحفظ قائمة الأسعار",
                details: nil
              )
            )
          }
        }
      }
    } else {
      PHPhotoLibrary.requestAuthorization { status in
        if status == .authorized {
          performSave()
        } else {
          DispatchQueue.main.async {
            result(
              FlutterError(
                code: "PERMISSION_DENIED",
                message: "يرجى السماح بالوصول إلى الصور لحفظ قائمة الأسعار",
                details: nil
              )
            )
          }
        }
      }
    }
  }
}
