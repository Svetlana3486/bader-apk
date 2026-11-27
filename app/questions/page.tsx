"use client";

import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArchiveRestore,
  BookOpen,
  Filter,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { BUILTIN_QUESTIONS } from "@/lib/questions";
import { CATEGORIES, getCategory, LEVELS } from "@/lib/categories";
import { sound } from "@/lib/sound";
import { useGame } from "@/lib/store";
import type { BoldnessLevel, CategoryId, Question } from "@/lib/types";
import { cn } from "@/lib/utils";

const PAGE_SIZE = 30;

type LevelFilter = "all" | BoldnessLevel;
type SourceFilter = "all" | "builtin" | "custom";

interface FormState {
  text: string;
  category: CategoryId;
  level: BoldnessLevel;
}

const EMPTY_FORM: FormState = { text: "", category: "love", level: 2 };

export default function QuestionsPage() {
  const {
    state,
    resolvedQuestions,
    addQuestion,
    updateQuestion,
    deleteQuestion,
    restoreQuestion,
    resetQuestionBank,
    toast,
  } = useGame();

  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<CategoryId | "all">("all");
  const [levelFilter, setLevelFilter] = useState<LevelFilter>("all");
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>("all");
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [modalOpen, setModalOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<Question | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [deleteTarget, setDeleteTarget] = useState<Question | null>(null);
  const [confirmResetBank, setConfirmResetBank] = useState(false);
  const [showHidden, setShowHidden] = useState(false);

  const hiddenQuestions = useMemo(
    () =>
      state.hiddenQuestions
        .map((id) => BUILTIN_QUESTIONS.find((question) => question.id === id))
        .filter((question): question is Question => Boolean(question)),
    [state.hiddenQuestions],
  );

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return resolvedQuestions.filter((question) => {
      if (categoryFilter !== "all" && question.category !== categoryFilter) return false;
      if (levelFilter !== "all" && question.level !== levelFilter) return false;
      if (sourceFilter !== "all" && question.source !== sourceFilter) return false;
      if (term && !question.text.toLowerCase().includes(term)) return false;
      return true;
    });
  }, [resolvedQuestions, search, categoryFilter, levelFilter, sourceFilter]);

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [search, categoryFilter, levelFilter, sourceFilter]);

  useEffect(() => {
    if (!modalOpen) return;
    const handler = (event: KeyboardEvent) => {
      if (event.key === "Escape") setModalOpen(false);
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [modalOpen]);

  const openAdd = () => {
    setEditTarget(null);
    setForm({ ...EMPTY_FORM, category: categoryFilter === "all" ? "love" : categoryFilter });
    setModalOpen(true);
    sound.click();
  };

  const openEdit = (question: Question) => {
    setEditTarget(question);
    setForm({ text: question.text, category: question.category, level: question.level });
    setModalOpen(true);
    sound.click();
  };

  const submitForm = () => {
    const text = form.text.trim();
    if (text.length < 4) {
      sound.error();
      toast("اكتب سؤالًا أطول قليلًا (4 أحرف على الأقل)", "error");
      return;
    }
    if (editTarget) {
      updateQuestion(editTarget.id, { ...form, text });
      toast("تم تحديث السؤال بنجاح");
    } else {
      addQuestion({ ...form, text });
      toast("تمت إضافة السؤال إلى المكتبة");
    }
    sound.success();
    setModalOpen(false);
  };

  const activeFilters =
    (search ? 1 : 0) +
    (categoryFilter !== "all" ? 1 : 0) +
    (levelFilter !== "all" ? 1 : 0) +
    (sourceFilter !== "all" ? 1 : 0);

  const resetFilters = () => {
    setSearch("");
    setCategoryFilter("all");
    setLevelFilter("all");
    setSourceFilter("all");
    sound.click();
  };

  return (
    <div className="mx-auto w-full max-w-[1360px] px-4 pb-8 pt-8 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-violet-400/20 bg-violet-500/[0.08] px-3 py-1 text-sm font-bold tracking-widest text-violet-300">
            <BookOpen className="h-4 w-4" />
            مكتبة التحديات
          </div>
          <h1 className="font-display mt-3 text-3xl font-bold text-white sm:text-4xl">بنك الأسئلة</h1>
          <p className="mt-1.5 max-w-xl text-base leading-6 text-white/40">
            أضف أسئلتك الخاصة، عدّل أي سؤال، واختر مستوى الجرأة. كل التغييرات تُحفظ على جهازك.
          </p>
        </div>
        <button type="button" onClick={openAdd} className="btn btn-gold">
          <Plus className="h-4 w-4" />
          سؤال جديد
        </button>
      </div>

      <div className="mt-6 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {[
          { label: "إجمالي الأسئلة", value: resolvedQuestions.length, color: "text-gold" },
          { label: "أسئلة أساسية", value: BUILTIN_QUESTIONS.length - hiddenQuestions.length, color: "text-violet-300" },
          { label: "أسئلة خاصة", value: state.customQuestions.length, color: "text-rose-300" },
          { label: "أسئلة مخفية", value: hiddenQuestions.length, color: "text-white/45" },
        ].map((stat) => (
          <div key={stat.label} className="panel panel-tight px-4 py-3">
            <p className="text-sm font-semibold text-white/35">{stat.label}</p>
            <p className={cn("font-display mt-0.5 text-2xl font-semibold", stat.color)}>{stat.value}</p>
          </div>
        ))}
      </div>

      {/* الفلاتر */}
      <div className="panel mt-5 p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/30" />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="ابحث في الأسئلة…"
              className="field pr-9"
              aria-label="بحث في الأسئلة"
            />
          </div>
          <select
            value={levelFilter}
            onChange={(event) =>
              setLevelFilter(
                event.target.value === "all" ? "all" : (Number(event.target.value) as BoldnessLevel),
              )
            }
            className="field h-[46px] w-auto min-w-[140px]"
            aria-label="تصفية حسب مستوى الجرأة"
          >
            <option value="all">كل المستويات</option>
            {[1, 2, 3].map((level) => (
              <option key={level} value={level}>
                {LEVELS[level].label}
              </option>
            ))}
          </select>
          <select
            value={sourceFilter}
            onChange={(event) => setSourceFilter(event.target.value as SourceFilter)}
            className="field h-[46px] w-auto min-w-[140px]"
            aria-label="تصفية حسب المصدر"
          >
            <option value="all">كل المصادر</option>
            <option value="builtin">أساسية</option>
            <option value="custom">خاصة</option>
          </select>
          {activeFilters > 0 ? (
            <button type="button" onClick={resetFilters} className="btn btn-ghost btn-sm h-[42px]">
              <X className="h-4 w-4" />
              مسح الفلاتر ({activeFilters})
            </button>
          ) : null}
        </div>

        <div className="no-scrollbar mt-3 flex gap-1.5 overflow-x-auto pb-0.5">
          <button
            type="button"
            onClick={() => setCategoryFilter("all")}
            className={cn(
              "shrink-0 rounded-lg border px-3 py-1.5 text-sm font-bold transition",
              categoryFilter === "all"
                ? "border-gold/35 bg-gold/10 text-gold"
                : "border-white/[0.07] bg-white/[0.02] text-white/40 hover:text-white/70",
            )}
          >
            الكل ({resolvedQuestions.length})
          </button>
          {CATEGORIES.map((category) => {
            const count = resolvedQuestions.filter((question) => question.category === category.id).length;
            return (
              <button
                key={category.id}
                type="button"
                onClick={() => setCategoryFilter(category.id)}
                className={cn(
                  "flex shrink-0 items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-bold transition",
                  categoryFilter === category.id
                    ? "text-white"
                    : "border-white/[0.07] bg-white/[0.02] text-white/40 hover:text-white/70",
                )}
                style={
                  categoryFilter === category.id
                    ? {
                        borderColor: `${category.from}66`,
                        background: `linear-gradient(135deg, ${category.from}22, ${category.to}11)`,
                      }
                    : undefined
                }
              >
                <span className="text-xs">{category.emoji}</span>
                {category.short}
                <span className="text-xs opacity-55">{count}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-sm font-semibold text-white/35">
          <Filter className="h-4 w-4" />
          {filtered.length} نتيجة
          {filtered.length > visibleCount ? ` • عرض ${visibleCount}` : ""}
        </p>
        {Object.keys(state.overrides).length > 0 || hiddenQuestions.length > 0 ? (
          <button
            type="button"
            onClick={() => {
              setConfirmResetBank(true);
              sound.click();
            }}
            className="flex items-center gap-1 text-sm font-bold text-white/30 transition hover:text-gold"
          >
            <RotateCcw className="h-4 w-4" />
            استعادة المكتبة الأصلية
          </button>
        ) : null}
      </div>

      {filtered.length === 0 ? (
        <div className="panel mt-3 flex flex-col items-center justify-center px-6 py-16 text-center">
          <div className="grid h-14 w-14 place-items-center rounded-2xl border border-white/10 bg-white/[0.03] text-white/25">
            <Search className="h-6 w-6" />
          </div>
          <p className="mt-4 text-sm font-bold text-white/70">ما لقينا أسئلة بهذه الفلاتر</p>
          <p className="mt-1 text-sm text-white/30">جرّب كلمة بحث أخرى أو أضف سؤالًا جديدًا.</p>
          <div className="mt-5 flex gap-2">
            <button type="button" onClick={resetFilters} className="btn btn-ghost btn-sm">
              مسح الفلاتر
            </button>
            <button type="button" onClick={openAdd} className="btn btn-gold btn-sm">
              <Plus className="h-4 w-4" />
              أضف سؤالًا
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="mt-3 grid gap-2.5 md:grid-cols-2">
            <AnimatePresence initial={false}>
              {filtered.slice(0, visibleCount).map((question) => {
                const meta = getCategory(question.category);
                const level = LEVELS[question.level];
                return (
                  <motion.article
                    key={question.id}
                    layout
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.97 }}
                    className="panel panel-tight group flex flex-col p-4 transition-colors hover:border-white/15"
                  >
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className="inline-flex items-center gap-1 rounded-full border border-white/10 px-2 py-0.5 text-xs font-bold text-white/80"
                        style={{
                          background: `linear-gradient(135deg, ${meta.from}26, ${meta.to}12)`,
                        }}
                      >
                        <span className="text-sm">{meta.emoji}</span>
                        {meta.short}
                      </span>
                      <span
                        className="rounded-full border px-2 py-0.5 text-xs font-bold"
                        style={{
                          borderColor: `${level.color}44`,
                          background: `${level.color}12`,
                          color: level.color,
                        }}
                      >
                        {level.short}
                      </span>
                      {question.source === "custom" ? (
                        <span className="rounded-full border border-violet-400/25 bg-violet-500/10 px-2 py-0.5 text-xs font-bold text-violet-300">
                          خاصة
                        </span>
                      ) : question.edited ? (
                        <span className="rounded-full border border-amber-400/25 bg-amber-500/10 px-2 py-0.5 text-xs font-bold text-amber-300">
                          معدّلة
                        </span>
                      ) : null}
                      {question.fresh ? (
                        <span className="rounded-full border border-emerald-400/30 bg-emerald-500/10 px-2 py-0.5 text-xs font-bold text-emerald-300">
                          🆕 جديد
                        </span>
                      ) : null}
                      <div className="mr-auto flex items-center gap-0.5 opacity-60 transition group-hover:opacity-100">
                        {question.source === "builtin" && question.edited ? (
                          <button
                            type="button"
                            onClick={() => {
                              restoreQuestion(question.id);
                              sound.click();
                              toast("تمت استعادة السؤال الأصلي");
                            }}
                            className="grid h-7 w-7 place-items-center rounded-lg text-white/30 transition hover:bg-white/5 hover:text-gold"
                            title="استعادة النص الأصلي"
                            aria-label="استعادة السؤال الأصلي"
                          >
                            <ArchiveRestore className="h-4 w-4" />
                          </button>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => openEdit(question)}
                          className="grid h-7 w-7 place-items-center rounded-lg text-white/30 transition hover:bg-white/5 hover:text-gold"
                          title="تعديل السؤال"
                          aria-label="تعديل السؤال"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setDeleteTarget(question);
                            sound.click();
                          }}
                          className="grid h-7 w-7 place-items-center rounded-lg text-white/30 transition hover:bg-rose-500/10 hover:text-rose-300"
                          title="حذف السؤال"
                          aria-label="حذف السؤال"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                    <p className="mt-2.5 flex-1 text-base font-semibold leading-7 text-white/85">
                      {question.text}
                    </p>
                    <p className="mt-2 text-xs font-semibold text-white/20">
                      {question.source === "builtin" ? "سؤال أساسي" : "سؤال خاص بالمجموعة"}
                      {question.id.startsWith("custom-") ? "" : ` • ${question.id}`}
                    </p>
                  </motion.article>
                );
              })}
            </AnimatePresence>
          </div>

          {visibleCount < filtered.length ? (
            <div className="mt-5 flex justify-center">
              <button
                type="button"
                onClick={() => {
                  setVisibleCount((count) => count + PAGE_SIZE);
                  sound.click();
                }}
                className="btn btn-ghost"
              >
                عرض المزيد ({filtered.length - visibleCount})
              </button>
            </div>
          ) : (
            <p className="mt-6 text-center text-sm font-semibold text-white/20">
              وصلت لنهاية المكتبة — {filtered.length} سؤال
            </p>
          )}
        </>
      )}

      {/* الأسئلة المخفية */}
      {hiddenQuestions.length > 0 ? (
        <section className="panel mt-6 p-4 sm:p-5">
          <button
            type="button"
            onClick={() => setShowHidden((value) => !value)}
            className="flex w-full items-center justify-between gap-2"
          >
            <span className="flex items-center gap-2 text-xs font-bold text-white/55">
              <ArchiveRestore className="h-4 w-4 text-gold/60" />
              الأسئلة المخفية ({hiddenQuestions.length})
            </span>
            <span className="text-sm font-bold text-gold/60">
              {showHidden ? "إخفاء القائمة" : "عرض القائمة"}
            </span>
          </button>
          {showHidden ? (
            <div className="mt-3 space-y-1.5">
              {hiddenQuestions.map((question) => (
                <div
                  key={question.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.05] bg-white/[0.02] px-3 py-2"
                >
                  <p className="line-clamp-2 text-sm leading-5 text-white/45">{question.text}</p>
                  <button
                    type="button"
                    onClick={() => {
                      restoreQuestion(question.id);
                      sound.success();
                      toast("تمت استعادة السؤال");
                    }}
                    className="btn btn-ghost btn-sm shrink-0"
                  >
                    <ArchiveRestore className="h-4 w-4" />
                    استعادة
                  </button>
                </div>
              ))}
            </div>
          ) : null}
        </section>
      ) : null}

      {/* نافذة الإضافة والتعديل */}
      <AnimatePresence>
        {modalOpen ? (
          <motion.div
            className="fixed inset-0 z-[110] grid place-items-center overflow-y-auto bg-black/75 p-4 backdrop-blur-md"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setModalOpen(false)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.94, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 12 }}
              transition={{ type: "spring", stiffness: 300, damping: 28 }}
              onClick={(event) => event.stopPropagation()}
              className="stage-card my-8 w-full max-w-xl rounded-3xl p-5 sm:p-6"
              role="dialog"
              aria-modal="true"
              aria-label={editTarget ? "تعديل سؤال" : "إضافة سؤال"}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="font-display text-xl font-semibold text-white">
                    {editTarget ? "تعديل السؤال" : "سؤال جديد"}
                  </h2>
                  <p className="mt-1 flex items-center gap-1.5 text-sm font-semibold text-white/30">
                    <Sparkles className="h-4 w-4 text-gold/60" />
                    {editTarget?.source === "builtin"
                      ? "تعديل سؤال أساسي — يمكنك استعادته لاحقًا"
                      : "سيُحفظ السؤال في مكتبتك الخاصة"}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="icon-btn h-9 w-9"
                  aria-label="إغلاق"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-5">
                <label className="mb-2 block text-sm font-bold text-white/55">نص السؤال أو التحدي</label>
                <textarea
                  autoFocus
                  value={form.text}
                  onChange={(event) => setForm((current) => ({ ...current, text: event.target.value }))}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) submitForm();
                  }}
                  rows={4}
                  maxLength={500}
                  placeholder="اكتب السؤال هنا… مثال: مين أكثر شخص تثق فيه؟"
                  className="field resize-none text-sm leading-7"
                />
                <div className="mt-1 flex justify-between text-xs font-semibold text-white/25">
                  <span>Ctrl + Enter للحفظ</span>
                  <span>{form.text.length} / 500</span>
                </div>
              </div>

              <div className="mt-4">
                <label className="mb-2 block text-sm font-bold text-white/55">التصنيف</label>
                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                  {CATEGORIES.map((category) => (
                    <button
                      key={category.id}
                      type="button"
                      onClick={() => setForm((current) => ({ ...current, category: category.id }))}
                      className={cn(
                        "flex items-center gap-1.5 rounded-xl border px-2.5 py-2 text-sm font-bold transition",
                        form.category === category.id
                          ? "text-white"
                          : "border-white/[0.07] bg-white/[0.02] text-white/40 hover:text-white/70",
                      )}
                      style={
                        form.category === category.id
                          ? {
                              borderColor: `${category.from}77`,
                              background: `linear-gradient(135deg, ${category.from}26, ${category.to}14)`,
                              boxShadow: `0 0 22px -12px ${category.glow}`,
                            }
                          : undefined
                      }
                    >
                      <span>{category.emoji}</span>
                      {category.short}
                    </button>
                  ))}
                </div>
              </div>

              <div className="mt-4">
                <label className="mb-2 block text-sm font-bold text-white/55">مستوى الجرأة</label>
                <div className="grid grid-cols-3 gap-1.5">
                  {[1, 2, 3].map((level) => (
                    <button
                      key={level}
                      type="button"
                      onClick={() =>
                        setForm((current) => ({ ...current, level: level as BoldnessLevel }))
                      }
                      className={cn(
                        "rounded-xl border px-2 py-2.5 text-center transition",
                        form.level === level
                          ? "text-white"
                          : "border-white/[0.07] bg-white/[0.02] text-white/35 hover:text-white/65",
                      )}
                      style={
                        form.level === level
                          ? {
                              borderColor: `${LEVELS[level].color}66`,
                              background: `${LEVELS[level].color}16`,
                            }
                          : undefined
                      }
                    >
                      <span className="block text-sm font-bold">{LEVELS[level].label}</span>
                      <span className="mt-0.5 block text-xs opacity-50">
                        {level === 1 ? "يناسب الجميع" : level === 2 ? "حماس متوسط" : "للمتحمسين"}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="mt-6 flex gap-2">
                <button type="button" onClick={submitForm} className="btn btn-gold flex-1 py-3">
                  {editTarget ? "حفظ التعديلات" : "إضافة السؤال"}
                </button>
                <button type="button" onClick={() => setModalOpen(false)} className="btn btn-ghost flex-1">
                  إلغاء
                </button>
              </div>
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={deleteTarget?.source === "builtin" ? "حذف السؤال من المكتبة؟" : "حذف السؤال الخاص؟"}
        description={
          deleteTarget?.source === "builtin"
            ? `«${deleteTarget?.text ?? ""}» سيُخفى هذا السؤال، ويمكنك استعادته من قسم الأسئلة المخفية.`
            : `«${deleteTarget?.text ?? ""}» سيُحذف نهائيًا لأنه سؤال خاص أضفته بنفسك.`
        }
        confirmLabel="نعم، احذف"
        onConfirm={() => {
          if (!deleteTarget) return;
          deleteQuestion(deleteTarget.id);
          sound.error();
          toast(
            deleteTarget.source === "builtin"
              ? "تم إخفاء السؤال — تجده في الأسئلة المخفية"
              : "تم حذف السؤال نهائيًا",
            "info",
          );
        }}
        onClose={() => setDeleteTarget(null)}
      />

      <ConfirmDialog
        open={confirmResetBank}
        title="استعادة المكتبة الأصلية؟"
        description="سيتم التراجع عن كل التعديلات وإعادة الأسئلة المحذوفة. أسئلتك الخاصة ستبقى محفوظة."
        confirmLabel="استعادة"
        tone="gold"
        onConfirm={() => {
          resetQuestionBank();
          sound.success();
          toast("تمت استعادة المكتبة الأصلية");
        }}
        onClose={() => setConfirmResetBank(false)}
      />
    </div>
  );
}
