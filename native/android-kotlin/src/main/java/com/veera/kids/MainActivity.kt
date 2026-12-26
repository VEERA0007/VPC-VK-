package com.veera.kids

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.runtime.*
import androidx.lifecycle.lifecycleScope
import com.veera.kids.network.VeeraSecureClient
import com.veera.kids.ui.VeeraKidsScreen
import kotlinx.coroutines.launch

class MainActivity : ComponentActivity() {
    private val secureClient = VeeraSecureClient(BuildConfig.VEERA_SERVER_URL)

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        setContent {
            var isConnected by remember { mutableStateOf(false) }
            var statusMessage by remember { mutableStateOf<String?>(null) }

            LaunchedEffect(Unit) {
                runCatching {
                    secureClient.connectWebSocket(
                        onStateJson = { /* Parse state sync & update VeeraAppBlockerService */ },
                        onStatusChanged = { connected -> isConnected = connected }
                    )
                }.onFailure { err ->
                    statusMessage = "Connection error: ${err.message}"
                }
            }

            VeeraKidsScreen(
                childName = "Arav",
                isConnected = isConnected,
                statusMessage = statusMessage,
                onPairDevice = { code, name, consent ->
                    lifecycleScope.launch {
                        secureClient.bindDevice(code, name, android.os.Build.MODEL, consent)
                            .onSuccess { statusMessage = "Paired $name securely with Veera Parental Control." }
                            .onFailure { statusMessage = it.message ?: "Pairing failed." }
                    }
                },
                onTriggerSos = {
                    lifecycleScope.launch {
                        secureClient.triggerSos("kid-arav")
                            .onSuccess { statusMessage = "SOS sent to your guardian." }
                            .onFailure { statusMessage = it.message ?: "SOS could not be sent." }
                    }
                },
                onRequestAiCheck = {
                    lifecycleScope.launch {
                        secureClient.requestAiSafetyBriefing("kid-arav")
                            .onSuccess { statusMessage = "AI safety check-in sent to parent dashboard." }
                            .onFailure { statusMessage = it.message ?: "AI check-in unavailable." }
                    }
                }
            )
        }
    }

    override fun onDestroy() {
        secureClient.disconnect()
        super.onDestroy()
    }
}
