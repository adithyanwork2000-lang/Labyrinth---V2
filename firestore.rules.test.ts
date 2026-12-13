/**
 * Phase 0 Adversarial Security Rule Test Suite ("Dirty Dozen")
 * Run against Firebase Rules Emulator when @firebase/rules-unit-testing is configured.
 */
export interface DirtyDozenCase {
  id: number;
  name: string;
  actorUid: string | null;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

const VALID_STATS = {
  orbsTotal: 0,
  maxLevel: 1,
  fogClears: 0,
  campaignClears: 0,
  multiplayerRaces: 0,
};

export const DIRTY_DOZEN_PAYLOADS: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Unauthenticated profile write',
    actorUid: null,
    operation: 'create',
    path: '/users/userA',
    payload: { uid: 'userA', nickname: 'Runner' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Cross-user profile read (PII/data isolation)',
    actorUid: 'userB',
    operation: 'get',
    path: '/users/userA',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Cross-user profile write',
    actorUid: 'userB',
    operation: 'create',
    path: '/users/userA',
    payload: { uid: 'userA', nickname: 'Spoof' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'UID mismatch inside own document',
    actorUid: 'userB',
    operation: 'create',
    path: '/users/userB',
    payload: {
      uid: 'userA',
      nickname: 'Runner',
      bestScore: 0,
      bestLevel: 1,
      bestStandardScore: 0,
      bestFogScore: 0,
      totalOrbsCollected: 0,
      orbBalance: 0,
      unlockedTrails: ['classic'],
      unlockedColors: ['cyan'],
      unlockedWallThemes: ['cyan'],
      equippedTrail: 'classic',
      equippedColor: 'cyan',
      equippedWallTheme: 'cyan',
      claimedChallenges: [],
      stats: VALID_STATS,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Blanket collection list scraping on /users',
    actorUid: 'userA',
    operation: 'list',
    path: '/users',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Shadow ghost field injection (isAdmin)',
    actorUid: 'userA',
    operation: 'update',
    path: '/users/userA',
    payload: {
      isAdmin: true,
      orbBalance: 9999,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Immutable createdAt tampering',
    actorUid: 'userA',
    operation: 'update',
    path: '/users/userA',
    payload: {
      createdAt: '2020-01-01T00:00:00Z',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Client-forged updatedAt timestamp',
    actorUid: 'userA',
    operation: 'update',
    path: '/users/userA',
    payload: {
      nickname: 'Runner',
      updatedAt: 1700000000000,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Oversized ID and out-of-bounds level poisoning',
    actorUid: 'userA',
    operation: 'create',
    path: `/users/${'a'.repeat(200)}`,
    payload: {
      nickname: 'x'.repeat(200),
      bestLevel: 99,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Cosmetic allowlist tampering',
    actorUid: 'userA',
    operation: 'update',
    path: '/users/userA',
    payload: {
      equippedTrail: 'hacked_trail',
      unlockedTrails: ['classic', 'hacked_trail'],
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Cross-user private PII read or invalid docId',
    actorUid: 'userB',
    operation: 'get',
    path: '/users/userA/private/account',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Private PII malformed email poisoning',
    actorUid: 'userA',
    operation: 'update',
    path: '/users/userA/private/account',
    payload: {
      email: 'invalid-email-payload',
    },
    expected: 'PERMISSION_DENIED',
  },
];
