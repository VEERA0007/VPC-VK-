import { useCallback, useEffect, useRef, useState } from 'react';
import { createInitialFamilyState } from '../data/seed';
import type { FamilyState, SafetyAlert, WsServerMessage } from '../types/veera';

export interface LiveFrameMap {
  [deviceId: string]: {
    dataUrl: string;
    timestamp: string;
  };
}

export interface GuardianUser {
  id: string;
  email: string;
  displayName: string;
}

export function useVeeraSync() {
  const [state, setState] = useState<FamilyState>(() => createInitialFamilyState());
  const [loading, setLoading] = useState(true);
  const [connected, setConnected] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [latestSos, setLatestSos] = useState<SafetyAlert | null>(null);
  const [screenFrames, setScreenFrames] = useState<LiveFrameMap>({});
  const [cameraFrames, setCameraFrames] = useState<LiveFrameMap>({});
  const [ringPulseAt, setRingPulseAt] = useState<number>(0);
  const [guardianUser, setGuardianUser] = useState<GuardianUser | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Session token stays strictly in JS memory (never localStorage/sessionStorage)
  const sessionTokenRef = useRef<string | null>(null);
  const sessionExpiresAtRef = useRef<number>(0);
  const tokenPromiseRef = useRef<Promise<string> | null>(null);

  const acquireSessionToken = useCallback(async (forceRefresh = false): Promise<string> => {
    const existing = sessionTokenRef.current;
    if (
      !forceRefresh &&
      existing &&
      Date.now() < sessionExpiresAtRef.current - 30_000
    ) {
      return existing;
    }
    if (tokenPromiseRef.current && !forceRefresh) {
      return tokenPromiseRef.current;
    }
    const pending = (async () => {
      const res = await fetch('/api/auth/session', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'VeeraClient',
        },
        body: '{}',
      });
      const json = (await res.json()) as {
        ok?: boolean;
        token?: string;
        expiresAt?: number;
        error?: string;
      };
      if (!res.ok || !json.token) {
        throw new Error(json.error || 'Unable to establish secure Veera session.');
      }
      sessionTokenRef.current = json.token;
      sessionExpiresAtRef.current = typeof json.expiresAt === 'number' ? json.expiresAt : Date.now() + 3_600_000;
      return json.token;
    })();

    tokenPromiseRef.current = pending;
    try {
      return await pending;
    } finally {
      tokenPromiseRef.current = null;
    }
  }, []);

  const authorizedFetch = useCallback(
    async (input: string, init?: RequestInit): Promise<Response> => {
      const token = await acquireSessionToken();
      const headers = new Headers(init?.headers);
      headers.set('Authorization', `Bearer ${token}`);
      if (init?.body && !headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
      }
      let res = await fetch(input, { ...init, headers });
      if (res.status === 401) {
        const refreshed = await acquireSessionToken(true);
        headers.set('Authorization', `Bearer ${refreshed}`);
        res = await fetch(input, { ...init, headers });
      }
      return res;
    },
    [acquireSessionToken]
  );

  const fetchInitialState = useCallback(async () => {
    try {
      const res = await authorizedFetch('/api/state');
      if (!res.ok) throw new Error('Unable to load family workspace state.');
      const data = (await res.json()) as FamilyState;
      setState(data);
      setErrorBanner(null);
    } catch {
      setErrorBanner('Working offline. Reconnecting to Veera sync server...');
    } finally {
      setLoading(false);
    }
  }, [authorizedFetch]);

  useEffect(() => {
    let unmounted = false;

    async function connect(forceRefresh = false) {
      if (unmounted) return;
      try {
        const token = await acquireSessionToken(forceRefresh);
        if (unmounted) return;
        const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const url = `${protocol}//${window.location.host}/ws?token=${encodeURIComponent(token)}`;
        const socket = new WebSocket(url);
        wsRef.current = socket;

        socket.onopen = () => {
          if (unmounted) return;
          setConnected(true);
          setErrorBanner(null);
        };

        socket.onmessage = (event) => {
          if (unmounted) return;
          try {
            const msg = JSON.parse(event.data) as WsServerMessage;
            if (msg.type === 'state:sync' && msg.payload) {
              setState(msg.payload as FamilyState);
              setLoading(false);
            } else if (msg.type === 'screen:frame' && msg.payload) {
              const p = msg.payload as { deviceId: string; dataUrl: string; timestamp: string };
              setScreenFrames((prev) => ({
                ...prev,
                [p.deviceId]: { dataUrl: p.dataUrl, timestamp: p.timestamp },
              }));
            } else if (msg.type === 'camera:frame' && msg.payload) {
              const p = msg.payload as { deviceId: string; dataUrl: string; timestamp: string };
              setCameraFrames((prev) => ({
                ...prev,
                [p.deviceId]: { dataUrl: p.dataUrl, timestamp: p.timestamp },
              }));
            } else if (msg.type === 'sos:alert' && msg.payload) {
              setLatestSos(msg.payload as SafetyAlert);
            } else if (msg.type === 'ring:pulse') {
              setRingPulseAt(Date.now());
            }
          } catch {
            // Ignore malformed push frames
          }
        };

        socket.onclose = (event) => {
          if (unmounted) return;
          setConnected(false);
          const needsRefresh = event.code === 1008 || event.code === 1006;
          reconnectTimerRef.current = setTimeout(() => {
            void connect(needsRefresh);
          }, 2000);
        };

        socket.onerror = () => {
          socket.close();
        };
      } catch {
        if (!unmounted) {
          setConnected(false);
          setErrorBanner('Working offline. Reconnecting to Veera sync server...');
          reconnectTimerRef.current = setTimeout(() => {
            void connect(true);
          }, 3000);
        }
      }
    }

    void fetchInitialState();
    void connect(false);

    return () => {
      unmounted = true;
      if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
      if (wsRef.current) wsRef.current.close();
    };
  }, [acquireSessionToken, fetchInitialState]);

  const sendAction = useCallback(
    async (action: Record<string, unknown>): Promise<{ ok: boolean; error?: string; data?: unknown }> => {
      try {
        const res = await authorizedFetch('/api/action', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(action),
        });
        const json = (await res.json()) as {
          ok: boolean;
          error?: string;
          data?: unknown;
          state?: FamilyState;
        };
        if (json.state) {
          setState(json.state);
        }
        if (!res.ok || !json.ok) {
          return { ok: false, error: json.error || 'Action failed' };
        }
        return { ok: true, data: json.data };
      } catch {
        return { ok: false, error: 'Network error while syncing with Veera server.' };
      }
    },
    [authorizedFetch]
  );

  const sendScreenFrame = useCallback((deviceId: string, dataUrl: string) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'screen:frame', deviceId, dataUrl }));
    }
    setScreenFrames((prev) => ({
      ...prev,
      [deviceId]: { dataUrl, timestamp: new Date().toISOString() },
    }));
  }, []);

  const sendCameraFrame = useCallback((deviceId: string, dataUrl: string) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'camera:frame', deviceId, dataUrl }));
    }
    setCameraFrames((prev) => ({
      ...prev,
      [deviceId]: { dataUrl, timestamp: new Date().toISOString() },
    }));
  }, []);

  const clearSosBanner = useCallback(() => setLatestSos(null), []);

  const loginWithEmail = useCallback(
    async (email: string, password: string): Promise<{ ok: boolean; error?: string }> => {
      try {
        const res = await fetch('/api/auth/login', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Requested-With': 'VeeraClient',
          },
          body: JSON.stringify({ email, password }),
        });
        const json = (await res.json()) as {
          ok?: boolean;
          token?: string;
          expiresAt?: number;
          user?: GuardianUser;
          error?: string;
        };
        if (!res.ok || !json.ok || !json.token || !json.user) {
          return { ok: false, error: json.error || 'Invalid email or password.' };
        }
        sessionTokenRef.current = json.token;
        sessionExpiresAtRef.current =
          typeof json.expiresAt === 'number' ? json.expiresAt : Date.now() + 3_600_000;
        setGuardianUser(json.user);
        void fetchInitialState();
        return { ok: true };
      } catch {
        return { ok: false, error: 'Network error while signing in.' };
      }
    },
    [fetchInitialState]
  );

  const registerWithEmail = useCallback(
    async (
      email: string,
      password: string,
      displayName: string
    ): Promise<{ ok: boolean; error?: string }> => {
      try {
        const res = await fetch('/api/auth/register', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Requested-With': 'VeeraClient',
          },
          body: JSON.stringify({ email, password, displayName }),
        });
        const json = (await res.json()) as {
          ok?: boolean;
          token?: string;
          expiresAt?: number;
          user?: GuardianUser;
          error?: string;
        };
        if (!res.ok || !json.ok || !json.token || !json.user) {
          return { ok: false, error: json.error || 'Could not create account.' };
        }
        sessionTokenRef.current = json.token;
        sessionExpiresAtRef.current =
          typeof json.expiresAt === 'number' ? json.expiresAt : Date.now() + 3_600_000;
        setGuardianUser(json.user);
        void fetchInitialState();
        return { ok: true };
      } catch {
        return { ok: false, error: 'Network error while creating account.' };
      }
    },
    [fetchInitialState]
  );

  const logoutGuardian = useCallback(() => {
    setGuardianUser(null);
    sessionTokenRef.current = null;
    sessionExpiresAtRef.current = 0;
  }, []);

  return {
    state,
    loading,
    connected,
    errorBanner,
    latestSos,
    screenFrames,
    cameraFrames,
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
  };
}
