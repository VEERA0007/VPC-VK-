package com.veera.parental

import android.annotation.SuppressLint
import android.net.Uri
import android.os.Bundle
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.OnBackPressedCallback
import androidx.appcompat.app.AppCompatActivity

/**
 * Veera Parental Control for Android.
 * Displays the exact same email/password login and parental control view as Windows.
 * Restricts WebView navigation strictly to HTTPS on the configured Veera origin.
 */
class MainActivity : AppCompatActivity() {

    private lateinit var webView: WebView

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        val targetUri = Uri.parse(BuildConfig.VEERA_PARENT_URL)
        val allowedHost = targetUri.host.orEmpty()

        webView = WebView(this).apply {
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = false
            settings.allowFileAccess = false
            settings.allowContentAccess = false
            webViewClient = object : WebViewClient() {
                override fun shouldOverrideUrlLoading(
                    view: WebView?,
                    request: WebResourceRequest?
                ): Boolean {
                    val uri = request?.url ?: return true
                    val isHttps = uri.scheme.equals("https", ignoreCase = true)
                    val isSameHost = uri.host.equals(allowedHost, ignoreCase = true)
                    return !(isHttps && isSameHost)
                }
            }
            loadUrl(BuildConfig.VEERA_PARENT_URL)
        }

        setContentView(webView)

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (webView.canGoBack()) webView.goBack() else finish()
            }
        })
    }

    override fun onDestroy() {
        webView.destroy()
        super.onDestroy()
    }
}
