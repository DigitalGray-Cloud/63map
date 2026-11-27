package com.map63.app

import android.annotation.SuppressLint
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.webkit.JavascriptInterface
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.appcompat.app.AppCompatActivity

class MainActivity : AppCompatActivity() {
    private lateinit var webView: WebView

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        webView = WebView(this).apply {
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.loadWithOverviewMode = true
            settings.useWideViewPort = true
            settings.userAgentString = settings.userAgentString + " Map63App/${BuildConfig.VERSION_NAME}"
            addJavascriptInterface(AppBridge(), "Map63App")
            webViewClient = object : WebViewClient() {
                override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                    return openExternalIfNeeded(request.url)
                }

                @Deprecated("Deprecated in Java")
                override fun shouldOverrideUrlLoading(view: WebView, url: String): Boolean {
                    return openExternalIfNeeded(Uri.parse(url))
                }
            }
            loadUrl("https://63map.com/map/")
        }
        setContentView(webView)
    }

    inner class AppBridge {
        @JavascriptInterface
        fun openUpdate(url: String) {
            runOnUiThread { openExternalIfNeeded(Uri.parse(url)) }
        }

        @JavascriptInterface
        fun vibrate(pattern: String) {
            val timings = pattern
                .split(",")
                .mapNotNull { it.trim().toLongOrNull() }
                .filter { it >= 0L }
                .take(16)
                .toLongArray()
            if (timings.isEmpty()) return
            runOnUiThread { vibrateDevice(timings) }
        }
    }

    private fun vibrateDevice(pattern: LongArray) {
        try {
            val vibrator = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                val manager = getSystemService(VibratorManager::class.java)
                manager.defaultVibrator
            } else {
                @Suppress("DEPRECATION")
                getSystemService(Vibrator::class.java)
            }
            if (!vibrator.hasVibrator()) return
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                vibrator.vibrate(VibrationEffect.createWaveform(pattern, -1))
            } else {
                @Suppress("DEPRECATION")
                vibrator.vibrate(pattern, -1)
            }
        } catch (_: Exception) {
        }
    }

    private fun openExternalIfNeeded(uri: Uri): Boolean {
        val scheme = uri.scheme ?: return false
        val host = uri.host ?: ""
        val isInternalWebUrl = (scheme == "https" || scheme == "http") && host.endsWith("63map.com")

        if (isInternalWebUrl) return false

        val action = if (scheme == "tel") Intent.ACTION_DIAL else Intent.ACTION_VIEW
        val intent = Intent(action, uri).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        return try {
            startActivity(intent)
            true
        } catch (_: Exception) {
            false
        }
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        if (webView.canGoBack()) webView.goBack()
        else super.onBackPressed()
    }
}
