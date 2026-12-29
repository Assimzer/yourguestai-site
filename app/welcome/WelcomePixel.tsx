"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

declare global {
  interface Window {
    fbq?: (...args: unknown[]) => void;
  }
}

// Declenche CompleteRegistration cote navigateur (meme event_id que l'appel
// serveur fait par /api/mark-welcome-seen, pour dedup Meta), marque le compte
// comme "deja vu" pour que /welcome ne se raffiche jamais, puis redirige.
export default function WelcomePixel({ userId }: { userId: string }) {
  const router = useRouter();

  useEffect(() => {
    let cancelled = false;
    const eventId = `reg_${userId}`;
    const deadline = Date.now() + 5000;

    function tryFire() {
      if (cancelled) return;
      if (window.fbq) {
        window.fbq(
          "track",
          "CompleteRegistration",
          { value: 0, currency: "EUR" },
          { eventID: eventId }
        );
        return;
      }
      if (Date.now() < deadline) {
        setTimeout(tryFire, 200);
      }
    }

    tryFire();
    fetch("/api/mark-welcome-seen", { method: "POST" }).catch(() => {});

    const timer = setTimeout(() => {
      if (!cancelled) router.replace("/dashboard");
    }, 1800);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [userId, router]);

  return null;
}
