"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import Link from "next/link";
import { motion, useMotionValue, animate } from "framer-motion";
import { cn } from "@/lib/utils";
import { handleImageError } from "./imageFallback";

export interface PropertyCarouselCard {
  id: string | number;
  title: string;
  location: string;
  priceLabel: string;
  specs: string;
  description?: string;
  postedMeta?: string;
  imageUrl: string;
  href: string;
  badge?: string;
}

export interface VerticalPropertyCarouselProps {
  items: PropertyCarouselCard[];
  duration?: number;
  durationOnHover?: number;
  gap?: number;
  className?: string;
  onActiveSlideChange?: (index: number) => void;
}

function formatSafePrice(raw: string): string {
  const cleaned = (raw || "").trim();
  if (!cleaned) return "Price on request";

  const sciMatch = cleaned.match(/([^\d.-]*)(-?\d+(?:\.\d+)?)e\+?(\d+)([A-Za-z+]*)/i);
  if (sciMatch) {
    const prefix = sciMatch[1] || "₱";
    const mantissa = Number(sciMatch[2]);
    if (Number.isFinite(mantissa)) {
      return `${prefix}${mantissa.toFixed(1)}B+`;
    }
  }

  const numMatch = cleaned.replace(/,/g, "").match(/(\d{10,})/);
  if (numMatch) {
    const n = Number(numMatch[1]);
    if (Number.isFinite(n) && n >= 1e9) {
      const prefix = cleaned.slice(0, cleaned.indexOf(numMatch[0].slice(0, 1))) || "₱";
      return `${prefix}${(n / 1e9).toFixed(1)}B+`;
    }
  }
  return cleaned.length > 22 ? `${cleaned.slice(0, 20)}...` : cleaned;
}

function toReadableCase(text: string): string {
  const trimmed = (text || "").trim();
  if (!trimmed) return "";
  if (trimmed === trimmed.toUpperCase() && /[A-Z]/.test(trimmed)) {
    return trimmed
      .toLowerCase()
      .replace(/\b\w/g, (ch) => ch.toUpperCase());
  }
  return trimmed;
}

