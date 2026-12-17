package com.build40for40.pundora

import android.content.Intent
import android.media.AudioAttributes
import android.media.MediaPlayer
import io.flutter.FlutterInjector
import android.net.Uri
import android.provider.OpenableColumns
import io.flutter.embedding.android.FlutterActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodChannel

/** Takes a chat shared in from WhatsApp's Export chat and hands it to Dart. */
class MainActivity : FlutterActivity() {
    private var channel: MethodChannel? = null
    private var pending: Map<String, Any?>? = null
    private var music: MediaPlayer? = null

    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)
        channel = MethodChannel(flutterEngine.dartExecutor.binaryMessenger, "pundora/intake")
        channel!!.setMethodCallHandler { call, result ->
            if (call.method == "initial") {
                result.success(pending)
                pending = null
            } else {
                result.notImplemented()
            }
        }
        val musicChannel = MethodChannel(flutterEngine.dartExecutor.binaryMessenger, "pundora/music")
        musicChannel.setMethodCallHandler { call, result ->
            when (call.method) {
                "enabled" -> try {
                    if (call.arguments == true) {
                        val player = music ?: openMusic()
                        player.start()
                    } else {
                        music?.pause()
                    }
                    result.success(null)
                } catch (error: Exception) {
                    releaseMusic()
                    result.error("music_unavailable", "Could not play the Wrapsody jingle.", null)
                }
                "stop" -> {
                    releaseMusic()
                    result.success(null)
                }
                else -> result.notImplemented()
            }
        }
        pending = read(intent)
    }

    private fun openMusic(): MediaPlayer {
        val loader = FlutterInjector.instance().flutterLoader()
        val key = loader.getLookupKeyForAsset("assets/audio/wrapsody-jingle.mp3")
        val player = MediaPlayer()
        music = player
        assets.openFd(key).use { asset ->
            player.setDataSource(asset.fileDescriptor, asset.startOffset, asset.length)
        }
        player.setAudioAttributes(
            AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA)
                .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build()
        )
        player.isLooping = true
        player.setVolume(0.35f, 0.35f)
        player.prepare()
        return player
    }

    private fun releaseMusic() {
        music?.release()
        music = null
    }

    override fun onPause() {
        music?.pause()
        super.onPause()
    }

    override fun onDestroy() {
        releaseMusic()
        super.onDestroy()
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        val shared = read(intent) ?: return
        channel?.invokeMethod("share", shared)
    }

    private fun read(intent: Intent?): Map<String, Any?>? {
        if (intent == null || intent.action != Intent.ACTION_SEND) return null
        @Suppress("DEPRECATION")
        val uri = intent.getParcelableExtra<Uri>(Intent.EXTRA_STREAM)
        if (uri != null) {
            val name = displayName(uri) ?: "Your chat"
            val bytes = contentResolver.openInputStream(uri)?.use { it.readBytes() } ?: return null
            return mapOf("name" to name, "bytes" to bytes)
        }
        val text = intent.getStringExtra(Intent.EXTRA_TEXT) ?: return null
        return mapOf("name" to (intent.getStringExtra(Intent.EXTRA_SUBJECT) ?: "Your chat"), "text" to text)
    }

    private fun displayName(uri: Uri): String? =
        contentResolver.query(uri, null, null, null, null)?.use { c ->
            val i = c.getColumnIndex(OpenableColumns.DISPLAY_NAME)
            if (i >= 0 && c.moveToFirst()) c.getString(i) else null
        }
}
