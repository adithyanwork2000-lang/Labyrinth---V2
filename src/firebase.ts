import { initializeApp } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  getAuth,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  getDocFromServer,
  getFirestore,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import { CosmeticsState } from './game/cosmetics';
import type {
  HighScoreRecord,
  RunnerColorId,
  TrailStyleId,
  WallThemeId,
} from './game/types';

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);

async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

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

export interface CloudPlayerData {
  nickname: string;
  highScores: HighScoreRecord;
  cosmetics: CosmeticsState;
}

const VALID_TRAILS: TrailStyleId[] = ['classic', 'rings', 'embers', 'helix', 'prismatic'];
const VALID_COLORS: RunnerColorId[] = ['cyan', 'emerald', 'amber', 'rose', 'violet', 'crimson'];
const VALID_WALLS: WallThemeId[] = ['cyan', 'emerald', 'amber', 'violet'];
const VALID_CHALLENGES = [
  'orb_hunter',
  'sprinter',
  'shadow_runner',
  'online_racer',
  'master_12',
];

function sanitizeNickname(raw: string): string {
  const trimmed = raw.trim().slice(0, 16);
  return trimmed.length >= 1 ? trimmed : 'Runner';
}

function sanitizeArray<T extends string>(arr: unknown, allowlist: readonly T[], fallback: T[]): T[] {
  if (!Array.isArray(arr)) return [...fallback];
  const filtered = Array.from(
    new Set(arr.filter((v): v is T => typeof v === 'string' && allowlist.includes(v as T)))
  );
  return filtered.length > 0 ? filtered : [...fallback];
}

function buildProfilePayload(uid: string, data: CloudPlayerData) {
  const unlockedTrails = sanitizeArray(data.cosmetics.unlockedTrails, VALID_TRAILS, ['classic']);
  const unlockedColors = sanitizeArray(data.cosmetics.unlockedColors, VALID_COLORS, ['cyan']);
  const unlockedWallThemes = sanitizeArray(data.cosmetics.unlockedWallThemes, VALID_WALLS, [
    'cyan',
  ]);
  const equippedTrail = VALID_TRAILS.includes(data.cosmetics.equippedTrail)
    ? data.cosmetics.equippedTrail
    : 'classic';
  const equippedColor = VALID_COLORS.includes(data.cosmetics.equippedColor)
    ? data.cosmetics.equippedColor
    : 'cyan';
  const equippedWallTheme = VALID_WALLS.includes(data.cosmetics.equippedWallTheme)
    ? data.cosmetics.equippedWallTheme
    : 'cyan';

  const claimedChallenges = Array.isArray(data.cosmetics.claimedChallenges)
    ? Array.from(
        new Set(
          data.cosmetics.claimedChallenges.filter(
            (id): id is string => typeof id === 'string' && VALID_CHALLENGES.includes(id)
          )
        )
      ).slice(0, 10)
    : [];

  return {
    uid,
    nickname: sanitizeNickname(data.nickname),
    bestScore: Math.max(0, Math.floor(data.highScores.bestScore || 0)),
    bestLevel: Math.min(12, Math.max(1, Math.floor(data.highScores.bestLevel || 1))),
    bestStandardScore: Math.max(0, Math.floor(data.highScores.bestStandardScore || 0)),
    bestFogScore: Math.max(0, Math.floor(data.highScores.bestFogScore || 0)),
    totalOrbsCollected: Math.max(0, Math.floor(data.highScores.totalOrbsCollected || 0)),
    orbBalance: Math.max(0, Math.floor(data.cosmetics.orbBalance || 0)),
    unlockedTrails,
    unlockedColors,
    unlockedWallThemes,
    equippedTrail,
    equippedColor,
    equippedWallTheme,
    claimedChallenges,
    stats: {
      orbsTotal: Math.max(0, Math.floor(data.cosmetics.stats.orbsTotal || 0)),
      maxLevel: Math.min(12, Math.max(1, Math.floor(data.cosmetics.stats.maxLevel || 1))),
      fogClears: Math.max(0, Math.floor(data.cosmetics.stats.fogClears || 0)),
      campaignClears: Math.max(0, Math.floor(data.cosmetics.stats.campaignClears || 0)),
      multiplayerRaces: Math.max(0, Math.floor(data.cosmetics.stats.multiplayerRaces || 0)),
    },
  };
}

