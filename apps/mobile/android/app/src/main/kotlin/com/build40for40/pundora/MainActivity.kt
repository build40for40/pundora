package com.build40for40.pundora

import android.content.Intent
import android.media.AudioAttributes
import android.media.MediaPlayer
import io.flutter.FlutterInjector
import android.net.Uri
import android.os.Build
import android.provider.OpenableColumns
import io.flutter.embedding.android.FlutterActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodChannel
import java.io.BufferedInputStream
import java.io.ByteArrayOutputStream
import java.io.IOException
import java.io.InputStream
import java.util.concurrent.Executors
import java.util.zip.ZipInputStream

/** Takes a chat shared in from WhatsApp's Export chat and hands it to Dart. */
class MainActivity : FlutterActivity() {
    private val executor = Executors.newSingleThreadExecutor()
    private var channel: MethodChannel? = null
    private var pending: Map<String, Any?>? = null
    private var initialReading = false
    private var initialResult: MethodChannel.Result? = null
    private var music: MediaPlayer? = null

    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)
        channel = MethodChannel(flutterEngine.dartExecutor.binaryMessenger, "pundora/intake")
        channel!!.setMethodCallHandler { call, result ->
            if (call.method == "initial") {
                if (initialReading) {
                    initialResult = result
                } else {
                    result.success(pending)
                    pending = null
                }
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

        val launchIntent = intent
        if (launchIntent != null && launchIntent.action == Intent.ACTION_SEND) {
            initialReading = true
            executor.execute {
                val shared = read(launchIntent)
                runOnUiThread {
                    initialReading = false
                    val r = initialResult
                    initialResult = null
                    if (r != null) {
                        if (!isDestroyed) r.success(shared)
                    } else {
                        pending = shared
                    }
                }
            }
        }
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
        executor.shutdownNow()
        super.onDestroy()
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        if (intent.action != Intent.ACTION_SEND) return
        executor.execute {
            val shared = read(intent) ?: return@execute
            runOnUiThread {
                if (!isDestroyed) {
                    channel?.invokeMethod("share", shared)
                }
            }
        }
    }

    private fun read(intent: Intent?): Map<String, Any?>? {
        if (intent == null || intent.action != Intent.ACTION_SEND) return null
        val uri = extractStreamUri(intent)
        if (uri != null) {
            return readStream(uri, intent.type)
        }
        val text = intent.getStringExtra(Intent.EXTRA_TEXT) ?: return null
        if (isOwnWrapUrl(text)) return null
        return mapOf(
            "name" to (intent.getStringExtra(Intent.EXTRA_SUBJECT) ?: "Your chat"),
            "text" to text
        )
    }

    private fun extractStreamUri(intent: Intent): Uri? =
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            intent.getParcelableExtra(Intent.EXTRA_STREAM, Uri::class.java)
        } else {
            @Suppress("DEPRECATION")
            intent.getParcelableExtra(Intent.EXTRA_STREAM)
        }

    private fun readStream(uri: Uri, intentMimeType: String?): Map<String, Any?>? {
        val name = displayName(uri) ?: "Your chat"
        val mime = (intentMimeType ?: runCatching { contentResolver.getType(uri) }.getOrNull())?.lowercase()
        return try {
            contentResolver.openInputStream(uri)?.use { raw ->
                val buffered = BufferedInputStream(raw)
                buffered.mark(4)
                val header = ByteArray(4)
                val headerRead = buffered.read(header)
                buffered.reset()

                val isZip = name.lowercase().endsWith(".zip") ||
                    mime == "application/zip" ||
                    mime == "application/x-zip-compressed" ||
                    (headerRead >= 2 && header[0] == 0x50.toByte() && header[1] == 0x4B.toByte())

                if (isZip) {
                    extractFirstTxtFromZip(buffered, name)
                } else {
                    val bytes = readCapped(buffered, MAX_BYTES)
                    mapOf("name" to name, "text" to String(bytes, Charsets.UTF_8))
                }
            }
        } catch (_: SecurityException) {
            null
        } catch (_: IOException) {
            null
        } catch (_: IllegalArgumentException) {
            null
        }
    }

    private fun extractFirstTxtFromZip(input: InputStream, fallbackName: String): Map<String, Any?>? {
        ZipInputStream(input).use { zis ->
            var entry = zis.nextEntry
            while (entry != null) {
                val entryPath = entry.name
                val baseName = entryPath.substringAfterLast('/')
                if (!entry.isDirectory &&
                    baseName.lowercase().endsWith(".txt") &&
                    !entryPath.startsWith("__MACOSX/") &&
                    !baseName.startsWith("._")
                ) {
                    val bytes = readCapped(zis, MAX_BYTES)
                    val entryName = baseName.ifBlank { fallbackName }
                    return mapOf("name" to entryName, "text" to String(bytes, Charsets.UTF_8))
                }
                entry = zis.nextEntry
            }
        }
        return null
    }

    private fun readCapped(input: InputStream, maxBytes: Int): ByteArray {
        val out = ByteArrayOutputStream()
        val buf = ByteArray(8192)
        var remaining = maxBytes
        while (remaining > 0) {
            val n = input.read(buf, 0, minOf(buf.size, remaining))
            if (n <= 0) break
            out.write(buf, 0, n)
            remaining -= n
        }
        return out.toByteArray()
    }

    private fun isOwnWrapUrl(text: String): Boolean {
        val trimmed = text.trim()
        if (trimmed.isEmpty() || trimmed.any { it.isWhitespace() }) return false
        val uri = runCatching { Uri.parse(trimmed) }.getOrNull() ?: return false
        val scheme = uri.scheme?.lowercase()
        if (scheme != "http" && scheme != "https") return false
        val host = uri.host?.lowercase()?.removePrefix("www.") ?: return false
        val path = uri.path ?: return false
        return (host == "build40for40.com" && path.startsWith("/pundora/api/v1/r/")) ||
            (host == "wrapsody.lol" && path.startsWith("/r/"))
    }

    private fun displayName(uri: Uri): String? =
        try {
            contentResolver.query(uri, null, null, null, null)?.use { c ->
                val i = c.getColumnIndex(OpenableColumns.DISPLAY_NAME)
                if (i >= 0 && c.moveToFirst()) c.getString(i) else null
            }
        } catch (_: SecurityException) {
            null
        } catch (_: IllegalArgumentException) {
            null
        }

    companion object {
        private const val MAX_BYTES = 5 * 1024 * 1024
    }
}
