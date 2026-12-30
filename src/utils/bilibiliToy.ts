/**
 * Bilibili Toy SDK integration:
 * 1. Safe-area CSS variable sync (`--toy-safe-top/right/bottom/left`)
 * 2. Follow-author gate (`window.toy.getAuthorRelation` + `getAuthorProfile` + `navigate`)
 *
 * No-ops cleanly outside Bilibili Toy (normal Web, GitHub Pages, Capacitor APK, localhost).
 */

export interface ToyAuthorProfile {
  mid?: number | string;
  uid?: number | string;
  name?: string;
  uname?: string;
  face?: string;
  avatar?: string;
}

export interface ToyUserProfile {
  mid?: number | string;
  uid?: number | string;
  name?: string;
  uname?: string;
}

export interface ToyContainerState {
  safeArea?: {
    top?: number;
    right?: number;
    bottom?: number;
    left?: number;
  };
}

interface BilibiliToySdk {
  isSupport?: (ability: string) => Promise<boolean>;
  getContainerState?: () => Promise<ToyContainerState | undefined>;
  onContainerChange?: (cb: (state: ToyContainerState | undefined) => void) => (() => void) | void;
  getAuthorProfile?: () => Promise<ToyAuthorProfile | undefined>;
  getUserProfile?: () => Promise<ToyUserProfile | undefined>;
  getAuthorRelation?: () => Promise<Record<string, unknown> | undefined>;
  navigate?: (params: { type: string; id: string; extra?: Record<string, unknown> }) => Promise<unknown>;
}

declare global {
  interface Window {
    toy?: BilibiliToySdk;
  }
}

export type FollowGateStatus =
  | 'bypassed' // Non-Toy environment, preview page, or unsupported container
  | 'checking' // Querying window.toy.getAuthorRelation()
  | 'unlocked' // User is following the author (or is the author themselves)
  | 'unfollowed' // User has not followed the author yet
  | 'not_logged_in' // User is not logged in on Bilibili
  | 'error'; // Transient SDK/network error; user can retry

export interface FollowGateResult {
  status: FollowGateStatus;
  authorMid: string;
  authorName: string;
  authorFace?: string;
  isAuthorSelf?: boolean;
  message?: string;
}

/**
 * Capsem IDs playable for free in Bilibili Toy before following the author.
 * CP-01 Impact (物理冲击形态) is Kamen Rider Zeztz's primary base form.
 */
export const FREE_TRIAL_CAPSEM_IDS = new Set<string>(['impact']);

export function isFreeTrialCapsem(capsemId: string): boolean {
  return FREE_TRIAL_CAPSEM_IDS.has(capsemId);
}

export function isFollowGateLocked(status: FollowGateStatus): boolean {
  return status !== 'bypassed' && status !== 'unlocked';
}

// Fallback creator profile (used when SDK profile lookup is unavailable)
const DEFAULT_AUTHOR_MID = '13061597';
const DEFAULT_AUTHOR_NAME = 'KnowledgeShare';

function getDebugGateOverride(): FollowGateStatus | null {
  try {
    const params = new URLSearchParams(window.location.search);
    const val = params.get('debug_toy_gate');
    if (
      val === 'unfollowed' ||
      val === 'unlocked' ||
      val === 'not_logged_in' ||
      val === 'checking' ||
      val === 'error'
    ) {
      return val;
    }
  } catch {
    // ignore
  }
  return null;
}

function isToyPreviewPage(): boolean {
  try {
    return /^\/toy\/preview(?:\/|$)/.test(window.location.pathname);
  } catch {
    return false;
  }
}

function isBilibiliHost(): boolean {
  try {
    const host = window.location.hostname.toLowerCase();
    return (
      host === 'bilibili.com' ||
      host.endsWith('.bilibili.com') ||
      host === 'bilibilitoy.com' ||
      host.endsWith('.bilibilitoy.com') ||
      /BiliApp/i.test(navigator.userAgent)
    );
  } catch {
    return false;
  }
}

export function isBilibiliToyBuild(): boolean {
  return import.meta.env.VITE_BILIBILI_TOY === 'true';
}

export function shouldEnforceFollowGate(): boolean {
  if (getDebugGateOverride()) return true;
  if (isToyPreviewPage()) return false;
  // Active when running inside Bilibili Toy runtime or Bilibili Toy build with SDK loaded
  return Boolean(window.toy) && (isBilibiliToyBuild() || isBilibiliHost());
}

