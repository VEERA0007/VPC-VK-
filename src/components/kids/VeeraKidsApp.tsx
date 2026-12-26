import { useEffect, useRef, useState } from 'react';
import {
  Battery,
  BatteryCharging,
  BellRing,
  Camera,
  ChevronLeft,
  Home,
  Lock,
  MapPin,
  MessageSquare,
  MonitorUp,
  Send,
  ShieldAlert,
  ShieldCheck,
  Wifi,
} from 'lucide-react';
import { KIDS_WALLPAPER, LOCATION_PRESETS } from '../../data/seed';
import {
  evaluateAppBlockReason,
  formatBlockReasonLabel,
  formatMinutes,
  formatPairingCode,
  isValidPairingCode,
  normalizePairingCode,
} from '../../utils/rules';
import { Toggle } from '../shared/Toggle';
import type { ChildDevice, ChatMessage, InstalledApp } from '../../types/veera';

type KidsScreen = 'home' | 'chat' | 'permissions' | 'pair';

interface VeeraKidsAppProps {
  device: ChildDevice;
  pairingCode: string;
  messages: ChatMessage[];
  ringPulseAt: number;
  initialPairCode?: string;
  onAction: (action: Record<string, unknown>) => Promise<{ ok: boolean; error?: string }>;
  onSendScreenFrame: (deviceId: string, dataUrl: string) => void;
  onSendCameraFrame: (deviceId: string, dataUrl: string) => void;
}

const CHECKIN_PRESETS = [
  'I arrived safely!',
  'On my way home now.',
  'Can you pick me up?',
];

