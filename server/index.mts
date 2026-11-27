/**
 * خادم تحديات بدر: Next.js + WebSocket + TikTok LIVE في عملية واحدة.
 *
 *   npm run dev    → وضع التطوير
 *   npm run build && npm start → وضع الإنتاج
 */
import { EventEmitter } from "node:events";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { networkInterfaces } from "node:os";
import { resolve } from "node:path";
import { existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import next from "next";
import nextEnv from "@next/env";
import { WebSocketServer, type WebSocket } from "ws";
import type { LiveComment, LiveEngagement, LiveStatus, LogLine } from "../lib/types.ts";
import {
  clearFailedLogins,
  clearSessionCookie,
  createSessionToken,
  initAuth,
  isAuthenticated,
  loginRateLimited,
  recordFailedLogin,
  sameOrigin,
  sessionCookie,
  verifyPassword,
} from "./auth.mts";
import { cacheAvatar, fallbackAvatarSvg, initAvatars, readCachedAvatar, rememberedAvatar } from "./avatars.mts";
import { Database } from "./db.mts";
import { CommandError, Game, type Channel } from "./game.mts";
import { LiveManager } from "./live/manager.mts";
import { Leaderboard } from "./leaderboard.mts";
import { MusicBot } from "./music.mts";
import { MiniGames } from "./minigames.mts";
import { LiveConnectError } from "./live/provider.mts";
import { logger } from "./logger.mts";

const root = resolve(import.meta.dirname, "..");
const dev = !process.argv.includes("--production") && process.env.NODE_ENV !== "production";
if (!dev) (process.env as Record<string, string>).NODE_ENV = "production";
nextEnv.loadEnvConfig(root, dev);

const port = Number(process.env.PORT || 3000);
const host = process.env.HOST || "0.0.0.0";
const dataDir = resolve(root, process.env.DATA_DIR || "data");
const secureCookies = process.env.SECURE_COOKIES === "true";

await logger.init(dataDir);
await initAvatars(dataDir);
initAuth(dataDir);

/* ───────── الحالة + WebSocket ───────── */

type Role = "admin" | "viewer";
interface Client {
  socket: WebSocket;
  role: Role;
  alive: boolean;
  budget: number;
}
const clients = new Set<Client>();

function send(client: Client, message: unknown) {
  if (client.socket.readyState !== client.socket.OPEN) return;
  try {
    client.socket.send(JSON.stringify(message));
  } catch (error) {
    logger.warn("ws", `تعذر الإرسال: ${error instanceof Error ? error.message : String(error)}`);
  }
}

function broadcast(message: unknown, audience: "all" | "admin" = "all") {
  const payload = JSON.stringify(message);
  clients.forEach((client) => {
    if (audience === "admin" && client.role !== "admin") return;
    if (client.socket.readyState === client.socket.OPEN) client.socket.send(payload);
  });
}

const db = new Database(dataDir);

function channelData(channel: Channel, role: Role): unknown {
  switch (channel) {
    case "game":
      return game.gameSlice();
    case "history":
      return game.history;
    case "bank":
      return game.bankSlice(role === "admin");
    case "config":
      return game.configSlice();
    case "stage":
      return game.stage;
  }
}

const game: Game = new Game(
  db,
  (channels) => {
    channels.forEach((channel) => {
      if (channel === "history") {
        broadcast({ type: "state", channel, data: channelData(channel, "admin") }, "admin");
        return;
      }
      if (channel === "bank") {
        const adminPayload = JSON.stringify({ type: "state", channel, data: channelData(channel, "admin") });
        const viewerPayload = JSON.stringify({ type: "state", channel, data: channelData(channel, "viewer") });
        clients.forEach((client) => {
          if (client.socket.readyState === client.socket.OPEN) {
            client.socket.send(client.role === "admin" ? adminPayload : viewerPayload);
          }
        });
        return;
      }
      broadcast({ type: "state", channel, data: channelData(channel, "viewer") });
    });
  },
  (name, data, audience) => broadcast({ type: "event", name, data }, audience),
);

const leaderboard = new Leaderboard(db, () =>
  broadcast({ type: "state", channel: "leaderboard", data: leaderboard.state() }),
);

const music = new MusicBot(
  db,
  () => broadcast({ type: "state", channel: "music", data: music.state() }),
  (name, data, audience) => broadcast({ type: "event", name, data }, audience),
  (uniqueId) => game.players.some((player) => player.uniqueId?.toLowerCase() === uniqueId.toLowerCase()),
);

const minigames = new MiniGames(db, () =>
  broadcast({ type: "state", channel: "minigames", data: minigames.snapshot() }),
);

/* ───── جسر التعليقات لصفحات خارجية على نفس الجهاز (مثل روليت Netlify) ───── */
const bridgeClients = new Set<ServerResponse>();

function isLoopback(req: IncomingMessage): boolean {
  const ip = req.socket.remoteAddress ?? "";
  return ip === "127.0.0.1" || ip === "::1" || ip === "::ffff:127.0.0.1";
}

/** المصادر المسموح لها: صفحات Netlify، صفحات هذا الجهاز، أو ملف مفتوح محليًا */
function bridgeOriginAllowed(origin: string | undefined): boolean {
  if (!origin || origin === "null") return true;
  try {
    const { hostname } = new URL(origin);
    return hostname.endsWith(".netlify.app") || hostname === "localhost" || hostname === "127.0.0.1";
  } catch {
    return false;
  }
}

function bridgeSend(event: string, data: unknown) {
  if (!bridgeClients.size) return;
  const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  bridgeClients.forEach((res) => res.write(payload));
}

const bridgeStatus = () => ({ status: live.status.status, username: live.status.username, error: live.status.error });

const live = new LiveManager(
  game,
  leaderboard,
  music,
  (status: LiveStatus) => {
    broadcast({ type: "state", channel: "live", data: status });
    bridgeSend("status", { status: status.status, username: status.username, error: status.error });
  },
  (comment: LiveComment) => {
    broadcast({ type: "event", name: "comment", data: comment }, "admin");
    bridgeSend("comment", { uniqueId: comment.uniqueId, nickname: comment.nickname, avatar: comment.avatar, comment: comment.comment });
  },
  (engagement: LiveEngagement) => broadcast({ type: "event", name: "engage", data: engagement }, "admin"),
);

logger.subscribe((line: LogLine) => broadcast({ type: "event", name: "log", data: line }, "admin"));

function snapshot(client: Client) {
  send(client, { type: "hello", role: client.role, serverNow: Date.now() });
  const channels: Channel[] = ["game", "bank", "config", "stage"];
  if (client.role === "admin") channels.push("history");
  channels.forEach((channel) => send(client, { type: "state", channel, data: channelData(channel, client.role) }));
  send(client, { type: "state", channel: "live", data: live.status });
  send(client, { type: "state", channel: "leaderboard", data: leaderboard.state() });
  send(client, { type: "state", channel: "music", data: music.state() });
  send(client, { type: "state", channel: "minigames", data: minigames.snapshot() });
  if (client.role === "admin") {
    send(client, { type: "event", name: "commentsInit", data: live.recentComments() });
    send(client, { type: "event", name: "logsInit", data: logger.recent() });
  }
}

async function runCommand(name: string, payload: unknown): Promise<unknown> {
  const body = (typeof payload === "object" && payload !== null ? payload : {}) as Record<string, unknown>;
  switch (name) {
    case "live.connect":
      return live.connect(String(body.url ?? ""), body.simulate === true);
    case "live.disconnect":
      return live.disconnect();
    case "live.testEngage":
      live.injectTestEngage(
        body.kind === "gift" ? "gift" : "like",
        String(body.nickname ?? "").slice(0, 40),
        String(body.uniqueId ?? "").slice(0, 40),
        Math.max(1, Math.min(10000, Number(body.amount) || 1)),
      );
      return { ok: true };
    case "live.testComment":
      live.injectTestComment(
        String(body.nickname ?? "").slice(0, 40),
        String(body.uniqueId ?? "").slice(0, 40),
        String(body.comment ?? "").slice(0, 200),
      );
      return { ok: true };
    case "data.export":
      return game.exportDoc();
    case "leaderboard.reset":
      leaderboard.reset();
      return { ok: true };
    default:
      if (name.startsWith("music.")) return music.handle(name, body);
      if (name.startsWith("games.")) return minigames.handle(name, body);
      return game.handle(name, payload);
  }
}

const wss = new WebSocketServer({ noServer: true, maxPayload: 2 * 1024 * 1024 });

wss.on("connection", (socket: WebSocket, req: IncomingMessage) => {
  const role: Role = isAuthenticated(req) ? "admin" : "viewer";
  const client: Client = { socket, role, alive: true, budget: 40 };
  clients.add(client);
  logger.info("ws", `اتصال ${role === "admin" ? "إدارة" : "مشاهد"} جديد (${clients.size} متصل)`);
  snapshot(client);

  socket.on("pong", () => {
    client.alive = true;
  });

  socket.on("message", async (raw) => {
    let message: { type?: string; id?: string; name?: string; payload?: unknown };
    try {
      message = JSON.parse(String(raw));
    } catch {
      return;
    }
    if (message.type === "ping") {
      send(client, { type: "pong", serverNow: Date.now() });
      return;
    }
    if (message.type !== "cmd" || typeof message.name !== "string") return;
    const id = typeof message.id === "string" ? message.id.slice(0, 64) : "";

    if (client.role !== "admin") {
      send(client, { type: "ack", id, ok: false, error: "هذا الإجراء يتطلب تسجيل الدخول إلى لوحة الإدارة" });
      return;
    }
    if (client.budget <= 0) {
      send(client, { type: "ack", id, ok: false, error: "طلبات كثيرة جدًا — انتظر لحظة" });
      return;
    }
    client.budget -= 1;

    try {
      const result = await runCommand(message.name, message.payload);
      send(client, { type: "ack", id, ok: true, result });
    } catch (error) {
      const known = error instanceof CommandError || error instanceof LiveConnectError;
      if (!known) logger.error("cmd", `فشل الأمر ${message.name}`, error);
      send(client, {
        type: "ack",
        id,
        ok: false,
        error: known ? (error as Error).message : "حدث خطأ غير متوقع في الخادم",
      });
    }
  });

  socket.on("close", () => {
    clients.delete(client);
  });
  socket.on("error", (error) => logger.warn("ws", `خطأ في اتصال: ${error.message}`));
});

// نبض لاكتشاف الاتصالات الميتة + إعادة تعبئة رصيد الأوامر
setInterval(() => {
  clients.forEach((client) => {
    if (!client.alive) {
      client.socket.terminate();
      clients.delete(client);
      return;
    }
    client.alive = false;
    try {
      client.socket.ping();
    } catch {
      /* ignore */
    }
  });
}, 20_000);
setInterval(() => {
  clients.forEach((client) => {
    client.budget = Math.min(40, client.budget + 20);
  });
}, 1000);

/* ───────── HTTP ───────── */

function json(res: ServerResponse, status: number, body: unknown, headers: Record<string, string> = {}) {
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    ...headers,
  });
  res.end(JSON.stringify(body));
}

