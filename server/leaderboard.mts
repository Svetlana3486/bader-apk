import type { LeaderboardEntry, LeaderboardState } from "../lib/types.ts";
import type { Database } from "./db.mts";
import type { LiveUser } from "./live/provider.mts";
import { isAllowedAvatarUrl, rememberAvatar } from "./avatars.mts";
import { cleanNickname, cleanUniqueId } from "./registration.mts";

/**
 * لوحة المتصدرين: أكثر المشاهدين تفاعلًا في البث.
 * النقاط = تعليق ×1 + كل 10 لايكات ×1 + كل ماسة ×2 + مشاركة ×5 + متابعة ×5
 */

const POINTS = { comment: 1, likePer10: 1, diamond: 2, share: 5, follow: 5 };
const MAX_TRACKED = 5000;

function score(entry: LeaderboardEntry) {
  return Math.round(
    entry.comments * POINTS.comment +
      (entry.likes / 10) * POINTS.likePer10 +
      entry.diamonds * POINTS.diamond +
      entry.shares * POINTS.share +
      entry.follows * POINTS.follow,
  );
}

export class Leaderboard {
  private db: Database;
  private onChange: () => void;
  private entries = new Map<string, LeaderboardEntry>();
  private startedAt = Date.now();
  private saveTimer: ReturnType<typeof setTimeout> | null = null;
  private notifyTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(db: Database, onChange: () => void) {
    this.db = db;
    this.onChange = onChange;
    const saved = db.getKV<{ startedAt?: number; entries?: LeaderboardEntry[] }>("leaderboard", {});
    this.startedAt = saved.startedAt ?? Date.now();
    (saved.entries ?? []).forEach((entry) => this.entries.set(entry.uniqueId.toLowerCase(), entry));
  }

  private touch() {
    if (!this.notifyTimer) {
      this.notifyTimer = setTimeout(() => {
        this.notifyTimer = null;
        this.onChange();
      }, 1000);
    }
    if (!this.saveTimer) {
      this.saveTimer = setTimeout(() => {
        this.saveTimer = null;
        const top = [...this.entries.values()].sort((a, b) => b.score - a.score).slice(0, 1000);
        this.db.setKV("leaderboard", { startedAt: this.startedAt, entries: top });
      }, 5000);
    }
  }

  private entry(user: LiveUser): LeaderboardEntry | null {
    const uniqueId = cleanUniqueId(user.uniqueId);
    if (!uniqueId) return null;
    const key = uniqueId.toLowerCase();
    let entry = this.entries.get(key);
    if (!entry) {
      if (this.entries.size >= MAX_TRACKED) {
        // نحذف الأقل نقاطًا لإبقاء الذاكرة محدودة
        const lowest = [...this.entries.values()].sort((a, b) => a.score - b.score)[0];
        if (lowest) this.entries.delete(lowest.uniqueId.toLowerCase());
      }
      entry = {
        uniqueId,
        nickname: cleanNickname(user.nickname, uniqueId),
        comments: 0,
        likes: 0,
        diamonds: 0,
        gifts: 0,
        shares: 0,
        follows: 0,
        score: 0,
        lastSeen: Date.now(),
      };
      this.entries.set(key, entry);
    } else if (user.nickname) {
      entry.nickname = cleanNickname(user.nickname, entry.nickname);
    }
    if (user.avatarUrl && isAllowedAvatarUrl(user.avatarUrl)) {
      rememberAvatar(uniqueId, user.avatarUrl);
      entry.avatar = `/api/avatar/u/${encodeURIComponent(uniqueId)}`;
    }
    entry.lastSeen = Date.now();
    return entry;
  }

  private bump(user: LiveUser, apply: (entry: LeaderboardEntry) => void) {
    const entry = this.entry(user);
    if (!entry) return;
    apply(entry);
    entry.score = score(entry);
    this.touch();
  }

  comment(user: LiveUser) {
    this.bump(user, (entry) => (entry.comments += 1));
  }

  like(user: LiveUser, count: number) {
    this.bump(user, (entry) => (entry.likes += Math.max(1, Math.min(1000, count))));
  }

  gift(user: LiveUser, diamonds: number, count: number) {
    this.bump(user, (entry) => {
      entry.gifts += Math.max(1, count);
      entry.diamonds += Math.max(0, diamonds) * Math.max(1, count);
    });
  }

  share(user: LiveUser) {
    this.bump(user, (entry) => (entry.shares += 1));
  }

  follow(user: LiveUser) {
    this.bump(user, (entry) => (entry.follows += 1));
  }

  reset() {
    this.entries.clear();
    this.startedAt = Date.now();
    this.db.setKV("leaderboard", { startedAt: this.startedAt, entries: [] });
    this.onChange();
  }

  state(limit = 50): LeaderboardState {
    return {
      startedAt: this.startedAt,
      totalViewers: this.entries.size,
      entries: [...this.entries.values()].sort((a, b) => b.score - a.score || b.lastSeen - a.lastSeen).slice(0, limit),
    };
  }
}
