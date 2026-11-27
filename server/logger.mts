import { appendFile, mkdir } from "node:fs/promises";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import type { LogLine } from "../lib/types.ts";

type Listener = (line: LogLine) => void;

const RING_SIZE = 300;

/**
 * سجلّ بسيط: يطبع في الطرفية، يكتب في ملف يومي، ويحتفظ بآخر 300 سطر
 * لعرضها في مركز التحكم عبر WebSocket.
 */
class Logger {
  private ring: LogLine[] = [];
  private listeners = new Set<Listener>();
  private dir: string | null = null;
  private queue: Promise<void> = Promise.resolve();

  async init(dataDir: string) {
    this.dir = join(dataDir, "logs");
    await mkdir(this.dir, { recursive: true });
  }

  recent(): LogLine[] {
    return [...this.ring];
  }

  subscribe(listener: Listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  info(scope: string, message: string) {
    this.write("info", scope, message);
  }

  warn(scope: string, message: string) {
    this.write("warn", scope, message);
  }

  error(scope: string, message: string, error?: unknown) {
    const detail = error instanceof Error ? ` — ${error.name}: ${error.message}` : error ? ` — ${String(error)}` : "";
    this.write("error", scope, `${message}${detail}`);
  }

  private write(level: LogLine["level"], scope: string, message: string) {
    const line: LogLine = { id: randomUUID(), level, scope, message, at: Date.now() };
    this.ring.push(line);
    if (this.ring.length > RING_SIZE) this.ring.shift();

    const stamp = new Date(line.at).toISOString();
    const text = `[${stamp}] ${level.toUpperCase().padEnd(5)} [${scope}] ${message}`;
    if (level === "error") console.error(text);
    else if (level === "warn") console.warn(text);
    else console.log(text);

    if (this.dir) {
      const file = join(this.dir, `server-${stamp.slice(0, 10)}.log`);
      this.queue = this.queue.then(() => appendFile(file, `${text}\n`, "utf8")).catch(() => undefined);
    }
    this.listeners.forEach((listener) => {
      try {
        listener(line);
      } catch {
        /* ignore */
      }
    });
  }
}

export const logger = new Logger();
