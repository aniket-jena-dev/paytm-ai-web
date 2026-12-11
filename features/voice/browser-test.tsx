"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Mic, PhoneOff } from "lucide-react";
import { z } from "zod";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { voiceConnection, voiceRehearsal } from "./contract";

const sessionsUrl = "/api/voice/test-sessions";
const sessionResponse = voiceConnection.extend({ callId: z.uuid() });
const answer = z.object({ type: z.literal("answer"), sdp: z.string().min(1).max(128_000) });
type Attempt = {
  stopped?: boolean;
  stream?: MediaStream;
  peer?: RTCPeerConnection;
  callId?: string;
  timeout?: ReturnType<typeof setTimeout>;
  disconnect?: ReturnType<typeof setTimeout>;
  abort: AbortController;
};

function stop(attempt: Attempt, reason: "ended" | "connection_failed") {
  if (!attempt.stopped) {
    attempt.stopped = true;
    clearTimeout(attempt.timeout);
    clearTimeout(attempt.disconnect);
    attempt.abort.abort();
    attempt.peer?.close();
    attempt.stream?.getTracks().forEach((track) => track.stop());
  }
  if (attempt.callId) {
    const callId = attempt.callId;
    attempt.callId = undefined;
    void fetch(sessionsUrl, {
      method: "DELETE", headers: { "content-type": "application/json" },
      body: JSON.stringify({ callId, reason }), keepalive: true,
    }).catch(() => { /* The service expires sessions if the browser cannot reach PAI. */ });
  }
}

function gatherIce(peer: RTCPeerConnection, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    if (signal.aborted) { reject(signal.reason); return; }
    if (peer.iceGatheringState === "complete") { resolve(); return; }

    function cleanup() {
      peer.removeEventListener("icegatheringstatechange", check);
      signal.removeEventListener("abort", abort);
    }
    function check() {
      if (peer.iceGatheringState !== "complete") return;
      cleanup();
      resolve();
    }
    function abort() { cleanup(); reject(signal.reason); }
    peer.addEventListener("icegatheringstatechange", check);
    signal.addEventListener("abort", abort, { once: true });
  });
}