async function readBody(req: IncomingMessage, limit = 64 * 1024): Promise<string> {
  let size = 0;
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size > limit) throw new Error("الطلب كبير جدًا");
    chunks.push(chunk as Buffer);
  }
  return Buffer.concat(chunks).toString("utf8");
}

function clientIp(req: IncomingMessage): string {
  return req.socket.remoteAddress ?? "unknown";
}

function csvCell(value: unknown): string {
  let text = String(value ?? "");
  // منع حقن الصيغ في Excel
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

const PUBLIC_PAGES = new Set(["/broadcast", "/login"]);

function isPublicPath(pathname: string): boolean {
  if (PUBLIC_PAGES.has(pathname)) return true;
  if (pathname.startsWith("/_next/") || pathname.startsWith("/__next")) return true;
  if (pathname.startsWith("/api/avatar/") || pathname.startsWith("/api/auth/") || pathname === "/api/health" || pathname.startsWith("/api/vip/banner/")) {
    return true;
  }
  // ملفات ثابتة من public/
  return /\.[a-z0-9]{2,5}$/i.test(pathname);
}

function isHttpsRequest(req: IncomingMessage): boolean {
  return secureCookies || String(req.headers["x-forwarded-proto"] ?? "").split(",")[0].trim() === "https";
}

async function handleApi(req: IncomingMessage, res: ServerResponse, url: URL): Promise<boolean> {
  const { pathname } = url;

  if (pathname === "/api/health") {
    json(res, 200, { ok: true, live: live.status.status, clients: clients.size });
    return true;
  }

  if (pathname === "/api/auth/login" && req.method === "POST") {
    if (!sameOrigin(req)) return json(res, 403, { ok: false, error: "طلب غير مسموح" }), true;
    const ip = clientIp(req);
    if (loginRateLimited(ip)) {
      json(res, 429, { ok: false, error: "محاولات كثيرة — حاول بعد 10 دقائق" });
      return true;
    }
    let password = "";
    try {
      password = String(JSON.parse(await readBody(req, 4096)).password ?? "");
    } catch {
      json(res, 400, { ok: false, error: "طلب غير صالح" });
      return true;
    }
    if (!verifyPassword(password)) {
      recordFailedLogin(ip);
      logger.warn("auth", `محاولة دخول خاطئة من ${ip}`);
      json(res, 401, { ok: false, error: "كلمة المرور غير صحيحة" });
      return true;
    }
    clearFailedLogins(ip);
    const { token, maxAge } = createSessionToken();
    logger.info("auth", `تسجيل دخول للوحة الإدارة من ${ip}`);
    json(res, 200, { ok: true }, { "set-cookie": sessionCookie(token, maxAge, isHttpsRequest(req)) });
    return true;
  }

  if (pathname === "/api/auth/logout" && req.method === "POST") {
    json(res, 200, { ok: true }, { "set-cookie": clearSessionCookie(isHttpsRequest(req)) });
    return true;
  }

  if (pathname === "/api/auth/me") {
    json(res, 200, { authenticated: isAuthenticated(req) });
    return true;
  }

  /* ───── بنر أعضاء VIP: /api/vip/banner/<id> ───── */
  if (pathname.startsWith("/api/vip/banner/")) {
    const id = decodeURIComponent(pathname.slice("/api/vip/banner/".length));
    if (!/^[a-z0-9._-]{1,60}$/i.test(id)) return json(res, 400, { ok: false, error: "معرّف غير صحيح" }), true;
    const dir = resolve(dataDir, "vip");
    const types: Record<string, string> = { png: "image/png", jpg: "image/jpeg", webp: "image/webp", gif: "image/gif" };
    const current = Object.keys(types).map((ext) => resolve(dir, `${id}.${ext}`)).find((file) => existsSync(file));
    if (req.method === "GET" || req.method === "HEAD") {
      if (!current) {
        res.writeHead(404, { "cache-control": "no-cache" });
        res.end();
        return true;
      }
      const ext = current.split(".").pop() ?? "png";
      res.writeHead(200, { "content-type": types[ext], "cache-control": "public, max-age=31536000, immutable", "x-content-type-options": "nosniff" });
      res.end(req.method === "HEAD" ? undefined : readFileSync(current));
      return true;
    }
    if (!isAuthenticated(req)) return json(res, 401, { ok: false, error: "يتطلب تسجيل الدخول" }), true;
    if (!sameOrigin(req)) return json(res, 403, { ok: false, error: "طلب غير مسموح" }), true;
    if (!game.vips.some((vip) => vip.id === id)) return json(res, 404, { ok: false, error: "العضو غير موجود" }), true;
    if (req.method === "DELETE") {
      if (current) unlinkSync(current);
      game.handle("vips.bannerVersion", { id, version: 0 });
      json(res, 200, { ok: true });
      return true;
    }
    if (req.method === "POST") {
      const type = String(req.headers["content-type"] ?? "").split(";")[0].trim();
      const ext = Object.keys(types).find((key) => types[key] === type);
      if (!ext) return json(res, 400, { ok: false, error: "الصورة لازم تكون PNG أو JPG أو WebP أو GIF" }), true;
      const chunks: Buffer[] = [];
      let size = 0;
      for await (const chunk of req) {
        size += (chunk as Buffer).length;
        if (size > 4 * 1024 * 1024) return json(res, 413, { ok: false, error: "الصورة كبيرة — الحد 4 ميقا" }), true;
        chunks.push(chunk as Buffer);
      }
      mkdirSync(dir, { recursive: true });
      if (current) unlinkSync(current);
      writeFileSync(resolve(dir, `${id}.${ext}`), Buffer.concat(chunks));
      game.handle("vips.bannerVersion", { id, version: Date.now() });
      logger.info("vip", `تم تحديث بنر ${id} (${Math.round(size / 1024)} ك.ب)`);
      json(res, 200, { ok: true });
      return true;
    }
    return json(res, 405, { ok: false, error: "طريقة غير مدعومة" }), true;
  }

  if (pathname.startsWith("/api/avatar/")) {
    let id = decodeURIComponent(pathname.slice("/api/avatar/".length)).slice(0, 120);
    let cached: Awaited<ReturnType<typeof readCachedAvatar>> = null;
    let name = "؟";
    if (id.startsWith("u/")) {
      // صورة معلّق (غير مسجّل بالضرورة) — تُجلب عند الطلب من نطاقات TikTok المسموحة فقط
      const uniqueId = id.slice(2);
      const registered = game.players.find((p) => p.uniqueId?.toLowerCase() === uniqueId.toLowerCase());
      const remote = registered?.avatarRemote ?? rememberedAvatar(uniqueId);
      const file = registered?.avatarFile ?? (remote ? await cacheAvatar(remote) : null);
      cached = file ? await readCachedAvatar(file) : null;
      name = registered?.name ?? uniqueId;
      id = uniqueId;
    } else {
      const player = game.findPlayer(id);
      if (!player?.avatarFile && player?.avatarRemote) {
        const file = await cacheAvatar(player.avatarRemote);
        if (file) player.avatarFile = file;
      }
      cached = player?.avatarFile ? await readCachedAvatar(player.avatarFile) : null;
      name = player?.name ?? "؟";
    }
    if (cached) {
      res.writeHead(200, {
        "content-type": cached.type,
        "cache-control": "public, max-age=86400, immutable",
        "x-content-type-options": "nosniff",
        "content-security-policy": "default-src 'none'",
      });
      res.end(cached.data);
    } else {
      res.writeHead(200, {
        "content-type": "image/svg+xml; charset=utf-8",
        "cache-control": "public, max-age=300",
        "x-content-type-options": "nosniff",
        "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'",
      });
      res.end(fallbackAvatarSvg(id, name));
    }
    return true;
  }

  if (pathname.startsWith("/api/bridge/")) {
    const origin = req.headers.origin;
    if (!bridgeOriginAllowed(origin)) return json(res, 403, { ok: false, error: "مصدر غير مسموح" }), true;
    res.setHeader("access-control-allow-origin", origin && origin !== "null" ? origin : "*");
    res.setHeader("access-control-allow-private-network", "true");
    res.setHeader("access-control-allow-methods", "GET, POST, OPTIONS");
    res.setHeader("access-control-allow-headers", "content-type");
    res.setHeader("vary", "origin");
    if (req.method === "OPTIONS") {
      res.writeHead(204);
      res.end();
      return true;
    }
    // الجسر يشتغل من نفس الكمبيوتر فقط (الأجهزة الثانية في الشبكة ما توصله)
    if (!isLoopback(req)) return json(res, 403, { ok: false, error: "الجسر متاح من نفس الجهاز فقط" }), true;
    if (pathname === "/api/bridge/events") {
      res.writeHead(200, { "content-type": "text/event-stream; charset=utf-8", "cache-control": "no-store", connection: "keep-alive" });
      res.write(`retry: 3000\n\nevent: status\ndata: ${JSON.stringify(bridgeStatus())}\n\n`);
      bridgeClients.add(res);
      const ping = setInterval(() => res.write(": ping\n\n"), 15_000);
      req.on("close", () => {
        clearInterval(ping);
        bridgeClients.delete(res);
      });
      return true;
    }
    if (pathname === "/api/bridge/connect" && req.method === "POST") {
      const username = (url.searchParams.get("u") ?? "").replace(/^@/, "").trim();
      if (!/^[A-Za-z0-9._]{1,40}$/.test(username)) return json(res, 400, { ok: false, error: "اسم حساب غير صحيح" }), true;
      try {
        await live.connect(`https://www.tiktok.com/@${username}/live`, false);
        json(res, 200, { ok: true });
      } catch (error) {
        json(res, 400, { ok: false, error: error instanceof Error ? error.message : "تعذر الاتصال" });
      }
      return true;
    }
    return json(res, 404, { ok: false, error: "غير موجود" }), true;
  }

  if (!pathname.startsWith("/api/")) return false;

  // كل ما تبقى من /api يتطلب صلاحية الإدارة
  if (!isAuthenticated(req)) {
    json(res, 401, { ok: false, error: "يتطلب تسجيل الدخول" });
    return true;
  }

  if (pathname === "/api/participants/export") {
    const format = url.searchParams.get("format") === "json" ? "json" : "csv";
    const date = new Date().toISOString().slice(0, 10);
    const players = game.gameSlice().players;
    if (format === "json") {
      res.writeHead(200, {
        "content-type": "application/json; charset=utf-8",
        "content-disposition": `attachment; filename="participants-${date}.json"`,
      });
      res.end(JSON.stringify(players, null, 2));
    } else {
      const selected = new Set(game.roundState.selectedThisRound);
      const header = ["الرقم", "الاسم", "اسم المستخدم", "المصدر", "الحالة", "مثبّت", "وقت التسجيل"];
      const rows = players.map((player) =>
        [
          player.number,
          player.name,
          player.uniqueId ? `@${player.uniqueId}` : "",
          player.source === "tiktok" ? "TikTok" : "يدوي",
          player.excluded ? "مستبعد" : selected.has(player.id) ? "لعب دوره" : "جاهز",
          player.pinned ? "نعم" : "لا",
          new Date(player.createdAt).toISOString(),
        ]
          .map(csvCell)
          .join(","),
      );
      res.writeHead(200, {
        "content-type": "text/csv; charset=utf-8",
        "content-disposition": `attachment; filename="participants-${date}.csv"`,
      });
      res.end(`﻿${[header.map(csvCell).join(","), ...rows].join("\r\n")}`);
    }
    return true;
  }

  if (pathname === "/api/data/export") {
    const date = new Date().toISOString().slice(0, 10);
    res.writeHead(200, {
      "content-type": "application/json; charset=utf-8",
      "content-disposition": `attachment; filename="bader-challenges-backup-${date}.json"`,
    });
    res.end(JSON.stringify(game.exportDoc(), null, 2));
    return true;
  }

  json(res, 404, { ok: false, error: "غير موجود" });
  return true;
}

const nextUpgradeTarget = new EventEmitter();
const app = next({
  dev,
  dir: root,
  hostname: host === "0.0.0.0" ? "localhost" : host,
  port,
  // نمرر عنصرًا وهميًا حتى لا يلتقط Next كل طلبات upgrade — نوجهها نحن يدويًا
  httpServer: nextUpgradeTarget as never,
});
await app.prepare();
const handle = app.getRequestHandler();

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? "/", "http://localhost");
    res.setHeader("referrer-policy", "same-origin");

    if (await handleApi(req, res, url)) return;

    if (!isPublicPath(url.pathname) && !isAuthenticated(req)) {
      const accept = String(req.headers.accept ?? "");
      if (req.method === "GET" && accept.includes("text/html")) {
        const nextPath = encodeURIComponent(url.pathname + url.search);
        res.writeHead(302, { location: `/login?next=${nextPath}`, "cache-control": "no-store" });
        res.end();
        return;
      }
      res.writeHead(401, { "content-type": "text/plain; charset=utf-8" });
      res.end("Unauthorized");
      return;
    }

    await handle(req, res);
  } catch (error) {
    logger.error("http", "خطأ في معالجة الطلب", error);
    if (!res.headersSent) {
      res.writeHead(500, { "content-type": "text/plain; charset=utf-8" });
    }
    res.end("Internal Server Error");
  }
});