export function VeeraKidsApp({
  device,
  pairingCode,
  messages,
  ringPulseAt,
  initialPairCode,
  onAction,
  onSendScreenFrame,
  onSendCameraFrame,
}: VeeraKidsAppProps) {
  const [screen, setScreen] = useState<KidsScreen>(initialPairCode ? 'pair' : 'home');
  const [openAppId, setOpenAppId] = useState<string | null>(device.monitoring.activeAppId);
  const [requestSentFor, setRequestSentFor] = useState<string | null>(null);
  const [sosSent, setSosSent] = useState(false);
  const [chatText, setChatText] = useState('');
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [isSharingScreen, setIsSharingScreen] = useState(false);
  const [isSharingCam, setIsSharingCam] = useState(false);
  const [wallpaperFailed, setWallpaperFailed] = useState(false);
  const [clockText, setClockText] = useState(() =>
    new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  );

  // Pairing form state
  const [pairInput, setPairInput] = useState(initialPairCode || '');
  const [pairChildName, setPairChildName] = useState('');
  const [pairModel, setPairModel] = useState('Android Phone');
  const [pairConsent, setPairConsent] = useState(false);
  const [pairError, setPairError] = useState<string | null>(null);

  const screenStreamRef = useRef<MediaStream | null>(null);
  const camStreamRef = useRef<MediaStream | null>(null);
  const captureTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const camTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    const t = setInterval(() => {
      setClockText(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
    }, 30_000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    return () => {
      if (captureTimerRef.current) clearInterval(captureTimerRef.current);
      if (camTimerRef.current) clearInterval(camTimerRef.current);
      screenStreamRef.current?.getTracks().forEach((tr) => tr.stop());
      camStreamRef.current?.getTracks().forEach((tr) => tr.stop());
    };
  }, []);

  useEffect(() => {
    if (ringPulseAt > 0 && device.monitoring.ringing) {
      setStatusNotice('Parent is ringing this device!');
    }
  }, [ringPulseAt, device.monitoring.ringing]);

  const activeApp: InstalledApp | null = openAppId
    ? device.apps.find((a) => a.id === openAppId) || null
    : null;
  const activeBlockReason = activeApp ? evaluateAppBlockReason(device, activeApp) : { type: 'none' as const };
  const thread = messages.filter((m) => m.deviceId === device.id);

  const notify = (msg: string) => {
    setStatusNotice(msg);
    setTimeout(() => setStatusNotice(null), 2600);
  };

  const handleOpenApp = async (app: InstalledApp) => {
    setOpenAppId(app.id);
    setScreen('home');
    setRequestSentFor(null);
    await onAction({
      type: 'kids:set_screen',
      deviceId: device.id,
      activeRoute: 'app',
      activeAppId: app.id,
    });
  };

  const handleCloseApp = async () => {
    setOpenAppId(null);
    await onAction({
      type: 'kids:set_screen',
      deviceId: device.id,
      activeRoute: 'home',
      activeAppId: null,
    });
  };

  const handleRequestMoreTime = async (app: InstalledApp | null) => {
    const id = app ? app.id : 'device';
    await onAction({
      type: 'kids:request_more_time',
      deviceId: device.id,
      appId: id,
      minutes: 15,
    });
    setRequestSentFor(id);
    notify('Sent +15m request to parent.');
  };

  const handleSos = async () => {
    await onAction({ type: 'kids:sos', deviceId: device.id });
    setSosSent(true);
    notify('SOS emergency alert sent with GPS location.');
    setTimeout(() => setSosSent(false), 3500);
  };

  const handleRealGps = () => {
    if (!navigator.geolocation) {
      notify('Geolocation is unavailable in this browser.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        onAction({
          type: 'location:update',
          deviceId: device.id,
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          address: `Live GPS (${pos.coords.latitude.toFixed(4)}, ${pos.coords.longitude.toFixed(4)})`,
        });
        notify('Live browser GPS shared with parent.');
      },
      () => notify('Location permission denied. Use route presets below.')
    );
  };

  const toggleRealScreenShare = async () => {
    if (isSharingScreen) {
      if (captureTimerRef.current) clearInterval(captureTimerRef.current);
      screenStreamRef.current?.getTracks().forEach((tr) => tr.stop());
      screenStreamRef.current = null;
      setIsSharingScreen(false);
      notify('Stopped display screen sharing.');
      return;
    }

    if (!navigator.mediaDevices?.getDisplayMedia) {
      notify('Screen share API unavailable here; live mirror remains active.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
      screenStreamRef.current = stream;
      setIsSharingScreen(true);
      await onAction({
        type: 'monitor:set',
        deviceId: device.id,
        screenMirrorActive: true,
        screenMirrorMode: 'display',
      });

      const video = document.createElement('video');
      video.srcObject = stream;
      video.muted = true;
      await video.play();

      const canvas = document.createElement('canvas');
      canvas.width = 480;
      canvas.height = 270;
      const ctx = canvas.getContext('2d');

      captureTimerRef.current = setInterval(() => {
        if (!ctx || video.readyState < 2) return;
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.6);
        onSendScreenFrame(device.id, dataUrl);
      }, 900);

      stream.getVideoTracks()[0].onended = () => {
        if (captureTimerRef.current) clearInterval(captureTimerRef.current);
        setIsSharingScreen(false);
      };
      notify('Streaming live screen to Veera Parental Control.');
    } catch {
      notify('Screen sharing canceled.');
    }
  };

  const toggleRealCameraShare = async () => {
    if (isSharingCam) {
      if (camTimerRef.current) clearInterval(camTimerRef.current);
      camStreamRef.current?.getTracks().forEach((tr) => tr.stop());
      camStreamRef.current = null;
      setIsSharingCam(false);
      await onAction({ type: 'monitor:set', deviceId: device.id, cameraActive: false });
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      notify('Camera API unavailable here.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      camStreamRef.current = stream;
      setIsSharingCam(true);
      await onAction({ type: 'monitor:set', deviceId: device.id, cameraActive: true });

      const video = document.createElement('video');
      video.srcObject = stream;
      video.muted = true;
      await video.play();

      const canvas = document.createElement('canvas');
      canvas.width = 360;
      canvas.height = 270;
      const ctx = canvas.getContext('2d');

      camTimerRef.current = setInterval(() => {
        if (!ctx || video.readyState < 2) return;
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        onSendCameraFrame(device.id, canvas.toDataURL('image/jpeg', 0.6));
      }, 900);
      notify('Streaming live camera to parent.');
    } catch {
      notify('Camera permission denied.');
    }
  };

  const handleSendChat = async (text: string, preset = false) => {
    const clean = text.trim();
    if (!clean) return;
    await onAction({
      type: 'chat:send',
      deviceId: device.id,
      sender: 'kid',
      text: clean,
      preset,
    });
    if (!preset) setChatText('');
  };

  const handlePairSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = normalizePairingCode(pairInput);
    if (!isValidPairingCode(cleanCode)) {
      setPairError('Enter the full 9-digit pairing code.');
      return;
    }
    if (!pairChildName.trim()) {
      setPairError('Enter the child name.');
      return;
    }
    if (!pairConsent) {
      setPairError('Please confirm parent or guardian consent.');
      return;
    }
    const res = await onAction({
      type: 'pairing:bind',
      code: cleanCode,
      childName: pairChildName.trim(),
      deviceModel: pairModel.trim() || 'Android Phone',
      guardianConsent: pairConsent,
    });
    if (!res.ok) {
      setPairError(res.error || 'Pairing failed.');
      return;
    }
    setPairError(null);
    setPairInput('');
    setPairChildName('');
    setPairConsent(false);
    setScreen('home');
    notify('Device paired successfully!');
  };

  return (
    <div className="flex flex-col items-center">
      {/* Device Header Context */}
      <div className="mb-3 text-center">
        <p className="font-display text-sm font-bold text-slate-900">Veera Kids</p>
        <p className="text-[11px] text-slate-500">
          {device.name} · Paired companion app
        </p>
      </div>

      {/* Smartphone Hardware Frame */}
      <div
        data-testid="veera-kids-phone"
        className={`w-full max-w-[348px] h-[680px] rounded-[40px] border-[10px] border-slate-900 bg-slate-900 shadow-2xl overflow-hidden flex flex-col relative ${
          device.monitoring.ringing ? 'ring-4 ring-amber-400' : ''
        }`}
      >
        {/* Top Phone Status Bar */}
        <div className="px-5 pt-2.5 pb-2 bg-slate-950/90 text-white flex items-center justify-between text-[11px] font-mono tabular-nums shrink-0">
          <span>{clockText}</span>
          <span className="w-16 h-3.5 rounded-full bg-slate-800/90" aria-hidden="true" />
          <span className="inline-flex items-center gap-1.5">
            <Wifi className="w-3 h-3" />
            {device.charging ? (
              <BatteryCharging className="w-3.5 h-3.5 text-emerald-400" />
            ) : (
              <Battery className="w-3.5 h-3.5" />
            )}
            <span>{device.battery}%</span>
          </span>
        </div>

        {/* Ringing Alert Overlay */}
        {device.monitoring.ringing && (
          <div className="bg-[#D97706] text-white px-4 py-2 text-xs font-semibold flex items-center justify-between shrink-0">
            <span className="inline-flex items-center gap-1.5">
              <BellRing className="w-3.5 h-3.5" />
              Parent is ringing phone
            </span>
            <button
              type="button"
              onClick={() =>
                onAction({ type: 'monitor:set', deviceId: device.id, ringing: false })
              }
              className="underline cursor-pointer"
            >
              Stop
            </button>
          </div>
        )}

        {/* Toast feedback inside phone */}
        {statusNotice && !device.monitoring.ringing && (
          <div className="bg-slate-900 text-white px-3.5 py-2 text-[11px] text-center shrink-0">
            {statusNotice}
          </div>
        )}

        {/* Main Phone Viewport */}
        <div className="flex-1 relative overflow-hidden flex flex-col bg-gradient-to-b from-sky-100 via-sky-50 to-slate-100">
          {!wallpaperFailed && screen === 'home' && !activeApp && !device.isLocked && (
            <img
              src={KIDS_WALLPAPER}
              alt=""
              aria-hidden="true"
              referrerPolicy="no-referrer"
              onError={() => setWallpaperFailed(true)}
              className="absolute inset-0 w-full h-full object-cover opacity-85 pointer-events-none"
            />
          )}

          {/* Device Locked Shield */}
          {device.isLocked && screen === 'home' ? (
            <div className="relative z-10 flex-1 bg-slate-950/95 text-white p-6 flex flex-col items-center justify-center text-center">
              <div className="w-16 h-16 rounded-2xl bg-red-500/20 flex items-center justify-center">
                <Lock className="w-8 h-8 text-[#DC2626]" />
              </div>
              <h3 className="mt-4 font-display text-lg font-bold">
                Device Locked by Parent
              </h3>
              <p className="mt-1.5 text-xs text-slate-300 leading-relaxed">
                Your parent locked {device.name} using Veera Parental Control. You can still send an SOS or chat with your parent.
              </p>
              <button
                type="button"
                onClick={() => handleRequestMoreTime(null)}
                disabled={requestSentFor === 'device'}
                className="mt-5 px-4 py-2 text-xs font-medium rounded-xl bg-[#1E7CF2] text-white hover:bg-[#1562C9] cursor-pointer disabled:opacity-60"
              >
                {requestSentFor === 'device' ? 'Request Sent' : 'Request +15 min'}
              </button>
              <button
                type="button"
                onClick={handleSos}
                className="mt-3 px-4 py-2 text-xs font-semibold rounded-xl bg-[#DC2626] text-white hover:bg-red-700 cursor-pointer"
              >
                Emergency SOS
              </button>
            </div>
          ) : screen === 'home' && activeApp ? (
            /* Launched App OR Instant Block Shield */
            <div className="relative z-10 flex-1 flex flex-col bg-white">
              <div
                className="px-3.5 py-2.5 flex items-center justify-between text-white shrink-0"
                style={{ backgroundColor: activeBlockReason.type !== 'none' ? '#0F172A' : activeApp.color }}
              >
                <button
                  type="button"
                  onClick={handleCloseApp}
                  className="inline-flex items-center gap-1 text-xs font-medium cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                  Home
                </button>
                <span className="text-xs font-semibold">{activeApp.name}</span>
                <span className="text-[10px] opacity-80 font-mono tabular-nums">
                  {formatMinutes(activeApp.usedMinutesToday)}
                </span>
              </div>

              {activeBlockReason.type !== 'none' ? (
                <div
                  data-testid="kids-blocked-shield"
                  className="flex-1 p-6 flex flex-col items-center justify-center text-center"
                >
                  <div className="w-16 h-16 rounded-2xl bg-red-50 border border-red-100 flex items-center justify-center">
                    <ShieldAlert className="w-8 h-8 text-[#DC2626]" />
                  </div>
                  <h3 className="mt-4 font-display text-lg font-bold text-slate-900">
                    {activeApp.name} is Blocked
                  </h3>
                  <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
                    {formatBlockReasonLabel(activeBlockReason)}. Ask your parent in Veera Parental Control if you need extra time.
                  </p>
                  <button
                    type="button"
                    onClick={() => handleRequestMoreTime(activeApp)}
                    disabled={requestSentFor === activeApp.id}
                    className="mt-5 w-full py-2.5 text-xs font-semibold rounded-xl bg-[#1E7CF2] text-white hover:bg-[#1562C9] cursor-pointer disabled:opacity-60"
                  >
                    {requestSentFor === activeApp.id
                      ? 'Waiting for parent...'
                      : 'Request +15m More Time'}
                  </button>
                  <button
                    type="button"
                    onClick={handleCloseApp}
                    className="mt-2.5 w-full py-2 text-xs font-medium rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    Back to Home
                  </button>
                </div>
              ) : (
                <div className="flex-1 p-5 flex flex-col justify-between">
                  <div>
                    <div
                      className="h-32 rounded-2xl flex flex-col items-center justify-center text-center p-4"
                      style={{ backgroundColor: activeApp.bgTint, color: activeApp.color }}
                    >
                      <span className="font-display text-2xl font-bold">{activeApp.initials}</span>
                      <span className="mt-1 text-xs font-semibold">{activeApp.name} is running</span>
                    </div>
                    <p className="mt-4 text-xs text-slate-600 leading-relaxed">
                      Screen monitoring is active. Your parent can see that <strong>{activeApp.name}</strong> is currently open on Veera Parental Control.
                    </p>
                    <div className="mt-4 p-3 rounded-xl bg-slate-50 border border-slate-100 text-xs space-y-1 tabular-nums">
                      <div className="flex justify-between">
                        <span className="text-slate-500">Category</span>
                        <span className="font-medium text-slate-800">{activeApp.category}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">Used today</span>
                        <span className="font-medium text-slate-800">
                          {formatMinutes(activeApp.usedMinutesToday)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">Daily limit</span>
                        <span className="font-medium text-slate-800">
                          {activeApp.dailyLimitMinutes > 0
                            ? formatMinutes(activeApp.dailyLimitMinutes)
                            : 'Unlimited'}
                        </span>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleCloseApp}
                    className="w-full py-2.5 text-xs font-medium rounded-xl bg-slate-900 text-white hover:bg-slate-800 cursor-pointer"
                  >
                    Close {activeApp.name}
                  </button>
                </div>
              )}
            </div>
          ) : screen === 'home' ? (
            /* Kids Home Launcher */
            <div className="relative z-10 flex-1 overflow-y-auto p-4 flex flex-col gap-4">
              {/* Protection Status Banner */}
              <div className="bg-white/90 backdrop-blur-sm border border-white rounded-2xl p-3 shadow-sm flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <ShieldCheck className="w-4 h-4 text-[#0D9488] shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 truncate">
                      Protected by Veera
                    </p>
                    <p className="text-[10px] text-slate-500 tabular-nums">
                      {formatMinutes(device.totalUsedMinutesToday)} used today
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleSos}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold text-white cursor-pointer shrink-0 ${
                    sosSent ? 'bg-slate-900' : 'bg-[#DC2626] hover:bg-red-700'
                  }`}
                >
                  {sosSent ? 'SOS Sent' : 'SOS'}
                </button>
              </div>

              {/* App Grid */}
              <div className="grid grid-cols-3 gap-x-3 gap-y-4 px-1 pt-1">
                {device.apps.map((app) => {
                  const reason = evaluateAppBlockReason(device, app);
                  const blocked = reason.type !== 'none';
                  return (
                    <button
                      key={app.id}
                      type="button"
                      onClick={() => handleOpenApp(app)}
                      aria-label={`Open ${app.name}${blocked ? ' (blocked)' : ''}`}
                      className="flex flex-col items-center gap-1.5 group cursor-pointer"
                    >
                      <span
                        className={`w-13 h-13 rounded-2xl flex items-center justify-center font-display text-sm font-bold shadow-sm relative transition-transform group-hover:scale-105 ${
                          blocked ? 'opacity-60 grayscale-[40%]' : ''
                        }`}
                        style={{ backgroundColor: app.bgTint, color: app.color }}
                      >
                        {app.initials}
                        {blocked && (
                          <span className="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-[#DC2626] text-white flex items-center justify-center border-2 border-white">
                            <Lock className="w-2.5 h-2.5" />
                          </span>
                        )}
                      </span>
                      <span className="text-[11px] font-medium text-slate-900 truncate max-w-full text-center px-1.5 py-0.5 rounded-md bg-white/75 backdrop-blur-[1px]">
                        {app.name}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Quick Location Simulator Chip */}
              <div className="mt-auto bg-white/90 backdrop-blur-sm border border-white rounded-2xl p-3 shadow-sm">
                <p className="text-[10px] font-semibold text-slate-600 mb-1.5 flex items-center gap-1">
                  <MapPin className="w-3 h-3 text-[#1E7CF2]" />
                  Current GPS: {device.location.address.split(',')[0]}
                </p>
                <div className="flex flex-wrap gap-1">
                  {LOCATION_PRESETS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        onAction({
                          type: 'location:update',
                          deviceId: device.id,
                          lat: p.lat,
                          lng: p.lng,
                          address: p.address,
                        });
                        notify(`Moved to ${p.label}`);
                      }}
                      className="px-2 py-1 text-[10px] font-medium rounded-md bg-slate-100 hover:bg-blue-50 hover:text-[#1E7CF2] text-slate-700 cursor-pointer"
                    >
                      {p.id === 'outside' ? 'Outside Zone' : p.label.split(' ')[0]}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : screen === 'chat' ? (
            /* Kids Family Chat & Check-in */
            <div className="relative z-10 flex-1 flex flex-col bg-white">
              <div className="px-4 py-3 border-b border-slate-100">
                <h3 className="font-display text-sm font-bold text-slate-900">Message Parent</h3>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {CHECKIN_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => handleSendChat(preset, true)}
                      className="px-2.5 py-1 text-[11px] font-medium rounded-lg bg-teal-50 text-teal-800 hover:bg-teal-100 cursor-pointer"
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-3.5 space-y-2.5 bg-slate-50/50">
                {thread.map((msg) => {
                  const isKid = msg.sender === 'kid';
                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${isKid ? 'items-end' : 'items-start'}`}
                    >
                      <div
                        className={`max-w-[82%] rounded-2xl px-3 py-2 text-xs ${
                          isKid
                            ? 'bg-[#0D9488] text-white rounded-br-sm'
                            : 'bg-white border border-slate-200 text-slate-800 rounded-bl-sm'
                        }`}
                      >
                        {msg.text}
                      </div>
                    </div>
                  );
                })}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSendChat(chatText);
                }}
                className="p-2.5 border-t border-slate-100 flex items-center gap-1.5 bg-white"
              >
                <input
                  type="text"
                  value={chatText}
                  onChange={(e) => setChatText(e.target.value)}
                  placeholder="Write a message..."
                  aria-label="Message parent"
                  className="flex-1 px-3 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-[#0D9488]/30"
                />
                <button
                  type="submit"
                  aria-label="Send message to parent"
                  className="p-2 rounded-xl bg-[#0D9488] text-white cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                </button>
              </form>
            </div>
          ) : screen === 'permissions' ? (
            /* Live Device Permissions & Real Browser Hardware Streaming */
            <div className="relative z-10 flex-1 overflow-y-auto bg-white p-4 space-y-4">
              <div>
                <h3 className="font-display text-sm font-bold text-slate-900">
                  Permissions &amp; Live Sharing
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Control what this device shares with Veera Parental Control.
                </p>
              </div>

              <div className="space-y-2">
                <button
                  type="button"
                  onClick={toggleRealScreenShare}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 text-xs font-medium rounded-xl border cursor-pointer ${
                    isSharingScreen
                      ? 'bg-blue-50 border-blue-200 text-[#1562C9]'
                      : 'bg-white border-slate-200 text-slate-800 hover:bg-slate-50'
                  }`}
                >
                  <span className="inline-flex items-center gap-2">
                    <MonitorUp className="w-4 h-4" />
                    {isSharingScreen ? 'Stop Screen Share' : 'Share Real Screen'}
                  </span>
                  <span className="text-[10px]">{isSharingScreen ? 'Live' : 'Off'}</span>
                </button>

                <button
                  type="button"
                  onClick={toggleRealCameraShare}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 text-xs font-medium rounded-xl border cursor-pointer ${
                    isSharingCam
                      ? 'bg-teal-50 border-teal-200 text-teal-800'
                      : 'bg-white border-slate-200 text-slate-800 hover:bg-slate-50'
                  }`}
                >
                  <span className="inline-flex items-center gap-2">
                    <Camera className="w-4 h-4" />
                    {isSharingCam ? 'Stop Camera Share' : 'Share Real Camera'}
                  </span>
                  <span className="text-[10px]">{isSharingCam ? 'Live' : 'Off'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleRealGps}
                  className="w-full flex items-center justify-between px-3.5 py-2.5 text-xs font-medium rounded-xl border border-slate-200 bg-white text-slate-800 hover:bg-slate-50 cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2">
                    <MapPin className="w-4 h-4 text-[#16A34A]" />
                    Push Real Browser GPS
                  </span>
                  <span className="text-[10px] text-slate-500">Now</span>
                </button>
              </div>

              <div className="pt-2 border-t border-slate-100 space-y-2.5">
                <p className="text-[11px] font-semibold text-slate-700">Guardian Access Toggles</p>
                {(
                  [
                    ['locationTracking', 'Location Tracking'],
                    ['screenCapture', 'Screen Mirroring'],
                    ['appUsageAccess', 'App Usage & Blocking'],
                    ['notificationMirror', 'Notification Mirroring'],
                  ] as const
                ).map(([key, label]) => (
                  <div key={key} className="flex items-center justify-between text-xs">
                    <span className="text-slate-700">{label}</span>
                    <Toggle
                      checked={device.permissions[key]}
                      tone="safe"
                      label={label}
                      onChange={(next) =>
                        onAction({
                          type: 'permissions:update',
                          deviceId: device.id,
                          permission: key,
                          enabled: next,
                        })
                      }
                    />
                  </div>
                ))}
              </div>
            </div>
          ) : (
            /* Pair / Bind New Child Device Screen */
            <form
              onSubmit={handlePairSubmit}
              className="relative z-10 flex-1 overflow-y-auto bg-white p-4 space-y-3"
            >
              <div>
                <h3 className="font-display text-sm font-bold text-slate-900">
                  Bind New Kid Device
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Current parent code:{' '}
                  <span className="font-mono font-semibold text-slate-800">
                    {formatPairingCode(pairingCode)}
                  </span>
                </p>
              </div>

              <div>
                <label htmlFor="kids-pair-code" className="block text-[11px] font-medium text-slate-700 mb-1">
                  9-digit binding code
                </label>
                <input
                  id="kids-pair-code"
                  type="text"
                  value={pairInput}
                  onChange={(e) => {
                    setPairInput(normalizePairingCode(e.target.value));
                    setPairError(null);
                  }}
                  placeholder="482917365"
                  className="w-full px-3 py-2 font-mono text-sm rounded-xl border border-slate-200 tracking-wider tabular-nums"
                />
              </div>

              <div>
                <label htmlFor="kids-child-name" className="block text-[11px] font-medium text-slate-700 mb-1">
                  Child name
                </label>
                <input
                  id="kids-child-name"
                  type="text"
                  value={pairChildName}
                  onChange={(e) => {
                    setPairChildName(e.target.value);
                    setPairError(null);
                  }}
                  placeholder="e.g., Leo"
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200"
                />
              </div>

              <div>
                <label htmlFor="kids-device-model" className="block text-[11px] font-medium text-slate-700 mb-1">
                  Device model
                </label>
                <input
                  id="kids-device-model"
                  type="text"
                  value={pairModel}
                  onChange={(e) => setPairModel(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200"
                />
              </div>

              <label className="flex items-start gap-2 text-[11px] text-slate-600 leading-snug bg-slate-50 p-2.5 rounded-xl border border-slate-100 cursor-pointer">
                <input
                  type="checkbox"
                  checked={pairConsent}
                  onChange={(e) => setPairConsent(e.target.checked)}
                  className="mt-0.5 accent-[#0D9488]"
                />
                <span>
                  I am the parent or legal guardian and give explicit, revocable consent for Veera location tracking (Google Maps End User Terms), screen monitoring, and app controls on this device.
                </span>
              </label>

              {pairError && <p className="text-[11px] text-[#DC2626]">{pairError}</p>}

              <button
                type="submit"
                className="w-full py-2.5 text-xs font-semibold rounded-xl bg-[#0D9488] text-white hover:bg-teal-700 cursor-pointer"
              >
                Pair This Device
              </button>
            </form>
          )}
        </div>

        {/* Bottom Phone Navigation Bar */}
        <nav
          aria-label="Veera Kids navigation"
          className="px-2 py-2 bg-white border-t border-slate-200 grid grid-cols-4 gap-1 shrink-0"
        >
          {(
            [
              { id: 'home', label: 'Apps', icon: Home },
              { id: 'chat', label: 'Chat', icon: MessageSquare },
              { id: 'permissions', label: 'Safety', icon: ShieldCheck },
              { id: 'pair', label: 'Pair', icon: Lock },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = screen === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setScreen(item.id);
                  if (item.id !== 'home') setOpenAppId(null);
                }}
                className={`flex flex-col items-center gap-0.5 py-1.5 rounded-xl text-[10px] font-medium cursor-pointer transition-colors ${
                  active ? 'text-[#0D9488] bg-teal-50/70' : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                <Icon className="w-4 h-4" />
                {item.label}
              </button>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