export function VerticalPropertyCarousel({
  items,
  duration = 24,
  durationOnHover = 999999,
  gap = 16,
  className,
  onActiveSlideChange,
}: VerticalPropertyCarouselProps) {
  const curatedItems = React.useMemo(() => {
    return items;
  }, [items]);

  const total = curatedItems.length;
  const trackRef = useRef<HTMLDivElement>(null);
  const yMotion = useMotionValue(0);
  const onActiveSlideChangeRef = useRef(onActiveSlideChange);
  onActiveSlideChangeRef.current = onActiveSlideChange;

  const [hoveredKey, setHoveredKey] = useState<string | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [cycleProgress, setCycleProgress] = useState(0);
  const [loopHeight, setLoopHeight] = useState(0);
  const [isJumping, setIsJumping] = useState(false);

  const isHovered = hoveredKey !== null;

  useEffect(() => {
    const el = trackRef.current;
    if (!el) return;

    const measure = () => {
      const halfHeight = el.scrollHeight / 2;
      if (halfHeight > 0) {
        setLoopHeight(halfHeight);
      }
    };

    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [curatedItems, gap]);

  useEffect(() => {
    if (total <= 1 || loopHeight <= 0 || isJumping) return;

    let rafId = 0;
    let lastTs: number | null = null;

    const step = (ts: number) => {
      if (lastTs === null) {
        lastTs = ts;
      }
      const dtSec = (ts - lastTs) / 1000;
      lastTs = ts;

      const activeDuration = isHovered ? durationOnHover : duration;
      const speedPxPerSec = loopHeight / Math.max(activeDuration, 0.5);

      let nextY = yMotion.get() - speedPxPerSec * dtSec;
      if (nextY <= -loopHeight) {
        nextY += loopHeight;
      } else if (nextY > 0) {
        nextY -= loopHeight;
      }
      yMotion.set(nextY);

      const traveled = Math.abs(nextY);
      const ratio = Math.min(traveled / loopHeight, 0.9999);
      const idx = Math.min(Math.floor(ratio * total), total - 1);
      const perItemRatio = ratio * total - idx;

      setActiveIndex((prev) => {
        if (prev !== idx && onActiveSlideChangeRef.current) {
          onActiveSlideChangeRef.current(idx);
        }
        return idx;
      });
      setCycleProgress(Math.round(perItemRatio * 100));

      rafId = window.requestAnimationFrame(step);
    };

    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, [total, loopHeight, duration, durationOnHover, isHovered, isJumping, yMotion]);

  const handleSelectIndex = useCallback(
    (idx: number) => {
      if (total <= 1 || loopHeight <= 0) return;
      const targetY = -((idx / total) * loopHeight);
      setIsJumping(true);
      setActiveIndex(idx);
      setCycleProgress(0);
      if (onActiveSlideChangeRef.current) {
        onActiveSlideChangeRef.current(idx);
      }

      const controls = animate(yMotion, targetY, {
        duration: 0.45,
        ease: [0.22, 1, 0.36, 1],
        onComplete: () => {
          setIsJumping(false);
        },
      });

      return () => controls.stop();
    },
    [total, loopHeight, yMotion]
  );

  if (!total) return null;

  const doubledItems = [...curatedItems, ...curatedItems];

  return (
    <div
      className={cn("hidden md:flex flex-col select-none", className)}
      style={{
        width: "100%",
        maxWidth: "590px",
        gap: "12px",
        boxSizing: "border-box",
      }}
    >
      <style>{`
        .kf-vc-card {
          --vc-text-primary: var(--text);
          --vc-text-secondary: var(--text-soft);
          --vc-text-muted: var(--text-muted);
          --vc-accent: var(--primary);
        }
        [data-theme="light"] .kf-vc-card {
          --vc-text-primary: #231838;
          --vc-text-secondary: #231838;
          --vc-text-muted: #4A3B5E;
          --vc-accent: #4E3188;
        }
      `}</style>

      {/* Vertical carousel frame */}
      <div
        style={{
          position: "relative",
          width: "100%",
          height: "min(740px, calc(100dvh - 118px))",
          minHeight: "560px",
          overflow: "hidden",
          borderRadius: "24px",
          padding: "14px 20px",
          boxSizing: "border-box",
          boxShadow: "inset 0 0 36px rgb(var(--primary-rgb) / 0.14)",
          maskImage:
            "linear-gradient(to bottom, transparent 0%, black 6%, black 94%, transparent 100%)",
          WebkitMaskImage:
            "linear-gradient(to bottom, transparent 0%, black 6%, black 94%, transparent 100%)",
        }}
      >
        <motion.div
          ref={trackRef}
          style={{
            y: yMotion,
            gap: `${gap}px`,
            willChange: "transform",
            display: "flex",
            flexDirection: "column",
            width: "100%",
          }}
        >
          {doubledItems.map((item, idx) => {
            const cardKey = `${item.id}-${idx}`;
            const isCardHovered = hoveredKey === cardKey;
            const safePrice = formatSafePrice(item.priceLabel);
            const displayTitle = toReadableCase(item.title);
            const displayLocation = toReadableCase(item.location);

            return (
              <motion.div
                key={cardKey}
                onMouseEnter={() => setHoveredKey(cardKey)}
                onMouseLeave={() => setHoveredKey(null)}
                animate={{
                  scale: isCardHovered ? 1.02 : 0.985,
                  opacity: isHovered ? (isCardHovered ? 1 : 0.88) : 1,
                }}
                transition={{ type: "spring", stiffness: 280, damping: 24 }}
                style={{
                  zIndex: isCardHovered ? 30 : 1,
                  width: "100%",
                  flexShrink: 0,
                  boxSizing: "border-box",
                }}
              >
                <Link
                  href={item.href}
                  className="kf-vc-card"
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "16px",
                    width: "100%",
                    boxSizing: "border-box",
                    overflow: "hidden",
                    borderRadius: "22px",
                    padding: isCardHovered ? "19px 22px" : "14px 18px",
                    background: isCardHovered
                      ? "linear-gradient(135deg, color-mix(in srgb, var(--surface) 88%, var(--primary) 12%) 0%, color-mix(in srgb, var(--bg) 92%, var(--k-plum) 8%) 100%)"
                      : "var(--glass-bg)",
                    backdropFilter: "blur(18px) saturate(165%)",
                    WebkitBackdropFilter: "blur(18px) saturate(165%)",
                    border: isCardHovered
                      ? "1.5px solid rgb(var(--primary-rgb) / 0.72)"
                      : "1px solid var(--glass-border)",
                    boxShadow: isCardHovered
                      ? "inset 0 1px 0 0 rgb(255 255 255 / 0.24), 0 18px 40px -8px rgb(var(--shade-rgb) / 0.34), 0 0 0 3px rgb(var(--primary-rgb) / 0.14)"
                      : "inset 0 1px 0 0 rgb(255 255 255 / 0.14), 0 8px 24px -6px rgb(var(--shade-rgb) / 0.22)",
                    transition: "all 220ms ease",
                  }}
                >
                  {/* Spotlight taller thumbnail on hover */}
                  <div
                    style={{
                      position: "relative",
                      flexShrink: 0,
                      overflow: "hidden",
                      borderRadius: "16px",
                      backgroundColor: "var(--surface)",
                      width: isCardHovered ? "184px" : "164px",
                      height: isCardHovered ? "156px" : "128px",
                      border: isCardHovered
                        ? "1.5px solid rgb(var(--primary-rgb) / 0.45)"
                        : "1px solid var(--glass-border)",
                      transition: "all 260ms ease",
                    }}
                  >
                    <img
                      src={item.imageUrl}
                      alt={displayTitle}
                      onError={handleImageError}
                      style={{
                        width: "100%",
                        height: "100%",
                        objectFit: "cover",
                        display: "block",
                      }}
                    />
                    {item.badge && (
                      <span
                        style={{
                          position: "absolute",
                          top: "8px",
                          left: "8px",
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "5px",
                          borderRadius: "9999px",
                          backgroundColor: "var(--primary)",
                          padding: "4px 10px",
                          fontSize: "11px",
                          fontWeight: 800,
                          color: "var(--on-primary)",
                          border: "1px solid rgb(255 255 255 / 0.28)",
                          boxShadow:
                            "inset 0 1px 0 0 rgb(255 255 255 / 0.35), 0 4px 12px rgb(var(--shade-rgb) / 0.32)",
                        }}
                      >
                        <svg
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2.5"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          style={{ width: "13px", height: "13px", flexShrink: 0 }}
                          aria-hidden="true"
                        >
                          <polyline points="20 6 9 17 4 12" />
                        </svg>
                        <span>{toReadableCase(item.badge)}</span>
                      </span>
                    )}
                  </div>

                  {/* Contained text column with plum typography in Light mode */}
                  <div
                    style={{
                      flex: "1 1 0%",
                      minWidth: 0,
                      display: "flex",
                      flexDirection: "column",
                      gap: "6px",
                      paddingRight: "4px",
                      overflow: "hidden",
                    }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <p
                        className="kf-vc-title"
                        style={{
                          margin: 0,
                          fontWeight: 700,
                          lineHeight: 1.3,
                          fontSize: isCardHovered ? "18px" : "16px",
                          color: "var(--vc-text-primary)",
                          whiteSpace: "nowrap",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                        }}
                      >
                        {displayTitle}
                      </p>
                      <p
                        style={{
                          margin: "2px 0 0 0",
                          fontSize: "12px",
                          fontWeight: 500,
                          color: "var(--vc-text-secondary)",
                          whiteSpace: "nowrap",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                        }}
                      >
                        {displayLocation}
                      </p>
                    </div>

                    <div
                      style={{
                        display: "flex",
                        alignItems: "baseline",
                        justifyContent: "space-between",
                        gap: "10px",
                        borderTop: "1px solid var(--glass-border)",
                        paddingTop: "6px",
                        minWidth: 0,
                        width: "100%",
                      }}
                    >
                      <span
                        style={{
                          fontSize: isCardHovered ? "18px" : "16px",
                          fontWeight: 800,
                          color: "var(--vc-accent)",
                          flexShrink: 0,
                          whiteSpace: "nowrap",
                        }}
                      >
                        {safePrice}
                      </span>
                      <span
                        style={{
                          fontSize: "12px",
                          fontWeight: 600,
                          color: "var(--vc-text-secondary)",
                          whiteSpace: "nowrap",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          textAlign: "right",
                          minWidth: 0,
                        }}
                      >
                        {item.specs}
                      </span>
                    </div>

                    <p
                      style={{
                        margin: 0,
                        fontSize: "12px",
                        color: "var(--vc-text-muted)",
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                      }}
                    >
                      {item.description ||
                        "Verified owner listing in Sta. Maria, Bulacan with clear documentation."}
                    </p>

                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: "10px",
                        fontSize: "12px",
                        minWidth: 0,
                        width: "100%",
                      }}
                    >
                      <span
                        style={{
                          fontWeight: 600,
                          color: "var(--vc-text-secondary)",
                          whiteSpace: "nowrap",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          minWidth: 0,
                        }}
                      >
                        {item.postedMeta || "Kasafide Verified"}
                      </span>
                      <span
                        style={{
                          flexShrink: 0,
                          whiteSpace: "nowrap",
                          fontWeight: 700,
                          color: "var(--vc-accent)",
                        }}
                      >
                        {isCardHovered ? "View property ->" : "Inspect ->"}
                      </span>
                    </div>
                  </div>
                </Link>
              </motion.div>
            );
          })}
        </motion.div>
      </div>

      {/* Centered frosted glass progress indicator */}
      {total > 1 && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: "8px",
            width: "100%",
          }}
        >
          {curatedItems.map((item, idx) => {
            const isSelected = idx === activeIndex;
            return (
              <button
                key={item.id}
                type="button"
                aria-label={`Select ${toReadableCase(item.title)}`}
                onClick={() => handleSelectIndex(idx)}
                style={{
                  height: "7px",
                  width: isSelected ? "56px" : "10px",
                  borderRadius: "9999px",
                  overflow: "hidden",
                  backgroundColor: "var(--glass-bg)",
                  backdropFilter: "blur(10px)",
                  WebkitBackdropFilter: "blur(10px)",
                  border: isSelected
                    ? "1px solid rgb(var(--primary-rgb) / 0.55)"
                    : "1px solid var(--glass-border)",
                  padding: 0,
                  cursor: "pointer",
                  transition: "width 300ms ease, border-color 250ms ease",
                }}
              >
                {isSelected && (
                  <div
                    style={{
                      height: "100%",
                      width: "100%",
                      backgroundColor: "var(--primary)",
                      transformOrigin: "0% 50%",
                      transform: `scaleX(${cycleProgress / 100})`,
                    }}
                  />
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}