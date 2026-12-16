"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { PlaybackProvider, RecordingPlayer } from "@/features/voice/recording-player";

function subscribeToLink(change: () => void) {
  window.addEventListener("hashchange", change);
  return () => window.removeEventListener("hashchange", change);
}

function SharedRecording({ token }: { token: string }) {
  const [src, setSrc] = useState<string>();
  const [error, setError] = useState(false);
  useEffect(() => {
    // Keep bearer credentials in the URL fragment, out of HTTP request paths.
    const controller = new AbortController();
    let url: string | undefined;
    async function load() {
      if (!/^[\w-]{43}$/.test(token)) throw Error();
      const response = await fetch("/api/voice/shared", { cache: "no-store", credentials: "omit",
        signal: controller.signal, headers: { authorization: "Bearer " + token } });
      if (!response.ok) throw Error();
      const blob = await response.blob();
      if (controller.signal.aborted) return;
      url = URL.createObjectURL(blob);
      setSrc(url);
    }
    load().catch(() => { if (!controller.signal.aborted) setError(true); });
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
      setSrc(undefined);
      setError(false);
    };
  }, [token]);
  if (src) return <PlaybackProvider><RecordingPlayer src={src} /></PlaybackProvider>;
  return <p role="status">{error
    ? "This recording is unavailable. The link may have expired or been revoked." : "Loading recording…"}</p>;
}

export default function SharedAudio() {
  const token = useSyncExternalStore(subscribeToLink, () => window.location.hash.slice(1), () => null);
  return <main className="mx-auto max-w-lg px-4 py-16">
    <Card><CardHeader><CardTitle><h1>Shared call recording</h1></CardTitle></CardHeader>
      <CardContent>{token === null ? <p role="status">Loading recording…</p>
        : <SharedRecording key={token} token={token} />}</CardContent>
    </Card>
  </main>;
}
