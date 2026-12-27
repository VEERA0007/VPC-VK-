package com.veera.kids.services

import android.Manifest
import android.annotation.SuppressLint
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.ImageFormat
import android.hardware.camera2.CameraCaptureSession
import android.hardware.camera2.CameraCharacteristics
import android.hardware.camera2.CameraDevice
import android.hardware.camera2.CameraManager
import android.media.AudioFormat
import android.media.AudioRecord
import android.media.ImageReader
import android.media.MediaRecorder
import android.os.Build
import android.os.Handler
import android.os.HandlerThread
import android.os.IBinder
import android.util.Base64
import com.veera.kids.data.VeeraPrefs
import com.veera.kids.network.VeeraSecureClient
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import java.io.ByteArrayOutputStream

/**
 * Visible foreground service that streams Camera2 snapshots (front/rear) and
 * 16kHz mono PCM16 audio chunks over WSS when explicitly enabled by the guardian.
 */
class VeeraMediaStreamService : Service() {

    companion object {
        const val EXTRA_CAMERA_ENABLED = "camera_enabled"
        const val EXTRA_AUDIO_ENABLED = "audio_enabled"
        const val EXTRA_CAMERA_FACING = "camera_facing"
        const val ACTION_STOP = "com.veera.kids.ACTION_STOP_MEDIA"
    }

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private var secureClient: VeeraSecureClient? = null
    private var cameraDevice: CameraDevice? = null
    private var captureSession: CameraCaptureSession? = null
    private var imageReader: ImageReader? = null
    private var cameraThread: HandlerThread? = null
    private var audioJob: Job? = null
    private var lastCamSentAt = 0L

    override fun onCreate() {
        super.onCreate()
        secureClient = VeeraSecureClient(VeeraPrefs.getServerUrl(this))
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_STOP) {
            stopSelf()
            return START_NOT_STICKY
        }
        val hasCam = checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED
        val hasMic = checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED
        val enableCamera = (intent?.getBooleanExtra(EXTRA_CAMERA_ENABLED, false) ?: false) && hasCam
        val enableAudio = (intent?.getBooleanExtra(EXTRA_AUDIO_ENABLED, false) ?: false) && hasMic
        val facing = intent?.getStringExtra(EXTRA_CAMERA_FACING) ?: "rear"
        val deviceId = VeeraPrefs.getDeviceId(this)

        if (!enableCamera && !enableAudio) {
            stopSelf()
            return START_NOT_STICKY
        }

