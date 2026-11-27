export async function fireWinnerConfetti() {
  if (typeof window === "undefined") return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  try {
    const { default: confetti } = await import("canvas-confetti");
    const colors = ["#f6c453", "#ffe6a3", "#d4af37", "#fff8e1", "#b8862b", "#ffffff"];

    confetti({
      particleCount: 150,
      spread: 100,
      startVelocity: 46,
      origin: { y: 0.34 },
      colors,
      scalar: 1.05,
      ticks: 240,
      gravity: 1,
    });

    window.setTimeout(() => {
      confetti({
        particleCount: 70,
        angle: 60,
        spread: 65,
        origin: { x: 0, y: 0.6 },
        colors,
        startVelocity: 55,
      });
      confetti({
        particleCount: 70,
        angle: 120,
        spread: 65,
        origin: { x: 1, y: 0.6 },
        colors,
        startVelocity: 55,
      });
    }, 240);

    window.setTimeout(() => {
      confetti({
        particleCount: 100,
        spread: 140,
        startVelocity: 32,
        origin: { y: 0.18 },
        colors,
        scalar: 0.9,
      });
    }, 620);
  } catch {
    /* تجاهل أي خطأ في الرسم */
  }
}

export async function fireMiniBurst() {
  if (typeof window === "undefined") return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  try {
    const { default: confetti } = await import("canvas-confetti");
    confetti({
      particleCount: 55,
      spread: 80,
      startVelocity: 34,
      origin: { y: 0.7 },
      colors: ["#f6c453", "#d4af37", "#fff1bd", "#ffffff"],
      scalar: 0.85,
    });
  } catch {
    /* تجاهل */
  }
}
