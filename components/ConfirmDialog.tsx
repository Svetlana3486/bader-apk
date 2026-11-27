"use client";

import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, X } from "lucide-react";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = "تأكيد",
  cancelLabel = "إلغاء",
  tone = "danger",
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: "danger" | "gold";
  onConfirm: () => void;
  onClose: () => void;
}) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (!open) return;
    const handler = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [open, onClose]);

  // نعرض النافذة مباشرة داخل body: العناصر ذات backdrop-filter (البطاقات الزجاجية)
  // تحتجز العناصر fixed بداخلها فتظهر النافذة في مكان خاطئ أو خارج الشاشة
  if (!mounted) return null;

  return createPortal(
    <AnimatePresence>
      {open ? (
        <motion.div
          className="fixed inset-0 z-[130] grid place-items-center bg-black/70 p-4 backdrop-blur-md"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.92, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 10 }}
            transition={{ type: "spring", stiffness: 320, damping: 28 }}
            onClick={(event) => event.stopPropagation()}
            className="stage-card relative w-full max-w-md rounded-3xl p-6"
            role="dialog"
            aria-modal="true"
            aria-label={title}
          >
            <button
              type="button"
              onClick={onClose}
              className="absolute left-4 top-4 rounded-lg p-2 text-white/50 transition hover:bg-white/5 hover:text-white"
              aria-label="إغلاق"
            >
              <X className="h-5 w-5" />
            </button>
            <div
              className={`mb-4 grid h-12 w-12 place-items-center rounded-2xl border ${
                tone === "danger"
                  ? "border-rose-500/30 bg-rose-500/10 text-rose-300"
                  : "border-gold/30 bg-gold/10 text-gold"
              }`}
            >
              <AlertTriangle className="h-6 w-6" />
            </div>
            <h2 className="font-display text-2xl font-bold text-white">{title}</h2>
            {description ? (
              <p className="mt-2 text-base leading-8 text-white/65">{description}</p>
            ) : null}
            <div className="mt-6 flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onConfirm();
                  onClose();
                }}
                className={`btn btn-lg flex-1 ${tone === "danger" ? "btn-crimson" : "btn-gold"}`}
              >
                {confirmLabel}
              </button>
              <button type="button" onClick={onClose} className="btn btn-ghost btn-lg flex-1">
                {cancelLabel}
              </button>
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>,
    document.body,
  );
}
