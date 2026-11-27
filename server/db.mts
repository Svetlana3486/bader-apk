import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import type { HistoryEntry, Player, Question } from "../lib/types.ts";

/**
 * طبقة التخزين: SQLite مدمجة في Node (node:sqlite) — بدون أي اعتماد أصلي (native).
 * تُحفظ هنا: المشاركون، سجل الجولات، الأسئلة الخاصة، وبقية الإعدادات كـ key/value.
 */

export interface StoredPlayer extends Player {
  /** رابط الصورة الأصلي من TikTok — لا يُرسل للمتصفح أبدًا */
  avatarRemote?: string;
  /** اسم ملف الصورة المخزّنة محليًا */
  avatarFile?: string;
}

type Row = Record<string, unknown>;

export class Database {
  private db: DatabaseSync;

  constructor(dataDir: string) {
    mkdirSync(dataDir, { recursive: true });
    this.db = new DatabaseSync(join(dataDir, "bader.db"));
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA synchronous = NORMAL;
      CREATE TABLE IF NOT EXISTS participants (
        id TEXT PRIMARY KEY,
        number INTEGER NOT NULL,
        name TEXT NOT NULL,
        unique_id TEXT,
        avatar_remote TEXT,
        avatar_file TEXT,
        source TEXT NOT NULL DEFAULT 'manual',
        active INTEGER NOT NULL DEFAULT 1,
        excluded INTEGER NOT NULL DEFAULT 0,
        pinned INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_participants_unique ON participants(unique_id);
      CREATE TABLE IF NOT EXISTS history (
        id TEXT PRIMARY KEY,
        player_id TEXT,
        player_name TEXT NOT NULL,
        question TEXT NOT NULL,
        category TEXT NOT NULL,
        level INTEGER NOT NULL,
        round INTEGER NOT NULL,
        result TEXT NOT NULL,
        penalty TEXT,
        at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_history_at ON history(at DESC);
      CREATE TABLE IF NOT EXISTS custom_questions (
        id TEXT PRIMARY KEY,
        text TEXT NOT NULL,
        category TEXT NOT NULL,
        level INTEGER NOT NULL,
        created_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS kv (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );
    `);
  }

  /* ───── key / value ───── */

  getKV<T>(key: string, fallback: T): T {
    const row = this.db.prepare("SELECT value FROM kv WHERE key = ?").get(key) as Row | undefined;
    if (!row) return fallback;
    try {
      return JSON.parse(String(row.value)) as T;
    } catch {
      return fallback;
    }
  }

  setKV(key: string, value: unknown) {
    this.db
      .prepare("INSERT INTO kv (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value")
      .run(key, JSON.stringify(value));
  }

  /* ───── المشاركون ───── */

  loadPlayers(): StoredPlayer[] {
    const rows = this.db.prepare("SELECT * FROM participants ORDER BY number ASC").all() as Row[];
    return rows.map((row) => ({
      id: String(row.id),
      number: Number(row.number),
      name: String(row.name),
      uniqueId: row.unique_id ? String(row.unique_id) : undefined,
      avatarRemote: row.avatar_remote ? String(row.avatar_remote) : undefined,
      avatarFile: row.avatar_file ? String(row.avatar_file) : undefined,
      source: row.source === "tiktok" ? "tiktok" : "manual",
      active: Number(row.active) === 1,
      excluded: Number(row.excluded) === 1,
      pinned: Number(row.pinned) === 1,
      createdAt: Number(row.created_at),
    }));
  }

  upsertPlayer(player: StoredPlayer) {
    this.db
      .prepare(
        `INSERT INTO participants (id, number, name, unique_id, avatar_remote, avatar_file, source, active, excluded, pinned, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           number = excluded.number, name = excluded.name, unique_id = excluded.unique_id,
           avatar_remote = excluded.avatar_remote, avatar_file = excluded.avatar_file,
           source = excluded.source, active = excluded.active, excluded = excluded.excluded,
           pinned = excluded.pinned`,
      )
      .run(
        player.id,
        player.number,
        player.name,
        player.uniqueId ?? null,
        player.avatarRemote ?? null,
        player.avatarFile ?? null,
        player.source,
        player.active ? 1 : 0,
        player.excluded ? 1 : 0,
        player.pinned ? 1 : 0,
        player.createdAt,
      );
  }

  deletePlayer(id: string) {
    this.db.prepare("DELETE FROM participants WHERE id = ?").run(id);
  }

  deletePlayers(ids: string[]) {
    const stmt = this.db.prepare("DELETE FROM participants WHERE id = ?");
    this.transaction(() => ids.forEach((id) => stmt.run(id)));
  }

  replacePlayers(players: StoredPlayer[]) {
    this.transaction(() => {
      this.db.exec("DELETE FROM participants");
      players.forEach((player) => this.upsertPlayer(player));
    });
  }

  /* ───── السجل ───── */

  loadHistory(limit = 500): HistoryEntry[] {
    const rows = this.db.prepare("SELECT * FROM history ORDER BY at DESC LIMIT ?").all(limit) as Row[];
    return rows.map((row) => ({
      id: String(row.id),
      playerId: String(row.player_id ?? ""),
      playerName: String(row.player_name),
      question: String(row.question),
      category: String(row.category) as HistoryEntry["category"],
      level: (Number(row.level) as HistoryEntry["level"]) || 2,
      round: Number(row.round),
      result: String(row.result) as HistoryEntry["result"],
      penalty: row.penalty ? String(row.penalty) : undefined,
      at: Number(row.at),
    }));
  }

  insertHistory(entry: HistoryEntry) {
    this.db
      .prepare(
        `INSERT OR REPLACE INTO history (id, player_id, player_name, question, category, level, round, result, penalty, at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        entry.id,
        entry.playerId,
        entry.playerName,
        entry.question,
        entry.category,
        entry.level,
        entry.round,
        entry.result,
        entry.penalty ?? null,
        entry.at,
      );
    // نحتفظ بآخر 5000 سجل فقط
    this.db.exec(
      "DELETE FROM history WHERE id NOT IN (SELECT id FROM history ORDER BY at DESC LIMIT 5000)",
    );
  }

  clearHistory() {
    this.db.exec("DELETE FROM history");
  }

  replaceHistory(entries: HistoryEntry[]) {
    this.transaction(() => {
      this.db.exec("DELETE FROM history");
      entries.forEach((entry) => this.insertHistory(entry));
    });
  }

  /* ───── الأسئلة الخاصة ───── */

  loadCustomQuestions(): Question[] {
    const rows = this.db
      .prepare("SELECT * FROM custom_questions ORDER BY created_at DESC")
      .all() as Row[];
    return rows.map((row) => ({
      id: String(row.id),
      text: String(row.text),
      category: String(row.category) as Question["category"],
      level: (Number(row.level) as Question["level"]) || 2,
      source: "custom" as const,
    }));
  }

  upsertCustomQuestion(question: Question, createdAt = Date.now()) {
    this.db
      .prepare(
        `INSERT INTO custom_questions (id, text, category, level, created_at) VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET text = excluded.text, category = excluded.category, level = excluded.level`,
      )
      .run(question.id, question.text, question.category, question.level, createdAt);
  }

  deleteCustomQuestion(id: string) {
    this.db.prepare("DELETE FROM custom_questions WHERE id = ?").run(id);
  }

  replaceCustomQuestions(questions: Question[]) {
    this.transaction(() => {
      this.db.exec("DELETE FROM custom_questions");
      const now = Date.now();
      questions.forEach((question, index) => this.upsertCustomQuestion(question, now - index));
    });
  }

  wipe() {
    this.transaction(() => {
      this.db.exec("DELETE FROM participants; DELETE FROM history; DELETE FROM custom_questions; DELETE FROM kv;");
    });
  }

  private transaction(fn: () => void) {
    this.db.exec("BEGIN");
    try {
      fn();
      this.db.exec("COMMIT");
    } catch (error) {
      this.db.exec("ROLLBACK");
      throw error;
    }
  }

  close() {
    this.db.close();
  }
}