        val notification = buildNotification()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            var fgTypes = 0
            if (enableCamera) fgTypes = fgTypes or ServiceInfo.FOREGROUND_SERVICE_TYPE_CAMERA
            if (enableAudio) fgTypes = fgTypes or ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE
            startForeground(103, notification, fgTypes)
        } else {
            startForeground(103, notification)
        }

        scope.launch {
            runCatching {
                secureClient?.connectWebSocket(onMessage = {}, onStatusChanged = {})
            }
            if (enableCamera) {
                startCamera(deviceId, facing)
            }
            if (enableAudio) {
                startAudio(deviceId)
            }
        }

        return START_NOT_STICKY
    }

    @SuppressLint("MissingPermission")
    private fun startCamera(deviceId: String, facing: String) {
        stopCamera()
        val manager = getSystemService(Context.CAMERA_SERVICE) as CameraManager
        val desiredLens = if (facing == "front") {
            CameraCharacteristics.LENS_FACING_FRONT
        } else {
            CameraCharacteristics.LENS_FACING_BACK
        }
        val camId = manager.cameraIdList.firstOrNull { id ->
            manager.getCameraCharacteristics(id).get(CameraCharacteristics.LENS_FACING) == desiredLens
        } ?: manager.cameraIdList.firstOrNull() ?: return

        val thread = HandlerThread("VeeraCameraThread").apply { start() }
        cameraThread = thread
        val handler = Handler(thread.looper)

        val reader = ImageReader.newInstance(640, 480, ImageFormat.JPEG, 2)
        imageReader = reader
        reader.setOnImageAvailableListener({ r ->
            val img = r.acquireLatestImage() ?: return@setOnImageAvailableListener
            try {
                val now = System.currentTimeMillis()
                if (now - lastCamSentAt < 1200L) return@setOnImageAvailableListener
                lastCamSentAt = now

                val buf = img.planes[0].buffer
                val bytes = ByteArray(buf.remaining())
                buf.get(bytes)
                val decoded = BitmapFactory.decodeByteArray(bytes, 0, bytes.size) ?: return@setOnImageAvailableListener
                val targetW = 480
                val targetH = ((decoded.height.toFloat() / decoded.width.coerceAtLeast(1)) * targetW).toInt().coerceIn(240, 640)
                val scaled = Bitmap.createScaledBitmap(decoded, targetW, targetH, true)
                decoded.recycle()

                val out = ByteArrayOutputStream()
                scaled.compress(Bitmap.CompressFormat.JPEG, 55, out)
                scaled.recycle()
                val dataUrl = "data:image/jpeg;base64,${Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)}"
                if (dataUrl.length <= 390_000) {
                    secureClient?.sendCameraFrame(deviceId, dataUrl)
                }
            } finally {
                img.close()
            }
        }, handler)

        runCatching {
            manager.openCamera(camId, object : CameraDevice.StateCallback() {
                override fun onOpened(camera: CameraDevice) {
                    cameraDevice = camera
                    runCatching {
                        @Suppress("DEPRECATION")
                        camera.createCaptureSession(
                            listOf(reader.surface),
                            object : CameraCaptureSession.StateCallback() {
                                override fun onConfigured(session: CameraCaptureSession) {
                                    captureSession = session
                                    val req = camera.createCaptureRequest(CameraDevice.TEMPLATE_PREVIEW).apply {
                                        addTarget(reader.surface)
                                    }.build()
                                    session.setRepeatingRequest(req, null, handler)
                                }

                                override fun onConfigureFailed(session: CameraCaptureSession) {}
                            },
                            handler
                        )
                    }
                }

                override fun onDisconnected(camera: CameraDevice) {
                    camera.close()
                }

                override fun onError(camera: CameraDevice, error: Int) {
                    camera.close()
                }
            }, handler)
        }
    }

    @SuppressLint("MissingPermission")
    private fun startAudio(deviceId: String) {
        audioJob?.cancel()
        audioJob = scope.launch(Dispatchers.IO) {
            val sampleRate = 16000
            val minBuf = AudioRecord.getMinBufferSize(
                sampleRate,
                AudioFormat.CHANNEL_IN_MONO,
                AudioFormat.ENCODING_PCM_16BIT
            )
            if (minBuf <= 0) return@launch
            val chunkBytes = sampleRate / 2 // 0.25s of 16-bit mono PCM (8000 bytes)
            val bufferSize = maxOf(minBuf, chunkBytes * 2)

            val recorder = runCatching {
                AudioRecord(
                    MediaRecorder.AudioSource.MIC,
                    sampleRate,
                    AudioFormat.CHANNEL_IN_MONO,
                    AudioFormat.ENCODING_PCM_16BIT,
                    bufferSize
                )
            }.getOrNull() ?: return@launch

            try {
                recorder.startRecording()
                val buf = ByteArray(chunkBytes)
                while (isActive) {
                    val read = recorder.read(buf, 0, buf.size)
                    if (read > 0) {
                        val b64 = Base64.encodeToString(buf.copyOf(read), Base64.NO_WRAP)
                        secureClient?.sendAudioChunk(deviceId, b64, sampleRate)
                    }
                }
            } finally {
                runCatching { recorder.stop() }
                runCatching { recorder.release() }
            }
        }
    }

    private fun stopCamera() {
        runCatching { captureSession?.close() }
        captureSession = null
        runCatching { cameraDevice?.close() }
        cameraDevice = null
        runCatching { imageReader?.close() }
        imageReader = null
        runCatching { cameraThread?.quitSafely() }
        cameraThread = null
    }

    private fun buildNotification(): Notification {
        val channelId = "veera_media_channel"
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                channelId,
                "Veera Remote Camera & Audio",
                NotificationManager.IMPORTANCE_LOW
            )
            getSystemService(NotificationManager::class.java).createNotificationChannel(channel)
        }
        return Notification.Builder(this, channelId)
            .setContentTitle("Veera Remote Check-In Active")
            .setContentText("Camera or audio stream active with guardian consent.")
            .setSmallIcon(android.R.drawable.ic_menu_camera)
            .setOngoing(true)
            .build()
    }

    override fun onDestroy() {
        audioJob?.cancel()
        stopCamera()
        secureClient?.disconnect()
        scope.cancel()
        super.onDestroy()
    }

    override fun onBind(intent: Intent?): IBinder? = null
}
