import { LiveProvider, type LiveConnectInfo } from "./provider.mts";

/**
 * موفّر محاكاة لاختبار النظام بدون بث حقيقي.
 * يولّد تعليقات وهمية — بعضها يحتوي على كلمة التسجيل — من حسابات تجريبية.
 * يظهر بوضوح في الواجهة كوضع محاكاة.
 */

const FIRST = [
  "محمد", "سارة", "عبدالله", "نورة", "فهد", "ريم", "خالد", "لمى", "سلطان", "جود",
  "تركي", "هيا", "ناصر", "دانة", "يوسف", "شهد", "عمر", "غلا", "بندر", "رهف",
  "ماجد", "لين", "سعود", "أروى", "راكان", "مها", "زياد", "وعد", "مشعل", "جنى",
];
const SUFFIX = ["", " ✨", " 🔥", " 👑", " 🎮", " 💜", "", ""];
const CHATTER = [
  "السلام عليكم", "هلا والله", "وش التحدي اليوم؟", "😂😂😂", "يا حلو البث",
  "بدر أسطورة", "متى العجلة؟", "🔥🔥", "حماس", "أبي أشارك", "مين الفايز؟", "❤️❤️",
];

export class SimulatorProvider extends LiveProvider {
  readonly name = "simulator";
  readonly simulated = true;
  private timer: ReturnType<typeof setInterval> | null = null;
  private counter = 0;
  private keyword: () => string;

  constructor(keyword: () => string) {
    super();
    this.keyword = keyword;
  }

  async connect(username: string): Promise<LiveConnectInfo> {
    await this.disconnect();
    await new Promise((resolve) => setTimeout(resolve, 600));
    this.timer = setInterval(() => this.tick(), 900);
    this.emit("viewers", 120 + Math.floor(Math.random() * 300));
    return { roomId: `sim-${username}`, title: "بث تجريبي", viewerCount: null };
  }

  private tick() {
    const burst = 1 + Math.floor(Math.random() * 3);
    for (let i = 0; i < burst; i += 1) this.emitRandom();
    if (Math.random() < 0.15) this.emit("viewers", 100 + Math.floor(Math.random() * 400));
    // لايكات وهدايا تجريبية للوحة المتصدرين
    const index = Math.floor(Math.random() * 400);
    const first = FIRST[index % FIRST.length];
    const user = { uniqueId: `demo_${first.length}${index}`, nickname: `${first}${SUFFIX[index % SUFFIX.length]}` };
    if (Math.random() < 0.6) this.emit("like", { user, count: 1 + Math.floor(Math.random() * 15) });
    if (Math.random() < 0.08) this.emit("gift", { user, diamonds: [1, 5, 10, 99][Math.floor(Math.random() * 4)], count: 1, name: "وردة" });
    if (Math.random() < 0.05) this.emit("share", { user });
  }

  private emitRandom() {
    this.counter += 1;
    const index = Math.floor(Math.random() * 400);
    const first = FIRST[index % FIRST.length];
    const nickname = `${first}${SUFFIX[index % SUFFIX.length]}`;
    const uniqueId = `demo_${first.length}${index}`;
    const wantsIn = Math.random() < 0.45;
    const comment = wantsIn
      ? Math.random() < 0.5
        ? this.keyword()
        : `${this.keyword()} 🙋`
      : CHATTER[Math.floor(Math.random() * CHATTER.length)];
    this.emit("comment", {
      user: { uniqueId, nickname, userId: `sim-${index}` },
      comment,
      at: Date.now(),
    });
  }

  /** حقن تعليق يدوي (زر «تعليق تجريبي» في مركز التحكم) */
  inject(nickname: string, uniqueId: string, comment: string) {
    this.emit("comment", { user: { uniqueId, nickname }, comment, at: Date.now() });
  }

  async disconnect(): Promise<void> {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }
}
