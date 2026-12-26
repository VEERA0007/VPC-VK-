import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
  type User,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDoc,
  getDocFromServer,
  setDoc,
  updateDoc,
  serverTimestamp,
  collection,
  getDocs,
  query,
  where,
  limit,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

let connectionTested = false;
export async function testConnection(): Promise<void> {
  if (connectionTested) return;
  connectionTested = true;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

export async function signInParentWithGoogle(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signOutParent(): Promise<void> {
  await signOut(auth);
}

export function subscribeToAuth(callback: (user: User | null) => void): () => void {
  return onAuthStateChanged(auth, callback);
}

export async function syncFamilyProfileToCloud(
  user: User,
  pairingCode: string
): Promise<void> {
  if (!user.emailVerified) return;
  const path = `families/${user.uid}`;
  const ref = doc(db, 'families', user.uid);
  const cleanCode = pairingCode.replace(/\D/g, '').padStart(9, '0').slice(0, 9);
  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      await updateDoc(ref, {
        displayName: (user.displayName || 'Veera Parent').slice(0, 80),
        pairingCode: cleanCode,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ownerId: user.uid,
        displayName: (user.displayName || 'Veera Parent').slice(0, 80),
        email: (user.email || 'parent@example.com').slice(0, 160),
        pairingCode: cleanCode,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function syncGeofenceToCloud(
  user: User,
  zone: {
    id: string;
    name: string;
    address: string;
    lat: number;
    lng: number;
    radiusMeters: number;
    notifyEnter: boolean;
    notifyExit: boolean;
  }
): Promise<void> {
  if (!user.emailVerified) return;
  const safeId = zone.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) || 'zone-1';
  const path = `families/${user.uid}/geofences/${safeId}`;
  const ref = doc(db, 'families', user.uid, 'geofences', safeId);
  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      await updateDoc(ref, {
        name: zone.name.slice(0, 60),
        address: zone.address.slice(0, 140),
        lat: Math.max(-90, Math.min(90, zone.lat)),
        lng: Math.max(-180, Math.min(180, zone.lng)),
        radiusMeters: Math.max(50, Math.min(20000, zone.radiusMeters)),
        notifyEnter: Boolean(zone.notifyEnter),
        notifyExit: Boolean(zone.notifyExit),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ownerId: user.uid,
        name: zone.name.slice(0, 60),
        address: zone.address.slice(0, 140),
        lat: Math.max(-90, Math.min(90, zone.lat)),
        lng: Math.max(-180, Math.min(180, zone.lng)),
        radiusMeters: Math.max(50, Math.min(20000, zone.radiusMeters)),
        notifyEnter: Boolean(zone.notifyEnter),
        notifyExit: Boolean(zone.notifyExit),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function loadCloudGeofenceCount(user: User): Promise<number> {
  if (!user.emailVerified) return 0;
  const path = `families/${user.uid}/geofences`;
  try {
    const q = query(
      collection(db, 'families', user.uid, 'geofences'),
      where('ownerId', '==', user.uid),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.size;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function syncAppPolicyToCloud(
  user: User,
  policy: {
    deviceId: string;
    appId: string;
    blocked: boolean;
    alwaysAllowed: boolean;
    dailyLimitMinutes: number;
  }
): Promise<void> {
  if (!user.emailVerified) return;
  const safeDevice = policy.deviceId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 30);
  const safeApp = policy.appId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 30);
  const policyId = `${safeDevice}_${safeApp}`;
  const path = `families/${user.uid}/appPolicies/${policyId}`;
  try {
    await setDoc(doc(db, 'families', user.uid, 'appPolicies', policyId), {
      ownerId: user.uid,
      deviceId: safeDevice,
      appId: safeApp,
      blocked: Boolean(policy.blocked),
      alwaysAllowed: Boolean(policy.alwaysAllowed),
      dailyLimitMinutes: Math.max(0, Math.min(1440, Math.round(policy.dailyLimitMinutes))),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
