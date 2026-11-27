"use client";

/**
 * عميل WebSocket مع إعادة اتصال تلقائية وأوامر بنظام طلب/رد (ack).
 * الاتصال دائمًا بنفس الخادم (/ws) — لا مفاتيح ولا أسرار في المتصفح.
 */

export type ConnectionState = "connecting" | "open" | "closed";

export interface ServerMessage {
  type: "hello" | "state" | "event" | "ack" | "pong";
  role?: "admin" | "viewer";
  serverNow?: number;
  channel?: string;
  name?: string;
  data?: unknown;
  id?: string;
  ok?: boolean;
  result?: unknown;
  error?: string;
}

type Listener = (message: ServerMessage) => void;
type StateListener = (state: ConnectionState) => void;

interface Pending {
  resolve: (value: unknown) => void;
  reject: (error: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}

export class CommandFailed extends Error {}

export class RealtimeClient {
  private socket: WebSocket | null = null;
  private listeners = new Set<Listener>();
  private stateListeners = new Set<StateListener>();
  private pending = new Map<string, Pending>();
  private retry = 0;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private heartbeat: ReturnType<typeof setInterval> | null = null;
  private lastMessageAt = 0;
  private closedByUser = false;
  private counter = 0;
  state: ConnectionState = "closed";
  clockOffset = 0;

  connect() {
    if (typeof window === "undefined") return;
    this.closedByUser = false;
    this.open();
  }

  private setState(state: ConnectionState) {
    this.state = state;
    this.stateListeners.forEach((listener) => listener(state));
  }

  private open() {
    if (this.socket && (this.socket.readyState === WebSocket.OPEN || this.socket.readyState === WebSocket.CONNECTING)) {
      return;
    }
    const protocol = window.location.protocol === "https:" ? "wss" : "ws";
    const socket = new WebSocket(`${protocol}://${window.location.host}/ws`);
    this.socket = socket;
    this.setState("connecting");

    socket.onopen = () => {
      this.retry = 0;
      this.lastMessageAt = Date.now();
      this.setState("open");
      if (this.heartbeat) clearInterval(this.heartbeat);
      this.heartbeat = setInterval(() => {
        // إذا لم يصل شيء منذ 45 ثانية نعيد الاتصال
        if (Date.now() - this.lastMessageAt > 45_000) {
          socket.close();
          return;
        }
        this.raw({ type: "ping" });
      }, 15_000);
    };

    socket.onmessage = (event) => {
      this.lastMessageAt = Date.now();
      let message: ServerMessage;
      try {
        message = JSON.parse(String(event.data));
      } catch {
        return;
      }
      if (typeof message.serverNow === "number") {
        this.clockOffset = message.serverNow - Date.now();
      }
      if (message.type === "ack" && message.id) {
        const pending = this.pending.get(message.id);
        if (pending) {
          clearTimeout(pending.timer);
          this.pending.delete(message.id);
          if (message.ok) pending.resolve(message.result);
          else pending.reject(new CommandFailed(message.error || "تعذر تنفيذ الطلب"));
        }
        return;
      }
      this.listeners.forEach((listener) => listener(message));
    };

    socket.onclose = () => {
      if (this.heartbeat) clearInterval(this.heartbeat);
      this.heartbeat = null;
      if (this.socket === socket) this.socket = null;
      this.pending.forEach((pending) => {
        clearTimeout(pending.timer);
        pending.reject(new CommandFailed("انقطع الاتصال بالخادم"));
      });
      this.pending.clear();
      this.setState("closed");
      if (this.closedByUser) return;
      const delay = Math.min(10_000, 600 * 2 ** this.retry) + Math.random() * 400;
      this.retry += 1;
      if (this.retryTimer) clearTimeout(this.retryTimer);
      this.retryTimer = setTimeout(() => this.open(), delay);
    };

    socket.onerror = () => {
      /* onclose سيتكفل بإعادة الاتصال */
    };
  }

  /** إعادة الاتصال فورًا (مثلًا بعد تسجيل الدخول لتغيير الصلاحية) */
  reconnect() {
    this.retry = 0;
    if (this.socket) this.socket.close();
    else this.open();
  }

  close() {
    this.closedByUser = true;
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.socket?.close();
  }

  private raw(message: unknown) {
    if (this.socket?.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify(message));
  }

  command<T = unknown>(name: string, payload?: unknown, timeoutMs = 20_000): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      if (!this.socket || this.socket.readyState !== WebSocket.OPEN) {
        reject(new CommandFailed("لا يوجد اتصال بالخادم — جاري إعادة الاتصال…"));
        return;
      }
      this.counter += 1;
      const id = `c${Date.now().toString(36)}${this.counter}`;
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new CommandFailed("انتهت مهلة الطلب"));
      }, timeoutMs);
      this.pending.set(id, { resolve: resolve as (value: unknown) => void, reject, timer });
      this.raw({ type: "cmd", id, name, payload });
    });
  }

  subscribe(listener: Listener) {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  onState(listener: StateListener) {
    this.stateListeners.add(listener);
    return () => {
      this.stateListeners.delete(listener);
    };
  }

  /** الوقت الحالي بتوقيت الخادم (لمزامنة الدوران بين الشاشات) */
  now() {
    return Date.now() + this.clockOffset;
  }
}

export const realtime = new RealtimeClient();
