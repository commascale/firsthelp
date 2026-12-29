"use client";

import { useEffect, useState } from "react";

export function OfflineStatus() {
  const [offline, setOffline] = useState(false);
  const [completingSignIn, setCompletingSignIn] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;

    // Amplify Gen 3 token-mode magic links return to the origin root with
    // `amplifygen3_code` / `amplifygen3_resume` / `amplifygen3_mode`.
    // Lazily instantiate the browser auth client ONLY when those params exist
    // so anonymous home page loads incur zero extra requests or bundle work.
    const params = new URLSearchParams(window.location.search);
    if (
      params.has("amplifygen3_code") ||
      params.has("amplifygen3_resume") ||
      params.has("amplifygen3_mode")
    ) {
      setCompletingSignIn(true);
      import("@/lib/backend")
        .then(({ getBackend }) => getBackend().auth.getSession())
        .catch(() => {
          // Ignore exchange errors; auth gate handles retry
        })
        .finally(() => {
          setCompletingSignIn(false);
        });
    }

    const update = () => setOffline(!navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);

    if ("serviceWorker" in navigator && window.location.protocol === "https:") {
      navigator.serviceWorker.register("/sw.js").catch(() => {
        // Ignore registration errors in restricted browsers
      });
    } else if (
      "serviceWorker" in navigator &&
      (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1")
    ) {
      navigator.serviceWorker.register("/sw.js").catch(() => {
        // Ignore local SW errors
      });
    }

    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  return (
    <>
      {completingSignIn && (
        <div
          role="status"
          aria-live="polite"
          className="no-print border-b border-emerald-700 bg-[#063b36] px-4 py-2 text-center text-xs font-medium text-emerald-50"
        >
          Completing your passwordless sign-in...
        </div>
      )}
      {offline && (
        <div
          role="status"
          aria-live="polite"
          className="no-print border-b border-slate-300 bg-slate-900 px-4 py-1.5 text-center text-xs font-medium text-white"
        >
          Offline mode — showing saved local directory and emergency numbers.
        </div>
      )}
    </>
  );
}
