"use client";

import { motion } from "framer-motion";
import { CategoryIcon } from "@/components/CategoryIcon";
import { RANDOM_META, type CategoryMeta } from "@/lib/categories";
import type { CategoryId, Question } from "@/lib/types";
import { cn } from "@/lib/utils";

type CategoryCard = (CategoryMeta & { enabled: boolean }) | (typeof RANDOM_META & { enabled: boolean });

/**
 * شبكة تصنيفات ببطاقات عرضية: أيقونة ثلاثية الأبعاد كبيرة بجانب الاسم والوصف وعدد الأسئلة،
 * لون مميز لكل تصنيف، وحركة ضغط واضحة. البطاقات تبقى عرضية عند التكبير.
 */
export function CategoryGrid({
  categories,
  questions,
  onPick,
  highlight,
  compact = false,
  size = "normal",
  includeRandom = true,
  disabled = false,
}: {
  categories: Array<CategoryMeta & { enabled: boolean }>;
  questions: Question[];
  onPick?: (id: CategoryId | "random") => void;
  highlight?: CategoryId | "random" | null;
  compact?: boolean;
  /** large = بطاقات كبيرة بعرض الشاشة (نافذة اختيار التحدي) */
  size?: "normal" | "large";
  includeRandom?: boolean;
  disabled?: boolean;
}) {
  const enabled = categories.filter((category) => category.enabled);
  const enabledIds = new Set(enabled.map((category) => category.id));
  const counts = questions.reduce<Record<string, number>>((acc, question) => {
    acc[question.category] = (acc[question.category] ?? 0) + 1;
    return acc;
  }, {});
  const randomCount = questions.filter((question) => enabledIds.has(question.category)).length;
  const large = size === "large";
  const cards: CategoryCard[] = includeRandom ? [...enabled, { ...RANDOM_META, enabled: true }] : enabled;

  return (
    <motion.div
      initial="hidden"
      animate="show"
      variants={{ hidden: {}, show: { transition: { staggerChildren: 0.035 } } }}
      className={cn(
        "grid gap-3 sm:gap-4",
        large
          ? "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 sm:gap-5"
          : compact
            ? "grid-cols-1 sm:grid-cols-2 xl:grid-cols-3"
            : "grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4",
      )}
    >
      {cards.map((category) => {
        const count = category.id === "random" ? randomCount : counts[category.id] ?? 0;
        const active = highlight === category.id;
        const Tag = onPick ? motion.button : motion.div;
        return (
          <Tag
            key={category.id}
            type={onPick ? "button" : undefined}
            disabled={onPick ? disabled || count === 0 : undefined}
            onClick={onPick ? () => onPick(category.id) : undefined}
            variants={{ hidden: { opacity: 0, y: 14, scale: 0.97 }, show: { opacity: 1, y: 0, scale: 1 } }}
            whileHover={onPick ? { y: -3 } : undefined}
            whileTap={onPick ? { scale: 0.95 } : undefined}
            className={cn(
              "category-card group relative flex items-center gap-4 overflow-hidden text-right",
              large ? "min-h-[10.5rem] gap-5 p-5 sm:p-6" : compact ? "min-h-[7.5rem] p-4" : "min-h-[8.5rem] p-4 sm:p-5",
              active && "category-card-active",
              onPick && "cursor-pointer disabled:cursor-not-allowed disabled:opacity-40",
            )}
            style={{
              ["--cat-from" as string]: category.from,
              ["--cat-to" as string]: category.to,
              ["--cat-glow" as string]: category.glow,
            }}
          >
            <span className="category-card-glow" aria-hidden />
            <span
              className={cn(
                "category-icon-wrap relative grid shrink-0 place-items-center rounded-[1.4rem]",
                large ? "h-28 w-28" : compact ? "h-20 w-20" : "h-24 w-24",
              )}
            >
              <CategoryIcon
                icon={category.icon}
                emoji={category.emoji}
                className={cn(
                  "transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-6",
                  large ? "h-24 w-24 text-7xl" : compact ? "h-16 w-16 text-5xl" : "h-20 w-20 text-6xl",
                )}
              />
            </span>
            <span className="relative min-w-0 flex-1">
              <span className={cn("font-display block leading-tight text-white", large ? "text-[1.9rem] sm:text-[2.2rem]" : "text-[1.45rem] sm:text-2xl")}>{category.name}</span>
              <span className={cn("mt-1 line-clamp-2 block text-white/70", large ? "text-lg leading-7" : "text-[0.95rem] leading-6")}>{category.description}</span>
              <span className={cn("mt-2 inline-flex items-center rounded-full border border-[#d4af37]/40 bg-[#d4af37]/10 font-bold text-[#f5dc9a]", large ? "px-4 py-1 text-base" : "px-3 py-0.5 text-sm")}>
                {count} سؤال
              </span>
            </span>
          </Tag>
        );
      })}
    </motion.div>
  );
}