function applySafeArea(state: ToyContainerState | undefined): void {
  const sa = state?.safeArea;
  if (!sa) return;
  const root = document.documentElement.style;
  if (typeof sa.top === 'number') root.setProperty('--toy-safe-top', `${sa.top}px`);
  if (typeof sa.right === 'number') root.setProperty('--toy-safe-right', `${sa.right}px`);
  if (typeof sa.bottom === 'number') root.setProperty('--toy-safe-bottom', `${sa.bottom}px`);
  if (typeof sa.left === 'number') root.setProperty('--toy-safe-left', `${sa.left}px`);
}

/**
 * Syncs Bilibili App safeArea insets into CSS variables (`--toy-safe-*`).
 * Safe to call unconditionally at app startup.
 */
export function initBilibiliToySafeArea(): () => void {
  const toy = window.toy;
  if (!toy) return () => {};

  let unsub: (() => void) | void;
  try {
    void toy.getContainerState?.().then(applySafeArea).catch(() => {});
    unsub = toy.onContainerChange?.((state) => applySafeArea(state));
  } catch {
    // ignore outside Bilibili container
  }

  return () => {
    if (typeof unsub === 'function') {
      try {
        unsub();
      } catch {
        // ignore
      }
    }
  };
}

function extractId(obj: { mid?: number | string; uid?: number | string } | undefined): string | null {
  if (!obj) return null;
  const raw = obj.mid ?? obj.uid;
  if (raw === undefined || raw === null || raw === '') return null;
  return String(raw);
}

function isTruthyFlag(val: unknown): boolean {
  return val === true || val === 1 || val === '1' || val === 'true';
}

function isFollowAttribute(attr: unknown): boolean {
  // Standard Bilibili relation attribute: 1 = stealth follow, 2 = following, 6 = mutual follow
  return (
    attr === 1 ||
    attr === 2 ||
    attr === 6 ||
    attr === '1' ||
    attr === '2' ||
    attr === '6'
  );
}

/**
 * Parses Bilibili Toy `getAuthorRelation()` response defensively across SDK versions.
 */
function parseAuthorRelation(raw: Record<string, unknown> | undefined): 'followed' | 'unfollowed' | 'not_logged_in' | 'unsupported' {
  if (!raw || typeof raw !== 'object') return 'unfollowed';

  const statusStr = typeof raw.status === 'string' ? raw.status.toLowerCase() : '';
  if (statusStr === 'unsupported') return 'unsupported';
  if (statusStr === 'not_logged_in' || statusStr === 'unlogin' || statusStr === 'not_login') {
    return 'not_logged_in';
  }
  if (
    statusStr === 'followed' ||
    statusStr === 'following' ||
    statusStr === 'mutual' ||
    statusStr === 'self' ||
    statusStr === 'fans'
  ) {
    return 'followed';
  }

  // Some wrappers nest payload inside `data` and/or `relation`
  const candidates: Record<string, unknown>[] = [raw];
  if (raw.data && typeof raw.data === 'object' && !Array.isArray(raw.data)) {
    const dataObj = raw.data as Record<string, unknown>;
    candidates.push(dataObj);
    if (dataObj.relation && typeof dataObj.relation === 'object' && !Array.isArray(dataObj.relation)) {
      candidates.push(dataObj.relation as Record<string, unknown>);
    }
  }
  if (raw.relation && typeof raw.relation === 'object' && !Array.isArray(raw.relation)) {
    candidates.push(raw.relation as Record<string, unknown>);
  }

  const boolKeys = [
    'isFollowing',
    'following',
    'followed',
    'isFollow',
    'isFollowed',
    'is_following',
    'is_followed',
    'is_follow',
    'follow',
    'special',
  ];

  for (const obj of candidates) {
    for (const key of boolKeys) {
      if (isTruthyFlag(obj[key])) return 'followed';
    }
    if (
      isFollowAttribute(obj.attribute) ||
      isFollowAttribute(obj.relation) ||
      isFollowAttribute(obj.relationType) ||
      isFollowAttribute(obj.relation_type)
    ) {
      return 'followed';
    }
  }

  return 'unfollowed';
}

function isNotLoggedInError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { code?: number | string; message?: string; name?: string };
  if (e.code === -101 || e.code === 'not_logged_in' || e.code === 'not_login') return true;
  const msg = `${e.name ?? ''} ${e.message ?? ''}`.toLowerCase();
  return msg.includes('not_logged_in') || msg.includes('not_login') || msg.includes('unlogin') || msg.includes('未登录');
}

function isUnsupportedError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { code?: number | string; message?: string };
  if (e.code === 'unsupported') return true;
  const msg = `${e.message ?? ''}`.toLowerCase();
  return msg.includes('unsupported') || msg.includes('preview');
}

