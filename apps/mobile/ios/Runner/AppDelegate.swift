import AVFoundation
import Flutter
import UIKit

@main
@objc class AppDelegate: FlutterAppDelegate, FlutterImplicitEngineDelegate {
  private var music: AVAudioPlayer?

  override func application(
    _ application: UIApplication,
    didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?
  ) -> Bool {
    return super.application(application, didFinishLaunchingWithOptions: launchOptions)
  }

  func didInitializeImplicitFlutterEngine(_ engineBridge: FlutterImplicitEngineBridge) {
    GeneratedPluginRegistrant.register(with: engineBridge.pluginRegistry)
    let channel = FlutterMethodChannel(
      name: "pundora/music", binaryMessenger: engineBridge.applicationRegistrar.messenger())
    channel.setMethodCallHandler { [weak self] call, result in
      guard let self else {
        result(nil)
        return
      }
      switch call.method {
      case "enabled":
        if call.arguments as? Bool == true {
          do {
            if self.music == nil {
              let key = FlutterDartProject.lookupKey(forAsset: "assets/audio/wrapsody-jingle.mp3")
              let url = Bundle.main.bundleURL.appendingPathComponent(key)
              try AVAudioSession.sharedInstance().setCategory(.ambient)
              let player = try AVAudioPlayer(contentsOf: url)
              player.numberOfLoops = -1
              player.volume = 0.35
              self.music = player
            }
            guard self.music?.play() == true else {
              result(FlutterError(code: "music_unavailable", message: "Could not play the Wrapsody jingle.", details: nil))
              return
            }
            result(nil)
          } catch {
            self.music = nil
            result(FlutterError(code: "music_unavailable", message: "Could not load the Wrapsody jingle.", details: nil))
          }
        } else {
          self.music?.pause()
          result(nil)
        }
      case "stop":
        self.music?.stop()
        self.music = nil
        result(nil)
      default:
        result(FlutterMethodNotImplemented)
      }
    }
  }
}
