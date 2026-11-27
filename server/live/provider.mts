import { EventEmitter } from "node:events";

/**
 * واجهة موفّر الاتصال بالبث المباشر.
 * أي موفّر جديد (مثلاً WebSocket API رسمي أو Euler Stream مدفوع) يكفي أن يطبّق هذه الواجهة
 * ثم يُسجَّل في live/manager.mts — بدون تعديل بقية النظام.
 */

export interface LiveUser {
  uniqueId: string;
  nickname: string;
  userId?: string;
  avatarUrl?: string;
}

export interface LiveCommentEvent {
  user: LiveUser;
  comment: string;
  at: number;
}

export interface LiveConnectInfo {
  roomId: string | null;
  title?: string | null;
  viewerCount?: number | null;
}

export interface LiveProviderEvents {
  comment: [LiveCommentEvent];
  viewers: [number];
  like: [{ user: LiveUser; count: number }];
  gift: [{ user: LiveUser; diamonds: number; count: number; name: string }];
  share: [{ user: LiveUser }];
  follow: [{ user: LiveUser }];
  /** انقطاع غير مقصود — المدير سيحاول إعادة الاتصال */
  disconnected: [{ reason: string }];
  /** انتهى البث من طرف صاحب الحساب */
  streamEnd: [];
  warning: [{ message: string }];
}

export abstract class LiveProvider extends EventEmitter<LiveProviderEvents> {
  abstract readonly name: string;
  abstract readonly simulated: boolean;
  abstract connect(username: string): Promise<LiveConnectInfo>;
  abstract disconnect(): Promise<void>;
}

export class LiveConnectError extends Error {
  readonly code: string;
  readonly retryable: boolean;

  constructor(code: string, message: string, retryable: boolean) {
    super(message);
    this.code = code;
    this.retryable = retryable;
  }
}