/**
 * Checks whether the current user has followed the Toy author.
 */
export async function checkBilibiliFollowGate(): Promise<FollowGateResult> {
  const debugOverride = getDebugGateOverride();
  if (debugOverride) {
    return {
      status: debugOverride,
      authorMid: DEFAULT_AUTHOR_MID,
      authorName: DEFAULT_AUTHOR_NAME,
      message:
        debugOverride === 'unfollowed'
          ? '调试预览：请先关注 UP 主后即可解锁游玩'
          : debugOverride === 'not_logged_in'
            ? '调试预览：请先登录 B 站账号并关注作者'
            : debugOverride === 'unlocked'
              ? '调试预览：已关注作者，解锁游玩权限'
              : undefined,
    };
  }

  if (!shouldEnforceFollowGate()) {
    return {
      status: 'bypassed',
      authorMid: DEFAULT_AUTHOR_MID,
      authorName: DEFAULT_AUTHOR_NAME,
    };
  }

  const toy = window.toy;
  if (!toy || typeof toy.getAuthorRelation !== 'function') {
    return {
      status: 'bypassed',
      authorMid: DEFAULT_AUTHOR_MID,
      authorName: DEFAULT_AUTHOR_NAME,
    };
  }

  // Fetch author profile & user profile in parallel (best-effort)
  const [authorProfile, userProfile] = await Promise.all([
    toy.getAuthorProfile?.().catch(() => undefined),
    toy.getUserProfile?.().catch(() => undefined),
  ]);

  const authorMid = extractId(authorProfile) ?? DEFAULT_AUTHOR_MID;
  const authorName = authorProfile?.name || authorProfile?.uname || DEFAULT_AUTHOR_NAME;
  const authorFace = authorProfile?.face || authorProfile?.avatar;
  const userMid = extractId(userProfile);

  // Author cannot follow themselves on Bilibili — always allow the author
  if (userMid && authorMid && userMid === authorMid) {
    return {
      status: 'unlocked',
      authorMid,
      authorName,
      authorFace,
      isAuthorSelf: true,
      message: '已识别为作者本人，自动解锁游玩权限',
    };
  }

  // Check SDK support if available
  if (typeof toy.isSupport === 'function') {
    try {
      const supported = await toy.isSupport('getAuthorRelation');
      if (!supported) {
        return {
          status: 'bypassed',
          authorMid,
          authorName,
          authorFace,
        };
      }
    } catch {
      // Proceed to direct call
    }
  }

  try {
    const relation = await toy.getAuthorRelation();
    const parsed = parseAuthorRelation(relation);

    if (parsed === 'unsupported') {
      return {
        status: 'bypassed',
        authorMid,
        authorName,
        authorFace,
      };
    }

    if (parsed === 'followed') {
      return {
        status: 'unlocked',
        authorMid,
        authorName,
        authorFace,
        message: `已关注 ${authorName}，点击下方即可启动变身器`,
      };
    }

    if (parsed === 'not_logged_in') {
      return {
        status: 'not_logged_in',
        authorMid,
        authorName,
        authorFace,
        message: '请先登录 B 站账号并关注作者，返回后自动解锁',
      };
    }

    return {
      status: 'unfollowed',
      authorMid,
      authorName,
      authorFace,
      message: `请先关注 UP 主「${authorName}」，关注后返回此页即可解锁游玩`,
    };
  } catch (err) {
    if (isUnsupportedError(err)) {
      return {
        status: 'bypassed',
        authorMid,
        authorName,
        authorFace,
      };
    }
    if (isNotLoggedInError(err)) {
      return {
        status: 'not_logged_in',
        authorMid,
        authorName,
        authorFace,
        message: '请先登录 B 站账号并关注作者，返回后自动解锁',
      };
    }
    return {
      status: 'error',
      authorMid,
      authorName,
      authorFace,
      message: '关注状态检测失败，请点击下方按钮重试',
    };
  }
}

/**
 * Navigates to the author's Bilibili space page.
 * Must be invoked directly from a user click handler (user activation required by Toy SDK).
 */
export async function openBilibiliAuthorSpace(authorMid: string): Promise<void> {
  const mid = authorMid || DEFAULT_AUTHOR_MID;
  const toy = window.toy;
  if (toy && typeof toy.navigate === 'function') {
    try {
      await toy.navigate({ type: 'space', id: mid });
      return;
    } catch {
      // Fallback to standard URL below
    }
  }
  window.open(`https://space.bilibili.com/${encodeURIComponent(mid)}`, '_blank', 'noopener,noreferrer');
}
