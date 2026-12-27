import { useState } from 'react';
import {
  Camera,
  CameraOff,
  Download,
  Lock,
  Mic,
  MicOff,
  Monitor,
  MonitorOff,
  RefreshCw,
  ShieldAlert,
  Smartphone,
} from 'lucide-react';
import { evaluateAppBlockReason, formatBlockReasonLabel, formatRelativeTime } from '../../utils/rules';
import type { ChildDevice } from '../../types/veera';
import type { LiveFrameMap } from '../../hooks/useVeeraSync';

interface ParentMonitorViewProps {
  device: ChildDevice;
  screenFrames: LiveFrameMap;
  cameraFrames: LiveFrameMap;
  audioLevels?: Record<string, { level: number; timestamp: string }>;
  onAction: (action: Record<string, unknown>) => Promise<unknown>;
}

export function ParentMonitorView({
  device,
  screenFrames,
  cameraFrames,
  audioLevels,
  onAction,
}: ParentMonitorViewProps) {
  const [snapshotMessage, setSnapshotMessage] = useState<string | null>(null);
  const liveScreenFrame = screenFrames[device.id];
  const liveCameraFrame = cameraFrames[device.id];
  const liveAudio = audioLevels?.[device.id];
  const liveAudioFresh = Boolean(
    liveAudio && Date.now() - Date.parse(liveAudio.timestamp) < 5000
  );
  const activeApp = device.monitoring.activeAppId
    ? device.apps.find((a) => a.id === device.monitoring.activeAppId) || null
    : null;
  const activeAppBlock = activeApp ? evaluateAppBlockReason(device, activeApp) : { type: 'none' as const };

  const captureSnapshot = async () => {
    const kind = device.monitoring.cameraActive ? 'camera' : 'screen';
    const dataUrl = kind === 'camera'
      ? liveCameraFrame?.dataUrl
      : liveScreenFrame?.dataUrl;

    await onAction({
      type: 'snapshot:add',
      deviceId: device.id,
      kind,
      caption: `Live ${kind} snapshot from ${device.name}`,
      dataUrl: dataUrl || undefined,
    });

    if (dataUrl) {
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `veera-${device.childName.toLowerCase()}-${Date.now()}.jpg`;
      a.click();
      setSnapshotMessage('Snapshot saved to gallery and downloads.');
    } else {
      setSnapshotMessage('Live state snapshot saved to gallery at ' + new Date().toLocaleTimeString());
    }
    setTimeout(() => setSnapshotMessage(null), 2600);
  };

  return (
    <div className="space-y-5">
      {/* Control Toolbar */}
      <section className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-base font-bold text-slate-900">
            Real-Time Monitoring — {device.name}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
            Last sync: {device.monitoring.lastFrameAt ? formatRelativeTime(device.monitoring.lastFrameAt) : 'Waiting for stream'}
            {' · '}
            {device.monitoring.screenMirrorActive ? 'Screen Mirror Active' : 'Mirror Paused'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              onAction({
                type: 'monitor:set',
                deviceId: device.id,
                screenMirrorActive: !device.monitoring.screenMirrorActive,
              })
            }
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
              device.monitoring.screenMirrorActive
                ? 'bg-[#1E7CF2] text-white hover:bg-[#1562C9]'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            {device.monitoring.screenMirrorActive ? (
              <Monitor className="w-3.5 h-3.5" />
            ) : (
              <MonitorOff className="w-3.5 h-3.5" />
            )}
            {device.monitoring.screenMirrorActive ? 'Stop Mirror' : 'Start Mirror'}
          </button>

          <button
            type="button"
            onClick={() =>
              onAction({
                type: 'monitor:set',
                deviceId: device.id,
                cameraActive: !device.monitoring.cameraActive,
              })
            }
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
              device.monitoring.cameraActive
                ? 'bg-[#0D9488] border-[#0D9488] text-white'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            {device.monitoring.cameraActive ? (
              <Camera className="w-3.5 h-3.5" />
            ) : (
              <CameraOff className="w-3.5 h-3.5" />
            )}
            {device.monitoring.cameraActive ? 'Close Camera' : 'Remote Camera'}
          </button>

          <button
            type="button"
            onClick={() =>
              onAction({
                type: 'monitor:set',
                deviceId: device.id,
                audioActive: !device.monitoring.audioActive,
              })
            }
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
              device.monitoring.audioActive
                ? 'bg-[#4F46E5] border-[#4F46E5] text-white'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            {device.monitoring.audioActive ? (
              <Mic className="w-3.5 h-3.5" />
            ) : (
              <MicOff className="w-3.5 h-3.5" />
            )}
            {device.monitoring.audioActive ? 'Mute Audio' : 'One-Way Audio'}
          </button>

          <button
            type="button"
            onClick={captureSnapshot}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Snapshot
          </button>
        </div>
      </section>

      {snapshotMessage && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs px-4 py-2.5 rounded-xl">
          {snapshotMessage}
        </div>
      )}

      {/* Stacked Feed Layout (fits cleanly inside mobile/phone frame without clipping) */}
      <div className="flex flex-col gap-4">
        {/* Live Screen Mirror Stage */}
        <section className="bg-[#0F172A] rounded-2xl p-5 flex flex-col items-center justify-center min-h-[420px]">
          {!device.monitoring.screenMirrorActive ? (
            <div className="text-center max-w-xs">
              <MonitorOff className="w-10 h-10 text-slate-500 mx-auto" />
              <p className="mt-3 text-sm font-semibold text-white">
                Screen Mirroring Paused
              </p>
              <p className="mt-1 text-xs text-slate-400">
                Start Screen Mirror to view {device.childName}&apos;s live screen activity over WebSocket.
              </p>
              <button
                type="button"
                onClick={() =>
                  onAction({
                    type: 'monitor:set',
                    deviceId: device.id,
                    screenMirrorActive: true,
                  })
                }
                className="mt-4 px-4 py-2 text-xs font-medium bg-[#1E7CF2] text-white rounded-lg hover:bg-[#1562C9] cursor-pointer"
              >
                Start Mirroring
              </button>
            </div>
          ) : liveScreenFrame?.dataUrl ? (
            <div className="w-full flex flex-col items-center">
              <div className="relative rounded-2xl overflow-hidden border border-slate-700 bg-black max-h-[420px] w-full flex items-center justify-center">
                <img
                  src={liveScreenFrame.dataUrl}
                  alt={`Live shared screen from ${device.name}`}
                  className="max-h-[420px] w-auto object-contain"
                />
              </div>
              <p className="mt-3 text-[11px] text-slate-400 tabular-nums">
                Streaming live display frames · Updated {formatRelativeTime(liveScreenFrame.timestamp)}
              </p>
            </div>
          ) : (
            /* Live Synchronized Device Mirror (reflects Veera Kids state in real time!) */
            <div className="flex flex-col items-center">
              <div
                data-testid="parent-live-mirror"
                className="w-[248px] h-[440px] rounded-[28px] border-[6px] border-slate-700 bg-slate-900 shadow-2xl overflow-hidden flex flex-col"
              >
                {/* Mirrored Status Bar */}
                <div className="px-4 py-2 bg-slate-950/90 text-[10px] text-slate-200 flex items-center justify-between font-mono tabular-nums">
                  <span>{device.network}</span>
                  <span>{device.battery}%</span>
                </div>

                {/* Mirrored Screen Body */}
                <div className="flex-1 bg-gradient-to-b from-sky-100 to-slate-100 relative p-3.5 flex flex-col">
                  {device.isLocked ? (
                    <div className="flex-1 flex flex-col items-center justify-center text-center px-3 bg-slate-900/92 text-white rounded-2xl">
                      <Lock className="w-9 h-9 text-[#DC2626]" />
                      <p className="mt-3 font-display text-sm font-bold">Device Locked</p>
                      <p className="mt-1 text-[11px] text-slate-300">
                        Paused by Veera Parental Control
                      </p>
                    </div>
                  ) : activeApp ? (
                    activeAppBlock.type !== 'none' ? (
                      <div className="flex-1 flex flex-col items-center justify-center text-center px-3 bg-white rounded-2xl border border-red-100">
                        <ShieldAlert className="w-9 h-9 text-[#DC2626]" />
                        <p className="mt-2 font-display text-sm font-bold text-slate-900">
                          {activeApp.name} Blocked
                        </p>
                        <p className="mt-1 text-[11px] text-slate-500">
                          {formatBlockReasonLabel(activeAppBlock)}
                        </p>
                      </div>
                    ) : (
                      <div className="flex-1 flex flex-col bg-white rounded-2xl border border-slate-200 overflow-hidden">
                        <div
                          className="px-3 py-2.5 text-white text-xs font-semibold flex items-center justify-between"
                          style={{ backgroundColor: activeApp.color }}
                        >
                          <span>{activeApp.name}</span>
                          <span className="text-[10px] opacity-85">Active</span>
                        </div>
                        <div className="flex-1 p-3 flex flex-col justify-between">
                          <div className="space-y-2">
                            <div className="h-24 rounded-xl bg-slate-100 flex items-center justify-center text-xs font-medium text-slate-500">
                              Live {activeApp.category} Window
                            </div>
                            <div className="h-3 w-3/4 rounded bg-slate-200" />
                            <div className="h-3 w-1/2 rounded bg-slate-100" />
                          </div>
                          <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                            <span>Open on phone</span>
                            <button
                              type="button"
                              onClick={() =>
                                onAction({
                                  type: 'app:update_policy',
                                  deviceId: device.id,
                                  appId: activeApp.id,
                                  blocked: true,
                                })
                              }
                              className="text-[#DC2626] font-semibold hover:underline cursor-pointer"
                            >
                              Block Now
                            </button>
                          </div>
                        </div>
                      </div>
                    )
                  ) : (
                    <>
                      <div className="text-[11px] font-semibold text-slate-700 mb-2.5 flex items-center justify-between">
                        <span>Home Screen</span>
                        <span className="font-mono text-[10px] text-slate-500">
                          {device.apps.filter((a) => a.blocked).length} blocked
                        </span>
                      </div>
                      <div className="grid grid-cols-3 gap-2.5">
                        {device.apps.slice(0, 9).map((app) => (
                          <div
                            key={app.id}
                            className={`flex flex-col items-center gap-1 ${
                              app.blocked ? 'opacity-45' : ''
                            }`}
                          >
                            <span
                              className="w-11 h-11 rounded-xl flex items-center justify-center text-xs font-bold shadow-sm relative"
                              style={{ backgroundColor: app.bgTint, color: app.color }}
                            >
                              {app.initials}
                              {app.blocked && (
                                <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#DC2626] text-white flex items-center justify-center">
                                  <Lock className="w-2.5 h-2.5" />
                                </span>
                              )}
                            </span>
                            <span className="text-[9px] text-slate-700 font-medium truncate w-full text-center">
                              {app.name}
                            </span>
                          </div>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              </div>
              <p className="mt-3 text-[11px] text-slate-400">
                Mirrors Veera Kids actions instantly · Share real screen inside Veera Kids to stream display video
              </p>
            </div>
          )}
        </section>

        {/* Secondary Controls: Remote Camera + One-Way Audio + Session Controls */}
        <section className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-2xl p-5">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-bold text-slate-900">Remote Camera</h3>
              <button
                type="button"
                onClick={() =>
                  onAction({
                    type: 'monitor:set',
                    deviceId: device.id,
                    cameraFacing: device.monitoring.cameraFacing === 'rear' ? 'front' : 'rear',
                  })
                }
                className="inline-flex items-center gap-1 text-xs font-medium text-[#1E7CF2] hover:underline cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" />
                {device.monitoring.cameraFacing === 'rear' ? 'Rear Lens' : 'Front Lens'}
              </button>
            </div>

            <div className="mt-3 h-48 rounded-xl bg-slate-900 overflow-hidden flex items-center justify-center border border-slate-200">
              {!device.monitoring.cameraActive ? (
                <div className="text-center px-4">
                  <CameraOff className="w-7 h-7 text-slate-500 mx-auto" />
                  <p className="mt-2 text-xs text-slate-300">Camera feed is turned off</p>
                </div>
              ) : liveCameraFrame?.dataUrl ? (
                <img
                  src={liveCameraFrame.dataUrl}
                  alt={`Remote camera stream from ${device.name}`}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="text-center px-5">
                  <Camera className="w-7 h-7 text-[#0D9488] mx-auto" />
                  <p className="mt-2 text-xs font-medium text-white">
                    Waiting for camera permission on {device.childName}&apos;s device
                  </p>
                  <p className="mt-1 text-[11px] text-slate-400">
                    Open Veera Kids &rarr; Permissions &rarr; Share Camera
                  </p>
                </div>
              )}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-5">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-bold text-slate-900">One-Way Audio</h3>
              <span className="text-xs font-medium text-slate-500">
                {!device.monitoring.audioActive
                  ? 'Muted'
                  : liveAudioFresh
                  ? 'Live stream'
                  : 'Waiting for mic'}
              </span>
            </div>

            <div className="mt-3.5 h-16 rounded-xl bg-slate-50 border border-slate-100 px-4 flex items-center justify-center gap-1.5">
              {[0.42, 0.72, 0.35, 0.94, 0.56, 0.84, 0.45, 1, 0.65, 0.88, 0.38, 0.76, 0.5, 0.68, 0.36].map((factor, i) => {
                const pct = device.monitoring.audioActive
                  ? liveAudioFresh
                    ? Math.max(14, Math.round(factor * (liveAudio?.level ?? 0.3) * 100))
                    : Math.round(18 + factor * 14)
                  : 18;
                return (
                  <span
                    key={i}
                    className={`w-1.5 rounded-full transition-all duration-150 ${
                      device.monitoring.audioActive
                        ? liveAudioFresh
                          ? 'bg-[#4F46E5]'
                          : 'bg-[#818CF8]'
                        : 'bg-slate-200'
                    }`}
                    style={{ height: `${pct}%` }}
                  />
                );
              })}
            </div>
            <p className="mt-2.5 text-xs text-slate-500">
              Streams live 16kHz audio over encrypted WebSocket when microphone permission is granted on Veera Kids (with active Android notification).
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-5">
            <div className="flex items-center gap-2 text-sm font-bold font-display text-slate-900">
              <Smartphone className="w-4 h-4 text-[#1E7CF2]" />
              Quick Enforcement
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() =>
                  onAction({
                    type: 'device:toggle_lock',
                    deviceId: device.id,
                    locked: !device.isLocked,
                  })
                }
                className="px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 text-slate-800 hover:bg-slate-50 cursor-pointer"
              >
                {device.isLocked ? 'Unlock Screen' : 'Lock Screen'}
              </button>
              <button
                type="button"
                onClick={() =>
                  onAction({
                    type: 'device:pause',
                    deviceId: device.id,
                    minutes: 15,
                  })
                }
                className="px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 text-slate-800 hover:bg-slate-50 cursor-pointer"
              >
                Pause 15 min
              </button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
