"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { Player, SpinEntry, StageState } from "@/lib/types";
import { sound } from "@/lib/sound";
import { cn } from "@/lib/utils";
import { indexAtPointer, rotationAt, WHEEL_COLORS } from "@/lib/wheel";
import { vipOf } from "@/lib/vip";
import { useGame } from "@/lib/store";

/**
 * عجلة الحظ — ترسم المشاركين وتدور حسب «خطة الدوران» القادمة من الخادم،
 * لذلك تتطابق الحركة في لوحة التحكم ووضع البث وأي شاشة أخرى.
 * تدعم أعدادًا كبيرة: الأسماء تتحول لنص شعاعي، وتختفي عند الكثرة الشديدة
 * مع عرض الاسم الواقع تحت المؤشر بشكل حي.
 */

interface WheelProps {
  players: Player[];
  selectedIds: string[];
  stage: StageState;
  serverNow: () => number;
  showAvatars?: boolean;
  sounds?: boolean;
  className?: string;
  /** إظهار شريط الاسم الحالي تحت العجلة */
  showTicker?: boolean;
}

const SIZE = 500;
const C = SIZE / 2;
const R = 226;

function polar(angleDeg: number, radius: number) {
  const rad = (angleDeg * Math.PI) / 180;
  return { x: C + radius * Math.sin(rad), y: C - radius * Math.cos(rad) };
}

function segmentPath(start: number, end: number) {
  if (end - start >= 359.99) {
    return `M ${C} ${C - R} A ${R} ${R} 0 1 1 ${C - 0.01} ${C - R} Z`;
  }
  const a = polar(start, R);
  const b = polar(end, R);
  const large = end - start > 180 ? 1 : 0;
  return `M ${C} ${C} L ${a.x.toFixed(2)} ${a.y.toFixed(2)} A ${R} ${R} 0 ${large} 1 ${b.x.toFixed(2)} ${b.y.toFixed(2)} Z`;
}

function truncate(name: string, max: number) {
  const chars = Array.from(name);
  return chars.length > max ? `${chars.slice(0, Math.max(1, max - 1)).join("")}…` : name;
}

