import { useEffect, useState } from 'react';
import { ShieldAlert, ExternalLink, X } from 'lucide-react';
import type { User } from 'firebase/auth';
import { useVeeraSync } from './hooks/useVeeraSync';
import { VeeraLogo } from './components/shared/VeeraLogo';
import { BindDeviceModal } from './components/shared/BindDeviceModal';
import { ParentAuthScreen } from './components/shared/ParentAuthScreen';
import { ParentApp } from './components/parent/ParentApp';
import { VeeraKidsApp } from './components/kids/VeeraKidsApp';
import {
  signInParentWithGoogle,
  signOutParent,
  subscribeToAuth,
  syncAppPolicyToCloud,
  syncFamilyProfileToCloud,
  syncGeofenceToCloud,
  testConnection,
} from './firebase';
import type { AppMode, ParentTab } from './types/veera';

function getInitialMode(): AppMode {
  const params = new URLSearchParams(window.location.search);
  const m = params.get('mode');
  if (m === 'kids' || m === 'parent' || m === 'dual') return m;
  return 'dual';
}

function getInitialPairCode(): string | undefined {
  const params = new URLSearchParams(window.location.search);
  return params.get('code') || undefined;
}

export default function App() {
  const {
    state,
    errorBanner,
    latestSos,
    screenFrames,
    cameraFrames,
    audioLevels,
    ringPulseAt,
    guardianUser,
    loginWithEmail,
    registerWithEmail,
    logoutGuardian,
    sendAction,
    authorizedFetch,
    sendScreenFrame,
    sendCameraFrame,
    clearSosBanner,
  } = useVeeraSync();

  const [mode, setMode] = useState<AppMode>(getInitialMode);
  const [parentTab, setParentTab] = useState<ParentTab>('overview');
  const [bindOpen, setBindOpen] = useState(false);
  const [quotaExceeded, setQuotaExceeded] = useState(false);
  const [cloudUser, setCloudUser] = useState<User | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  const initialPairCode = getInitialPairCode();
  const activeDevice =
    state.devices.find((d) => d.id === state.activeDeviceId) || state.devices[0];

  // Google Maps Platform Tier-1 & Tier-2 quota listener
  useEffect(() => {
    const onQuotaExceeded = () => setQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  // Firebase initialization & connectivity check
  useEffect(() => {
    testConnection();
    const unsub = subscribeToAuth((user) => {
      setCloudUser(user);
    });
    return unsub;
  }, []);

  const handleSignIn = async () => {
    try {
      const user = await signInParentWithGoogle();
      await syncFamilyProfileToCloud(user, state.pairingCode);
      setAuthNotice('Signed in and synced family profile to Firebase.');
      setTimeout(() => setAuthNotice(null), 3000);
    } catch {
      setAuthNotice('Google Sign-In was canceled or unavailable.');
      setTimeout(() => setAuthNotice(null), 3000);
    }
  };

  const handleSignOut = async () => {
    logoutGuardian();
    await signOutParent().catch(() => undefined);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F4F6FA] text-[#0F172A]">
      {/* Google Maps Platform Demo Key Quota Banner */}
      {quotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      {/* High-Priority Real-Time SOS Banner */}
      {latestSos && (
        <div
          role="alert"
          className="bg-[#DC2626] text-white px-4 py-3 text-sm flex items-center justify-between gap-4 sticky top-0 z-50 shadow-md"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <ShieldAlert className="w-5 h-5 shrink-0" />
            <div className="truncate">
              <span className="font-bold">{latestSos.title}</span>
              <span className="hidden sm:inline opacity-90"> — {latestSos.detail}</span>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setMode(mode === 'kids' ? 'parent' : mode);
                setParentTab('location');
                clearSosBanner();
              }}
              className="px-3 py-1 rounded-lg bg-white text-[#DC2626] text-xs font-semibold hover:bg-red-50 cursor-pointer whitespace-nowrap"
            >
              View on Map
            </button>
            <button
              type="button"
              aria-label="Dismiss SOS alert"
              onClick={clearSosBanner}
              className="p-1 hover:bg-red-700 rounded-lg cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Clean 3-Zone Top Bar */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-40">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand wordmark */}
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              setMode('dual');
            }}
            className="whitespace-nowrap shrink-0"
          >
            <VeeraLogo variant="parent" />
          </a>

          {/* Zone 2: Clean Single-Line Nav Links */}
          <nav aria-label="Application mode" className="hidden md:flex items-center gap-6 text-sm font-medium">
            {(
              [
                { id: 'dual', label: 'Dual Live View' },
                { id: 'parent', label: 'Veera Parental Control' },
                { id: 'kids', label: 'Veera Kids' },
              ] as const
            ).map((item) => {
              const active = mode === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setMode(item.id)}
                  className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'border-[#1E7CF2] text-slate-900'
                      : 'border-transparent text-slate-500 hover:text-slate-900'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
            <a
              href="/?mode=kids"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-slate-500 hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Open Kids Tab
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </nav>

          {/* Zone 3: Single Primary Action */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={() => setBindOpen(true)}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#1E7CF2] rounded-lg hover:bg-[#1562C9] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Bind Device
            </button>
          </div>
        </div>

        {/* Mobile Mode Switcher */}
        <div className="md:hidden border-t border-slate-100 px-3 py-2 flex items-center gap-1 overflow-x-auto bg-slate-50/70">
          {(
            [
              { id: 'dual', label: 'Dual View' },
              { id: 'parent', label: 'Parental Control' },
              { id: 'kids', label: 'Veera Kids' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setMode(item.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 cursor-pointer ${
                mode === item.id
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </header>

      {(errorBanner || authNotice) && (
        <div className="max-w-[1440px] w-full mx-auto px-4 sm:px-6 pt-3">
          <div className="bg-blue-50 border border-blue-200 text-blue-900 text-xs px-4 py-2 rounded-xl">
            {errorBanner || authNotice}
          </div>
        </div>
      )}

      {/* Main Workspace */}
      <div className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-6">
        {mode === 'dual' ? (
          <div className="flex flex-col lg:flex-row items-start justify-center gap-8">
            <div className="w-full max-w-[440px] min-w-0 flex flex-col items-center gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Parental Control · Windows &amp; Android
              </span>
              <ParentApp
                state={state}
                activeDevice={activeDevice}
                activeTab={parentTab}
                onSelectTab={setParentTab}
                onOpenBind={() => setBindOpen(true)}
                onAction={sendAction}
                authorizedFetch={authorizedFetch}
                screenFrames={screenFrames}
                cameraFrames={cameraFrames}
                audioLevels={audioLevels}
                quotaExceeded={quotaExceeded}
                cloudUser={cloudUser}
                guardianUser={guardianUser}
                onSignIn={handleSignIn}
                onSignOut={handleSignOut}
                onSwitchToKids={() => setMode('kids')}
                onCloudSyncZone={
                  cloudUser ? (z) => syncGeofenceToCloud(cloudUser, z).catch(console.error) : undefined
                }
                onCloudSyncPolicy={
                  cloudUser ? (p) => syncAppPolicyToCloud(cloudUser, p).catch(console.error) : undefined
                }
                compact
              />
            </div>

            <div className="w-full max-w-[410px] lg:sticky lg:top-22 flex flex-col items-center gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Veera Kids · Android
              </span>
              <VeeraKidsApp
                device={activeDevice}
                pairingCode={state.pairingCode}
                messages={state.chatMessages}
                ringPulseAt={ringPulseAt}
                initialPairCode={initialPairCode}
                onAction={sendAction}
                onSendScreenFrame={sendScreenFrame}
                onSendCameraFrame={sendCameraFrame}
              />
            </div>
          </div>
        ) : mode === 'parent' ? (
          guardianUser ? (
            <ParentApp
              state={state}
              activeDevice={activeDevice}
              activeTab={parentTab}
              onSelectTab={setParentTab}
              onOpenBind={() => setBindOpen(true)}
              onAction={sendAction}
              authorizedFetch={authorizedFetch}
              screenFrames={screenFrames}
              cameraFrames={cameraFrames}
              audioLevels={audioLevels}
              quotaExceeded={quotaExceeded}
              cloudUser={cloudUser}
              guardianUser={guardianUser}
              onSignIn={handleSignIn}
              onSignOut={handleSignOut}
              onSwitchToKids={() => setMode('kids')}
              onCloudSyncZone={
                cloudUser ? (z) => syncGeofenceToCloud(cloudUser, z).catch(console.error) : undefined
              }
              onCloudSyncPolicy={
                cloudUser ? (p) => syncAppPolicyToCloud(cloudUser, p).catch(console.error) : undefined
              }
            />
          ) : (
            <div className="py-4">
              <ParentAuthScreen onLogin={loginWithEmail} onRegister={registerWithEmail} />
            </div>
          )
        ) : (
          <div className="py-2 flex justify-center">
            <VeeraKidsApp
              device={activeDevice}
              pairingCode={state.pairingCode}
              messages={state.chatMessages}
              ringPulseAt={ringPulseAt}
              initialPairCode={initialPairCode}
              onAction={sendAction}
              onSendScreenFrame={sendScreenFrame}
              onSendCameraFrame={sendCameraFrame}
            />
          </div>
        )}
      </div>

      {/* Quiet Footer */}
      <footer className="border-t border-slate-200 bg-white mt-auto">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
          <span>Veera Parental Control &amp; Veera Kids</span>
          <span>
            Location tracking uses Google Maps Platform with explicit, revocable guardian consent.
          </span>
        </div>
      </footer>

      <BindDeviceModal
        open={bindOpen}
        onClose={() => setBindOpen(false)}
        pairingCode={state.pairingCode}
        onRegenerate={async () => {
          await sendAction({ type: 'pairing:regenerate' });
        }}
        onJumpToKids={() => setMode('kids')}
      />
    </div>
  );
}