function parseCloudDocToPlayerData(raw: Record<string, unknown>): CloudPlayerData {
  const unlockedTrails = sanitizeArray(raw.unlockedTrails, VALID_TRAILS, ['classic']);
  const unlockedColors = sanitizeArray(raw.unlockedColors, VALID_COLORS, ['cyan']);
  const unlockedWallThemes = sanitizeArray(raw.unlockedWallThemes, VALID_WALLS, ['cyan']);
  const statsRaw = (raw.stats && typeof raw.stats === 'object'
    ? raw.stats
    : {}) as Record<string, unknown>;

  return {
    nickname: typeof raw.nickname === 'string' ? sanitizeNickname(raw.nickname) : 'Runner',
    highScores: {
      bestScore: typeof raw.bestScore === 'number' ? raw.bestScore : 0,
      bestLevel: typeof raw.bestLevel === 'number' ? raw.bestLevel : 1,
      bestStandardScore:
        typeof raw.bestStandardScore === 'number' ? raw.bestStandardScore : 0,
      bestFogScore: typeof raw.bestFogScore === 'number' ? raw.bestFogScore : 0,
      totalOrbsCollected:
        typeof raw.totalOrbsCollected === 'number' ? raw.totalOrbsCollected : 0,
      lastUpdated: Date.now(),
    },
    cosmetics: {
      orbBalance: typeof raw.orbBalance === 'number' ? raw.orbBalance : 0,
      unlockedTrails,
      unlockedColors,
      unlockedWallThemes,
      equippedTrail: VALID_TRAILS.includes(raw.equippedTrail as TrailStyleId)
        ? (raw.equippedTrail as TrailStyleId)
        : 'classic',
      equippedColor: VALID_COLORS.includes(raw.equippedColor as RunnerColorId)
        ? (raw.equippedColor as RunnerColorId)
        : 'cyan',
      equippedWallTheme: VALID_WALLS.includes(raw.equippedWallTheme as WallThemeId)
        ? (raw.equippedWallTheme as WallThemeId)
        : 'cyan',
      claimedChallenges: Array.isArray(raw.claimedChallenges)
        ? raw.claimedChallenges.filter(
            (id): id is string => typeof id === 'string' && VALID_CHALLENGES.includes(id)
          )
        : [],
      stats: {
        orbsTotal: typeof statsRaw.orbsTotal === 'number' ? statsRaw.orbsTotal : 0,
        maxLevel: typeof statsRaw.maxLevel === 'number' ? statsRaw.maxLevel : 1,
        fogClears: typeof statsRaw.fogClears === 'number' ? statsRaw.fogClears : 0,
        campaignClears:
          typeof statsRaw.campaignClears === 'number' ? statsRaw.campaignClears : 0,
        multiplayerRaces:
          typeof statsRaw.multiplayerRaces === 'number' ? statsRaw.multiplayerRaces : 0,
      },
    },
  };
}

export async function createOrEnsureCloudAccount(
  user: User,
  seedData: CloudPlayerData
): Promise<CloudPlayerData> {
  const uid = user.uid;
  const userPath = `users/${uid}`;
  const privatePath = `users/${uid}/private/account`;
  const userRef = doc(db, 'users', uid);
  const privateRef = doc(db, 'users', uid, 'private', 'account');

  let existingSnap;
  try {
    existingSnap = await getDoc(userRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, userPath);
  }

  if (!existingSnap.exists()) {
    const payload = buildProfilePayload(uid, seedData);
    try {
      await setDoc(userRef, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, userPath);
    }
  }

  const email = (user.email || '').trim().toLowerCase();
  if (email) {
    let privateSnap;
    try {
      privateSnap = await getDoc(privateRef);
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, privatePath);
    }

    if (!privateSnap.exists()) {
      try {
        await setDoc(privateRef, {
          uid,
          email,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, privatePath);
      }
    }
  }

  if (existingSnap.exists()) {
    return parseCloudDocToPlayerData(existingSnap.data() as Record<string, unknown>);
  }
  return {
    ...seedData,
    nickname: sanitizeNickname(seedData.nickname),
  };
}

