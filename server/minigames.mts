import type { Database } from "./db.mts";
import { CommandError } from "./game.mts";

/**
 * مخزن حالة الألعاب الجانبية (سباق النردات، خمّن الرقم، …).
 * منطق كل لعبة يعمل في لوحة المشرف، والخادم يحفظ الحالة ويبثها لشاشة البث.
 */

export const MINIGAME_IDS = ["race3d", "island", "tiles", "arena", "monster", "castle", "cannon", "bowling", "tower", "mystery", "pet", "spaceship", "horror", "party", "roulette", "dice", "guess", "typer", "truefalse", "versus", "bomb", "letters", "proverb", "poetry", "quiz", "rps", "scramble", "flags", "emoji", "math", "capitals", "neverhave", "higherlower", "stopwatch", "wordchain", "lottery", "namegame", "guessword", "islamic"] as const;
export type MiniGameId = (typeof MINIGAME_IDS)[number];

export interface MiniGameSnapshot {
  rev: number;
  data: unknown;
  updatedAt: number;
}

export interface MiniGamesState {
  /** اللعبة المعروضة حاليًا في شاشة البث (null = العجلة) */
  active: MiniGameId | null;
  games: Partial<Record<MiniGameId, MiniGameSnapshot>>;
}

const MAX_BYTES = 96 * 1024;
const VALID = new Set<string>(MINIGAME_IDS);

export class MiniGames {
  private db: Database;
  private onChange: () => void;
  private state: MiniGamesState;
  private saveTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(db: Database, onChange: () => void) {
    this.db = db;
    this.onChange = onChange;
    this.state = { active: null, games: {}, ...db.getKV<Partial<MiniGamesState>>("minigames", {}) };
  }

  snapshot(): MiniGamesState {
    return this.state;
  }

  private persist() {
    if (this.saveTimer) return;
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      this.db.setKV("minigames", this.state);
    }, 1000);
  }

  handle(name: string, payload: Record<string, unknown>): unknown {
    switch (name) {
      case "games.update": {
        const id = String(payload.id ?? "");
        if (!VALID.has(id)) throw new CommandError("لعبة غير معروفة");
        const json = JSON.stringify(payload.data ?? null);
        if (json.length > MAX_BYTES) throw new CommandError("بيانات اللعبة كبيرة جدًا");
        const previous = this.state.games[id as MiniGameId];
        const rev = Math.max(Number(payload.rev) || 0, (previous?.rev ?? 0) + 1);
        this.state = {
          ...this.state,
          games: { ...this.state.games, [id]: { rev, data: JSON.parse(json), updatedAt: Date.now() } },
        };
        this.persist();
        this.onChange();
        return { rev };
      }
      case "games.activate": {
        const id = payload.id === null || payload.id === undefined ? null : String(payload.id);
        if (id !== null && !VALID.has(id)) throw new CommandError("لعبة غير معروفة");
        this.state = { ...this.state, active: id as MiniGameId | null };
        this.persist();
        this.onChange();
        return { active: this.state.active };
      }
      case "games.reset": {
        const id = String(payload.id ?? "");
        if (!VALID.has(id)) throw new CommandError("لعبة غير معروفة");
        const games = { ...this.state.games };
        delete games[id as MiniGameId];
        this.state = { ...this.state, games };
        this.persist();
        this.onChange();
        return { ok: true };
      }
      default:
        throw new CommandError(`أمر غير معروف: ${name}`);
    }
  }

  dispose() {
    if (this.saveTimer) {
      clearTimeout(this.saveTimer);
      this.db.setKV("minigames", this.state);
    }
  }
}
