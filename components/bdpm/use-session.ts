"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getBdpmAuth, safeNext, type Session } from "@/lib/bdpm/auth";

export function useSessionGate(): Session | null | undefined {
  const router = useRouter();
  const [session, setSession] = useState<Session | null | undefined>(undefined);

  useEffect(() => {
    let active = true;
    const auth = getBdpmAuth();

    void auth.getSession()
      .then((currentSession) => {
        if (!active) return;
        setSession(currentSession);
      })
      .catch(() => {
        if (active) setSession(null);
      });

    const unsubscribe = auth.onChange((currentSession) => {
      if (active) {
        setSession(currentSession);
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (session === null) {
      router.replace("/login");
    }
  }, [session, router]);

  return session;
}

export function useRedirectIfSignedIn(): boolean {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [signedIn, setSignedIn] = useState(false);

  useEffect(() => {
    let active = true;
    const auth = getBdpmAuth();

    void auth.getSession()
      .then((session) => {
        if (!active) return;
        if (session) {
          setSignedIn(true);
          router.replace(safeNext(new URLSearchParams(window.location.search).get("next")));
        } else {
          setReady(true);
        }
      })
      .catch(() => {
        if (active) {
          setReady(true);
        }
      });

    return () => {
      active = false;
    };
  }, [router]);

  return ready && !signedIn;
}