export async function loadCloudPlayerData(uid: string): Promise<CloudPlayerData | null> {
  const userPath = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    return parseCloudDocToPlayerData(snap.data() as Record<string, unknown>);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, userPath);
  }
}

export async function saveCloudPlayerData(uid: string, data: CloudPlayerData): Promise<void> {
  const userPath = `users/${uid}`;
  const userRef = doc(db, 'users', uid);
  const payload = buildProfilePayload(uid, data);

  try {
    await updateDoc(userRef, {
      nickname: payload.nickname,
      bestScore: payload.bestScore,
      bestLevel: payload.bestLevel,
      bestStandardScore: payload.bestStandardScore,
      bestFogScore: payload.bestFogScore,
      totalOrbsCollected: payload.totalOrbsCollected,
      orbBalance: payload.orbBalance,
      unlockedTrails: payload.unlockedTrails,
      unlockedColors: payload.unlockedColors,
      unlockedWallThemes: payload.unlockedWallThemes,
      equippedTrail: payload.equippedTrail,
      equippedColor: payload.equippedColor,
      equippedWallTheme: payload.equippedWallTheme,
      claimedChallenges: payload.claimedChallenges,
      stats: payload.stats,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    // If document did not exist yet, attempt create
    const errMsg = err instanceof Error ? err.message : String(err);
    if (errMsg.includes('No document to update') || errMsg.includes('not-found')) {
      try {
        await setDoc(userRef, {
          ...payload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        return;
      } catch (createErr) {
        handleFirestoreError(createErr, OperationType.CREATE, userPath);
      }
    }
    handleFirestoreError(err, OperationType.UPDATE, userPath);
  }
}

export async function signUpWithGmail(
  email: string,
  password: string,
  nickname: string,
  seedData: CloudPlayerData
): Promise<{ user: User; profile: CloudPlayerData }> {
  const normalizedEmail = email.trim().toLowerCase();
  const cleanNickname = sanitizeNickname(nickname);
  const cred = await createUserWithEmailAndPassword(auth, normalizedEmail, password);
  await updateProfile(cred.user, { displayName: cleanNickname }).catch(() => {});
  void sendEmailVerification(cred.user).catch(() => {});

  const profile = await createOrEnsureCloudAccount(cred.user, {
    ...seedData,
    nickname: cleanNickname,
  });

  return { user: cred.user, profile };
}

export async function signInWithGmail(
  email: string,
  password: string,
  fallbackSeed: CloudPlayerData
): Promise<{ user: User; profile: CloudPlayerData }> {
  const normalizedEmail = email.trim().toLowerCase();
  const cred = await signInWithEmailAndPassword(auth, normalizedEmail, password);
  const profile = await createOrEnsureCloudAccount(cred.user, {
    ...fallbackSeed,
    nickname: cred.user.displayName || fallbackSeed.nickname,
  });
  return { user: cred.user, profile };
}

export async function resetGmailPassword(email: string): Promise<void> {
  await sendPasswordResetEmail(auth, email.trim().toLowerCase());
}

export async function signOutAccount(): Promise<void> {
  await signOut(auth);
}

export function formatFirebaseAuthError(error: unknown): string {
  const code = (error as { code?: string })?.code || '';
  switch (code) {
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Try signing in instead.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters long.';
    case 'auth/invalid-credential':
    case 'auth/user-not-found':
    case 'auth/wrong-password':
      return 'Incorrect email or password. Please check your credentials and try again.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a moment and try again.';
    case 'auth/operation-not-allowed':
      return 'Email/Password sign-in is not enabled yet in Firebase Authentication. Enable it in Firebase Console -> Authentication -> Sign-in method.';
    case 'auth/network-request-failed':
      return 'Network error while contacting authentication service.';
    default: {
      const msg = error instanceof Error ? error.message : String(error);
      if (msg.includes('Missing or insufficient permissions')) {
        return 'Account permission check failed. Please sign out and sign back in.';
      }
      return msg || 'Authentication failed. Please try again.';
    }
  }
}
