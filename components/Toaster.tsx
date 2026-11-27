"use client";

import { AnimatePresence, motion } from "framer-motion";
import { CheckCircle2, Info, X, XCircle } from "lucide-react";
import { useGame } from "@/lib/store";

const TONES = {
  success: {
    icon: CheckCircle2,
    ring: "border-emerald-400/30",
    bg: "from-emerald-500/15 to-emerald-500/5",
    color: "text-emerald-300",
  },
  error: {
    icon: XCircle,
    ring: "border-rose-500/30",
    bg: "from-rose-500/15 to-rose-500/5",
    color: "text-rose-300",
  },
  info: {
    icon: Info,
    ring: "border-violet-400/30",
    bg: "from-violet-500/15 to-violet-500/5",
    color: "text-violet-300",
  },
} as const;

export function Toaster() {
  const { toasts, dismissToast } = useGame();

  return (
    <div className="pointer-events-none fixed bottom-[calc(6rem+env(safe-area-inset-bottom))] left-3 right-3 z-[120] mx-auto flex max-w-[420px] flex-col gap-2 sm:left-6 sm:right-auto xl:bottom-6">
      <AnimatePresence initial={false}>
        {toasts.map((toast) => {
          const tone = TONES[toast.tone];
          const Icon = tone.icon;
          return (
            <motion.div
              key={toast.id}
              layout
              initial={{ opacity: 0, y: 24, scale: 0.94 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, x: -30, scale: 0.94 }}
              transition={{ type: "spring", stiffness: 380, damping: 30 }}
              className={`pointer-events-auto flex items-center gap-3 rounded-2xl border ${tone.ring} bg-gradient-to-l ${tone.bg} bg-[#0b0906]/95 px-4 py-3.5 shadow-[0_20px_50px_-20px_rgba(0,0,0,0.9)] backdrop-blur-xl`}
            >
              <Icon className={`h-5 w-5 shrink-0 ${tone.color}`} />
              <p className="flex-1 text-base font-bold text-white">{toast.message}</p>
              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                className="rounded-lg p-2 text-white/50 transition hover:bg-white/5 hover:text-white/80"
                aria-label="إغلاق التنبيه"
              >
                <X className="h-5 w-5" />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
