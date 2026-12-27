package com.veera.parental

import android.annotation.SuppressLint
import android.graphics.Color
import android.net.Uri
import android.os.Bundle
import android.view.Gravity
import android.view.View
import android.webkit.PermissionRequest
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import androidx.activity.OnBackPressedCallback
import androidx.appcompat.app.AppCompatActivity

/**
 * Veera Parental Control for Android.
 * Displays the exact same email/password login and parental control view as Windows.
 * Restricts WebView navigation and media playback permissions strictly to
 * HTTPS on the configured Veera origin, with a friendly offline retry screen.
 */
class MainActivity : AppCompatActivity() {

    private lateinit var webView: WebView
    private lateinit var errorOverlay: LinearLayout

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        val targetUri = Uri.parse(BuildConfig.VEERA_PARENT_URL)
        val allowedHost = targetUri.host.orEmpty()

        val root = FrameLayout(this)

        errorOverlay = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            setBackgroundColor(Color.parseColor("#F4F6FA"))
            setPadding(64, 64, 64, 64)
            visibility = View.GONE

            val title = TextView(this@MainActivity).apply {
                text = "Unable to connect to Veera"
                textSize = 20f
                setTextColor(Color.parseColor("#0F172A"))
                gravity = Gravity.CENTER
            }
            val body = TextView(this@MainActivity).apply {
                text = "Check your internet connection and verify the Veera server is running."
                textSize = 14f
                setTextColor(Color.parseColor("#64748B"))
                gravity = Gravity.CENTER
                setPadding(0, 16, 0, 32)
            }
            val retryBtn = Button(this@MainActivity).apply {
                text = "Retry Connection"
                setOnClickListener {
                    visibility = View.GONE
                    errorOverlay.visibility = View.GONE
                    webView.visibility = View.VISIBLE
                    webView.loadUrl(BuildConfig.VEERA_PARENT_URL)
                }
            }
            addView(title)
            addView(body)
            addView(retryBtn)
        }

        webView = WebView(this).apply {
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.allowFileAccess = false
            settings.allowContentAccess = false
            settings.mediaPlaybackRequiresUserGesture = false

            webChromeClient = object : WebChromeClient() {
                override fun onPermissionRequest(request: PermissionRequest?) {
                    val origin = request?.origin ?: return
                    val isHttps = origin.scheme.equals("https", ignoreCase = true)
                    val isSameHost = origin.host.equals(allowedHost, ignoreCase = true)
                    if (isHttps && isSameHost) {
                        request.grant(request.resources)
                    } else {
                        request.deny()
                    }
                }
            }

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

                override fun onPageFinished(view: WebView?, url: String?) {
                    super.onPageFinished(view, url)
                    if (errorOverlay.visibility != View.VISIBLE) {
                        webView.visibility = View.VISIBLE
                    }
                }

                override fun onReceivedError(
                    view: WebView?,
                    request: WebResourceRequest?,
                    error: WebResourceError?
                ) {
                    super.onReceivedError(view, request, error)
                    if (request?.isForMainFrame == true) {
                        webView.visibility = View.GONE
                        errorOverlay.visibility = View.VISIBLE
                    }
                }
            }
            loadUrl(BuildConfig.VEERA_PARENT_URL)
        }

        root.addView(webView, FrameLayout.LayoutParams(
            FrameLayout.LayoutParams.MATCH_PARENT,
            FrameLayout.LayoutParams.MATCH_PARENT
        ))
        root.addView(errorOverlay, FrameLayout.LayoutParams(
            FrameLayout.LayoutParams.MATCH_PARENT,
            FrameLayout.LayoutParams.MATCH_PARENT
        ))

        setContentView(root)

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