export function BrowserTest({ agentId, canRecord, disabled }: { agentId: string; canRecord: boolean; disabled: boolean }) {
  const running = useRef<Attempt | null>(null);
  const output = useRef<HTMLAudioElement>(null);
  const [status, setStatus] = useState("Ready");
  const [active, setActive] = useState(false);
  const [error, setError] = useState("");
  const [hasResult, setHasResult] = useState(false);
  const [playbackBlocked, setPlaybackBlocked] = useState(false);
  const [rehearsal, setRehearsal] = useState("");
  const [capture, setCapture] = useState(false);

  useEffect(() => () => {
    if (running.current) stop(running.current, "ended");
    running.current = null;
  }, []);

  function finish(attempt: Attempt, message?: string) {
    if (running.current !== attempt) return;
    stop(attempt, message ? "connection_failed" : "ended");
    running.current = null;
    if (output.current) output.current.srcObject = null;
    setActive(false);
    setPlaybackBlocked(false);
    setStatus(message ? "Connection ended" : "Test ended");
    if (message) setError(message);
  }

  async function playAudio(attempt: Attempt) {
    const player = output.current;
    if (!player || running.current !== attempt) return;
    try {
      await player.play();
      if (running.current === attempt) setPlaybackBlocked(false);
    } catch {
      if (running.current === attempt) setPlaybackBlocked(true);
    }
  }

  async function start() {
    if (running.current) return;
    const attempt: Attempt = { abort: new AbortController() };
    running.current = attempt;
    setActive(true);
    setError("");
    setStatus("Waiting for microphone permission");
    try {
      if (!navigator.mediaDevices?.getUserMedia || !window.RTCPeerConnection) {
        finish(attempt, "Browser voice testing requires WebRTC and a secure origin.");
        return;
      }
      try {
        attempt.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      } catch (failure) {
        const reason = failure instanceof DOMException ? failure.name : "";
        finish(attempt, reason === "NotAllowedError"
          ? "Allow microphone access in your browser, then try again."
          : "Could not open your microphone. Check that it is connected and available.");
        return;
      }
      if (attempt.stopped) { attempt.stream.getTracks().forEach((track) => track.stop()); return; }
      setStatus("Starting voice session");
      const provision = await fetch(sessionsUrl, {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ agentId, rehearsal: voiceRehearsal.safeParse(rehearsal).data, capture: canRecord && capture ? true : undefined }),
        signal: AbortSignal.timeout(15_000),
      });
      if (!provision.ok) {
        const failure = await provision.json().catch(() => null);
        finish(attempt, failure?.error ?? "Could not start the voice session.");
        return;
      }
      const session = sessionResponse.parse(await provision.json());
      attempt.callId = session.callId;
      if (attempt.stopped) { stop(attempt, "ended"); return; }
      setHasResult(true);
      setStatus("Connecting audio");
      const peer = new RTCPeerConnection({ iceServers: session.iceServers });
      attempt.peer = peer;
      attempt.timeout = setTimeout(() => finish(attempt, "The audio connection timed out."), 25_000);
      const signal = AbortSignal.any([attempt.abort.signal, AbortSignal.timeout(24_000)]);
      peer.ontrack = ({ streams, track }) => {
        if (!output.current || running.current !== attempt) return;
        output.current.srcObject = streams[0] ?? new MediaStream([track]);
        void playAudio(attempt);
      };
      peer.onconnectionstatechange = () => {
        if (attempt.stopped) return;
        clearTimeout(attempt.disconnect);
        if (peer.connectionState === "connected") {
          clearTimeout(attempt.timeout);
          attempt.timeout = setTimeout(() => finish(attempt), 10 * 60_000);
          setStatus("Connected");
        } else if (peer.connectionState === "disconnected") {
          setStatus("Reconnecting");
          attempt.disconnect = setTimeout(() => finish(attempt, "The audio connection was lost."), 5_000);
        } else if (peer.connectionState === "failed" || peer.connectionState === "closed") {
          finish(attempt, "The audio connection ended unexpectedly.");
        }
      };
      for (const track of attempt.stream.getTracks()) peer.addTrack(track, attempt.stream);
      await peer.setLocalDescription(await peer.createOffer());
      await gatherIce(peer, signal);
      const response = await fetch(session.offerUrl, {
        method: "POST", credentials: "omit", redirect: "error", signal,
        headers: { authorization: "Bearer " + session.token, "content-type": "application/json" },
        body: JSON.stringify(peer.localDescription),
      });
      if (!response.ok) {
        finish(attempt, response.status === 409
          ? "This audio session has expired. Start a new test."
          : "The voice service rejected the browser audio connection.");
        return;
      }
      await peer.setRemoteDescription(answer.parse(await response.json()));
    } catch {
      finish(attempt, attempt.callId
        ? "Could not reach the voice service to connect browser audio."
        : "PAI could not start the voice session.");
    }
  }

  return (
    <div className="grid gap-3">
      <label className="grid gap-1.5 text-sm font-medium">
        Synthetic lead for rehearsal
        <select value={rehearsal} onChange={(event) => setRehearsal(event.target.value)} disabled={active || disabled}
          className="h-11 w-full max-w-sm rounded-lg border border-control bg-card px-3">
          <option value="">Open conversation</option>
          <option value="digital_gold">Digital gold interest</option>
          <option value="digital_silver">Digital silver interest</option>
          <option value="mutual_funds">Mutual fund interest</option>
          <option value="unknown">No recorded interest</option>
          <option value="hindi_gold">Digital gold · Prefers Hindi</option>
        </select>
      </label>
      {canRecord && <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" className="mt-1" checked={capture} disabled={active || disabled}
          onChange={(event) => setCapture(event.target.checked)} />
        <span>Save a recording and transcript for this test. Use synthetic information only.</span>
      </label>}
      <p role="status" className="text-muted-foreground">{status === "Connected" ? "Connected. Speak to test the agent." : status}</p>
      {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
      {/* This stream is a live call with no prerecorded audio. */}
      <audio ref={output} controls={active} autoPlay aria-label="Agent audio" className="max-w-full" />
      <div className="flex flex-wrap gap-2">
        {active && playbackBlocked && (
          <Button type="button" variant="outline" onClick={() => { if (running.current) void playAudio(running.current); }}>
            Play agent audio
          </Button>
        )}
        {active ? (
          <Button type="button" variant="outline" onClick={() => { if (running.current) finish(running.current); }}>
            <PhoneOff data-icon="inline-start" /> End test
          </Button>
        ) : (
          <Button type="button" variant="outline" disabled={disabled} onClick={start}>
            <Mic data-icon="inline-start" /> Test saved agent
          </Button>
        )}
        {active && status !== "Connected" && <Spinner aria-hidden="true" />}
        {hasResult && <Button asChild variant="link"><Link href="/calls">View call results</Link></Button>}
      </div>
    </div>
  );
}