export function Wheel({
  players,
  selectedIds,
  stage,
  serverNow,
  showAvatars = true,
  sounds = true,
  className,
  showTicker = true,
}: WheelProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const tickerRef = useRef<HTMLSpanElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const [animating, setAnimating] = useState(false);

  const plan = stage.spin;
  const spinningNow = stage.phase === "spinning" && Boolean(plan);

  // أثناء الدوران نرسم القائمة المجمّدة في الخطة حتى تتطابق كل الشاشات
  const entries: SpinEntry[] = useMemo(() => {
    // نُبقي الترتيب المجمّد حتى ينتهي الدور، حتى يبقى المؤشر على الفائز رغم تسجيل مشاركين جدد
    if (plan && (stage.phase !== "idle" || animating)) return plan.entries;
    return players.map((player) => ({ id: player.id, name: player.name, avatar: player.avatar }));
  }, [plan, stage.phase, animating, players]);

  const count = entries.length;
  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const highlightId = stage.phase !== "idle" && stage.phase !== "spinning" ? stage.winnerId : null;

  const layout = useMemo(() => {
    const seg = 360 / Math.max(count, 1);
    const tangential = count <= 8;
    const withAvatars = showAvatars && count > 0 && count <= 30;
    const arcAtLabel = (2 * Math.PI * (R - 40) * seg) / 360;
    const radialFont = Math.min(20, arcAtLabel * 0.62);
    const showLabels = count <= 8 || radialFont >= 6.5;
    return { seg, tangential, withAvatars, radialFont, showLabels };
  }, [count, showAvatars]);

  // نعيد رسم المقاطع لما تتغير قائمة أعضاء VIP
  const vips = useGame().config.vips;
  const segments = useMemo(
    () =>
      entries.map((entry, index) => {
        const start = index * layout.seg;
        const end = start + layout.seg;
        const center = start + layout.seg / 2;
        const colors = WHEEL_COLORS[index % WHEEL_COLORS.length];
        let label = entry.name;
        let fontSize = layout.radialFont;
        if (layout.tangential) {
          const arc = (2 * Math.PI * (R * 0.62) * layout.seg) / 360;
          const maxChars = Math.max(4, Math.floor(arc / 13));
          label = truncate(entry.name, Math.min(16, maxChars));
          fontSize = Math.max(14, Math.min(30, arc / Math.max(4, Array.from(label).length * 0.62)));
        } else {
          const radialSpace = layout.withAvatars ? R - 118 : R - 70;
          const maxChars = Math.max(3, Math.floor(radialSpace / (fontSize * 0.58)));
          label = truncate(entry.name, Math.min(18, maxChars));
        }
        const member = vipOf(entry.id, entry.name);
        const vip = Boolean(member);
        const vipRed = member?.theme === "red";
        if (vip) label = `👑 ${label}`;
        return {
          entry,
          index,
          vip,
          vipRed,
          center,
          path: segmentPath(start, end),
          colorIndex: index % WHEEL_COLORS.length,
          colors,
          label,
          fontSize,
          selected: selectedSet.has(entry.id),
          highlighted: entry.id === highlightId,
        };
      }),
    [entries, layout, selectedSet, highlightId, vips],
  );

  const setTicker = (rotation: number) => {
    if (!tickerRef.current) return;
    const index = indexAtPointer(rotation, entries.length);
    tickerRef.current.textContent = index >= 0 ? entries[index]?.name ?? "" : "";
  };

  const applyRotation = (rotation: number) => {
    if (svgRef.current) svgRef.current.style.transform = `rotate(${rotation}deg)`;
  };

  // تشغيل حركة الدوران
  useEffect(() => {
    if (!plan || !spinningNow) return;
    const total = plan.entries.length;
    const seg = 360 / Math.max(total, 1);
    let lastBoundary = Math.floor(plan.startRotation / seg);
    let finished = false;
    setAnimating(true);
    if (sounds && serverNow() - plan.startedAt < 400) sound.spinStart();

    const frame = () => {
      const { rotation, progress } = rotationAt(plan, serverNow());
      applyRotation(rotation);
      const boundary = Math.floor(rotation / seg);
      if (boundary !== lastBoundary) {
        lastBoundary = boundary;
        if (tickerRef.current) {
          const index = indexAtPointer(rotation, total);
          tickerRef.current.textContent = plan.entries[index]?.name ?? "";
        }
        const velocity = 1 - progress;
        if (sounds && velocity > 0.015) sound.tick(0.3 + velocity * 1.3);
      }
      if (progress < 1) {
        rafRef.current = requestAnimationFrame(frame);
      } else if (!finished) {
        finished = true;
        if (sounds) sound.spinEnd();
        setAnimating(false);
      }
    };
    rafRef.current = requestAnimationFrame(frame);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plan?.id, spinningNow]);

  // الوضع الثابت: نستخدم الزاوية المحفوظة في الخادم
  useEffect(() => {
    if (spinningNow || animating) return;
    applyRotation(stage.rotation);
    setTicker(stage.rotation);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage.rotation, spinningNow, animating, entries]);

  const spinningVisual = spinningNow || animating;

  return (
    <div className={cn("relative mx-auto w-full select-none", className)}>
      <div className="relative aspect-square w-full">
        {/* هالة نيون */}
        <div
          className={cn(
            "wheel-glow absolute inset-[2%] rounded-full transition-opacity duration-700",
            spinningVisual ? "opacity-100" : "opacity-70",
          )}
          style={{
            background:
              "radial-gradient(circle, rgba(212,175,55,0.22) 0%, rgba(120,88,25,0.18) 45%, transparent 70%)",
            filter: "blur(28px)",
          }}
        />
        <div className={cn("wheel-ring absolute inset-0 rounded-full", spinningVisual && "wheel-ring-active")} />

        <div className="wheel-shell absolute inset-[3.2%]">
          <svg
            ref={svgRef}
            viewBox={`0 0 ${SIZE} ${SIZE}`}
            className="wheel-svg h-full w-full"
            style={{ transformOrigin: "50% 50%", transform: `rotate(${stage.rotation}deg)` }}
            role="img"
            aria-label={`عجلة الحظ — ${count} مشارك`}
          >
            <defs>
              {WHEEL_COLORS.map(([from, to], index) => (
                <radialGradient key={index} id={`wseg-${index}`} cx="50%" cy="50%" r="50%">
                  <stop offset="25%" stopColor={to} />
                  <stop offset="100%" stopColor={from} />
                </radialGradient>
              ))}
              {/* مقطع المميزين: ذهبي */}
              <radialGradient id="wseg-vip" cx="50%" cy="50%" r="50%">
                <stop offset="20%" stopColor="#7a5a14" />
                <stop offset="70%" stopColor="#f59e0b" />
                <stop offset="100%" stopColor="#fde68a" />
              </radialGradient>
              <radialGradient id="wseg-vip-red" cx="50%" cy="50%" r="50%">
                <stop offset="20%" stopColor="#450a0a" />
                <stop offset="70%" stopColor="#b91c1c" />
                <stop offset="100%" stopColor="#f87171" />
              </radialGradient>
              <radialGradient id="wheel-sheen" cx="40%" cy="28%" r="80%">
                <stop offset="0%" stopColor="#ffffff" stopOpacity="0.18" />
                <stop offset="50%" stopColor="#ffffff" stopOpacity="0.02" />
                <stop offset="100%" stopColor="#000000" stopOpacity="0.35" />
              </radialGradient>
              <clipPath id="wheel-avatar-clip" clipPathUnits="objectBoundingBox">
                <circle cx="0.5" cy="0.5" r="0.5" />
              </clipPath>
            </defs>

            <circle cx={C} cy={C} r={R + 6} fill="#060504" />

            {count === 0 ? (
              Array.from({ length: 8 }).map((_, index) => (
                <path
                  key={index}
                  d={segmentPath(index * 45, index * 45 + 45)}
                  fill={`url(#wseg-${index})`}
                  opacity={0.18}
                  stroke="rgba(0,0,0,0.4)"
                />
              ))
            ) : (
              segments.map((item) => (
                <g key={`${item.entry.id}-${item.index}`} opacity={item.selected && !item.highlighted ? 0.32 : 1}>
                  <path
                    d={item.path}
                    fill={item.vipRed ? "url(#wseg-vip-red)" : item.vip ? "url(#wseg-vip)" : `url(#wseg-${item.colorIndex})`}
                    stroke={item.vipRed ? "#fecaca" : item.highlighted || item.vip ? "#fde68a" : "rgba(7,4,15,0.55)"}
                    strokeWidth={item.highlighted ? 4 : item.vip ? 3 : count > 120 ? 0.4 : 1.2}
                  />
                  {layout.showLabels ? (
                    layout.tangential ? (
                      <g transform={`rotate(${item.center} ${C} ${C})`}>
                        <text
                          x={C}
                          y={C - R * 0.62}
                          textAnchor="middle"
                          dominantBaseline="middle"
                          fill={item.vipRed ? "#fff" : item.vip ? "#1a1205" : "#fff"}
                          fontSize={item.fontSize}
                          fontWeight={item.vip ? 900 : 800}
                          className="wheel-label"
                        >
                          {item.label}
                        </text>
                        {layout.withAvatars ? (
                          <WheelAvatar entry={item.entry} x={C} y={C - R + 34} size={46} />
                        ) : null}
                      </g>
                    ) : (
                      <g transform={`rotate(${item.center - 90} ${C} ${C})`}>
                        <text
                          x={C + R - (layout.withAvatars ? 62 : 16)}
                          y={C}
                          textAnchor="end"
                          dominantBaseline="middle"
                          fill={item.vipRed ? "#fff" : item.vip ? "#1a1205" : "#fff"}
                          fontSize={item.fontSize}
                          fontWeight={item.vip ? 900 : 800}
                          className="wheel-label"
                        >
                          {item.label}
                        </text>
                        {layout.withAvatars ? (
                          <g transform={`rotate(90 ${C + R - 30} ${C})`}>
                            <WheelAvatar
                              entry={item.entry}
                              x={C + R - 30}
                              y={C}
                              size={Math.min(40, (2 * Math.PI * (R - 30) * layout.seg) / 360 - 6)}
                            />
                          </g>
                        ) : null}
                      </g>
                    )
                  ) : null}
                </g>
              ))
            )}

            <circle cx={C} cy={C} r={R} fill="url(#wheel-sheen)" pointerEvents="none" />
            <circle cx={C} cy={C} r={R} fill="none" stroke="rgba(212,175,55,0.75)" strokeWidth="2.5" />
            {Array.from({ length: 36 }).map((_, index) => {
              const point = polar(index * 10, R + 1);
              return (
                <circle
                  key={index}
                  cx={point.x}
                  cy={point.y}
                  r={index % 3 === 0 ? 3.4 : 2}
                  fill={index % 3 === 0 ? "#fff1bd" : "rgba(212,175,55,0.8)"}
                />
              );
            })}
          </svg>
        </div>

        {/* المؤشر */}
        <div className="pointer-events-none absolute left-1/2 top-[-3%] z-20 -translate-x-1/2">
          <svg width="56" height="64" viewBox="0 0 56 64" className="wheel-pointer" aria-hidden>
            <defs>
              <linearGradient id="ptr-grad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#fff7d6" />
                <stop offset="50%" stopColor="#f6c453" />
                <stop offset="100%" stopColor="#b45309" />
              </linearGradient>
            </defs>
            <circle cx="28" cy="14" r="11" fill="url(#ptr-grad)" stroke="#3b1d02" strokeWidth="1" />
            <path d="M28 62 10 20h36L28 62Z" fill="url(#ptr-grad)" stroke="#3b1d02" strokeWidth="1" />
            <path d="M28 52 17 24h22L28 52Z" fill="rgba(255,255,255,0.28)" />
          </svg>
        </div>

        {/* المركز */}
        <div className="pointer-events-none absolute inset-0 z-10 grid place-items-center">
          <div
            className={cn(
              "wheel-hub flex aspect-square w-[23%] flex-col items-center justify-center rounded-full text-center",
              spinningVisual && "wheel-hub-active",
            )}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo.webp" alt="" className="h-full w-full scale-[1.12] rounded-full object-contain" draggable={false} />
          </div>
        </div>
      </div>

      {showTicker ? (
        <div className="mt-4 flex justify-center">
          <div
            className={cn(
              "ticker flex min-h-[3.25rem] min-w-[60%] max-w-full items-center justify-center rounded-2xl px-6 py-2 text-center",
              spinningVisual && "ticker-active",
            )}
          >
            <span ref={tickerRef} className="truncate text-xl font-black text-white sm:text-2xl" />
          </div>
        </div>
      ) : null}
    </div>
  );
}

function WheelAvatar({ entry, x, y, size }: { entry: SpinEntry; x: number; y: number; size: number }) {
  if (size < 14) return null;
  const href = entry.avatar ?? `/api/avatar/${encodeURIComponent(entry.id)}`;
  return (
    <g>
      <circle cx={x} cy={y} r={size / 2 + 2} fill="rgba(255,255,255,0.85)" />
      <image
        href={href}
        x={x - size / 2}
        y={y - size / 2}
        width={size}
        height={size}
        clipPath="url(#wheel-avatar-clip)"
        preserveAspectRatio="xMidYMid slice"
      />
    </g>
  );
}
