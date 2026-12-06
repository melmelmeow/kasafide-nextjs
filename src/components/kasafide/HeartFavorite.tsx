"use client";

import { motion } from "framer-motion";
import { Heart } from "lucide-react";
import { useEffect, useState, useSyncExternalStore, useTransition } from "react";
import { useRouter } from "next/navigation";
import { authSession } from "@/lib/app-session-browser";
import { toggleSavedListingAction } from "@/app/actions/kasafide";

interface HeartFavoriteProps {
  listingId: string | number;
  initialSaved?: boolean;
  onSavedChange?: (saved: boolean) => void;
  className?: string;
}

export function HeartFavorite({
  listingId,
  initialSaved = false,
  onSavedChange,
  className = "",
}: HeartFavoriteProps) {
  const router = useRouter();
  const [isLiked, setIsLiked] = useState(initialSaved);
  const [isPending, startTransition] = useTransition();
  const sessionView = useSyncExternalStore(authSession.subscribe, authSession.getSnapshot, authSession.getServerSnapshot);

  useEffect(() => {
    setIsLiked(initialSaved);
  }, [initialSaved]);

  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();

    if (sessionView.status !== "signed-in") {
      const currentPath = typeof window !== "undefined" ? window.location.pathname : "/";
      router.push(`/auth/signin?redirect=${encodeURIComponent(currentPath)}`);
      return;
    }
    const previous = isLiked;
    const next = !previous;
    setIsLiked(next);
    onSavedChange?.(next);

    startTransition(async () => {
      const res = await toggleSavedListingAction(String(listingId));
      if (!res?.ok) {
        setIsLiked(previous);
        onSavedChange?.(previous);
      }
    });
  };

  return (
    <motion.button
      type="button"
      onClick={handleClick}
      disabled={isPending}
      whileTap={{ scale: 0.9 }}
      aria-pressed={isLiked}
      aria-label={isLiked ? "Remove from saved listings" : "Save listing"}
      className={`inline-flex items-center justify-center rounded-full bg-black/45 p-2.5 text-white backdrop-blur-xs transition-colors hover:bg-black/65 disabled:opacity-70 ${className}`}
    >
      <motion.div
        animate={{
          scale: isLiked ? [1, 1.3, 1] : 1,
        }}
        transition={{
          duration: 0.3,
          ease: "easeInOut",
        }}
      >
        <Heart
          className={`h-5 w-5 transition-colors ${
            isLiked ? "fill-red-500 text-red-500" : "text-white/90"
          }`}
        />
      </motion.div>
    </motion.button>
  );
}