server.on("upgrade", (req, socket, head) => {
  const pathname = new URL(req.url ?? "/", "http://localhost").pathname;
  if (pathname === "/ws") {
    if (!sameOrigin(req)) {
      socket.write("HTTP/1.1 403 Forbidden\r\n\r\n");
      socket.destroy();
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => wss.emit("connection", ws, req));
    return;
  }
  // Next يسجّل مستمع upgrade (HMR وغيره) على العنصر الوهمي — نمرّر له الطلب
  if (nextUpgradeTarget.listenerCount("upgrade") > 0) {
    nextUpgradeTarget.emit("upgrade", req, socket, head);
  } else {
    socket.destroy();
  }
});

{
  // نطابق صور البنر مع الأعضاء (وننقل البنر القديم لمحمد الابرزي)
  const dir = resolve(dataDir, "vip");
  for (const ext of ["png", "jpg", "webp", "gif"]) {
    const old = resolve(dir, `banner.${ext}`);
    if (existsSync(old) && game.vips.some((vip) => vip.id === "pwrd")) {
      writeFileSync(resolve(dir, `pwrd.${ext}`), readFileSync(old));
      unlinkSync(old);
    }
  }
  for (const vip of game.vips) {
    const file = ["png", "jpg", "webp", "gif"].map((ext) => resolve(dir, `${vip.id}.${ext}`)).find((item) => existsSync(item));
    if (!file && vip.bannerVersion) game.handle("vips.bannerVersion", { id: vip.id, version: 0 });
    if (file && !vip.bannerVersion) game.handle("vips.bannerVersion", { id: vip.id, version: Date.now() });
  }
}

server.listen(port, host, () => {
  const urls = [`http://localhost:${port}`];
  if (host === "0.0.0.0") {
    Object.values(networkInterfaces())
      .flat()
      .forEach((iface) => {
        if (iface && iface.family === "IPv4" && !iface.internal) urls.push(`http://${iface.address}:${port}`);
      });
  }
  logger.info("server", `تحديات بدر تعمل (${dev ? "تطوير" : "إنتاج"}) على: ${urls.join("  |  ")}`);
  logger.info("server", `وضع البث للمشاهدين: ${urls[0]}/broadcast`);
});

async function shutdown(signal: string) {
  logger.info("server", `إيقاف الخادم (${signal})…`);
  try {
    await live.disconnect();
  } catch {
    /* ignore */
  }
  game.dispose();
  music.dispose();
  minigames.dispose();
  clients.forEach((client) => client.socket.close(1001, "server shutdown"));
  server.close();
  db.close();
  process.exit(0);
}
process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));
process.on("unhandledRejection", (error) => logger.error("process", "Promise غير معالج", error));
