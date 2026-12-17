"use client";

import { ChoiceSelect } from "@/components/choice-select";
import { Slider } from "@/components/ui/slider";
import { Field, FieldDescription, FieldGroup, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import Link from "next/link";
import { useCallback, useId, useLayoutEffect, useRef, useState } from "react";
import { MicrophoneIcon as Mic } from "@phosphor-icons/react/dist/ssr/Microphone";
import { MicrophoneSlashIcon as MicOff } from "@phosphor-icons/react/dist/ssr/MicrophoneSlash";
import { PhoneDisconnectIcon as PhoneOff } from "@phosphor-icons/react/dist/ssr/PhoneDisconnect";
import { z } from "zod";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { runtimeValues } from "./runtime";
import { Spinner } from "@/components/ui/spinner";
import { voiceConnection, voiceRehearsal } from "./contract";

const sessionsUrl = "/api/voice/test-sessions";
const sessionResponse = voiceConnection.extend({ callId: z.uuid() });
const answer = z.object({ type: z.literal("answer"), sdp: z.string().min(1).max(128_000) });
type Attempt = {
  stopped?: boolean;
  connected?: boolean;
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

export function BrowserTest({ agentId, draftVersion, canRecord, disabled, variableNames }: {
  agentId: string; draftVersion?: string; canRecord?: boolean; disabled: boolean; variableNames: string[];
}) {
  const id = useId();
  const running = useRef<Attempt | null>(null);
  const output = useRef<HTMLAudioElement>(null);
  const [status, setStatus] = useState("Ready");
  const [active, setActive] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState("");
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(100);
  const [playbackBlocked, setPlaybackBlocked] = useState(false);
  const [rehearsal, setRehearsal] = useState("unknown");
  const [samples, setSamples] = useState<Record<string, string>>({
    prior_enquiry: "Unverified", current_offer: "No verified offer", handoff: "Unavailable in this rehearsal",
  });
  const [requestedCapture, setCapture] = useState("both");
  const capture = !canRecord && requestedCapture === "both" ? "text" : requestedCapture;

  const finish = useCallback((attempt: Attempt, message?: string) => {
    if (running.current !== attempt) return;
    stop(attempt, message ? "connection_failed" : "ended");
    running.current = null;
    if (output.current) output.current.srcObject = null;
    setActive(false);
    setPlaybackBlocked(false);
    setStatus(message ? "Connection ended" : "Test ended");
    if (message) setError(message);
  }, []);

  // Next may restore this component's state after hiding it. A stopped
  // stream cannot resume, so reset the controls as well as the peer.
  useLayoutEffect(() => {
    function endTest() {
      if (running.current) finish(running.current);
    }
    window.addEventListener("pagehide", endTest);
    return () => {
      window.removeEventListener("pagehide", endTest);
      endTest();
    };
  }, [finish]);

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
    const variables = runtimeValues.safeParse(Object.fromEntries(variableNames.map(name => [name, samples[name]])));
    if (!variables.success) {
      setError("Enter a sample value without braces for each runtime variable.");
      return;
    }
    const attempt: Attempt = { abort: new AbortController() };
    running.current = attempt;
    setActive(true);
    setMuted(false);
    setResult("");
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
      for (const track of attempt.stream.getAudioTracks()) {
        track.onended = () => finish(attempt, "Microphone disconnected. Check the device and start a new test.");
      }
      setStatus("Starting voice session");
      const provision = await fetch(sessionsUrl, {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({
          agentId, draftVersion, rehearsal: voiceRehearsal.safeParse(rehearsal).data,
          variables: variables.data,
          capture: canRecord && capture === "both" ? true : undefined,
          transcriptOnly: capture === "text" ? true : undefined,
        }),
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
      setResult(session.callId);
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
        if (peer.connectionState === "connected") {
          clearTimeout(attempt.disconnect);
          if (!attempt.connected) {
            attempt.connected = true;
            clearTimeout(attempt.timeout);
            attempt.timeout = setTimeout(() => finish(attempt), 10 * 60_000);
          }
          setStatus("Connected");
        } else if (peer.connectionState === "disconnected") {
          clearTimeout(attempt.disconnect);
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
      <Field>
        <FieldLabel htmlFor={id + "-rehearsal"}>Synthetic lead for rehearsal</FieldLabel>
        <ChoiceSelect id={id + "-rehearsal"} value={rehearsal} onValueChange={setRehearsal} disabled={active || disabled}
          className="min-h-11 w-full min-w-0" options={[
            ["unknown", "No recorded interest · Agent speaks first"], ["", "Open conversation · I’ll speak first"],
            ["digital_gold", "Digital gold interest"], ["digital_silver", "Digital silver interest"],
            ["mutual_funds", "Mutual fund interest"], ["hindi_gold", "Digital gold · Prefers Hindi"],
          ]} />
      </Field>
      <Field>
        <FieldLabel htmlFor={id + "-capture"}>Save with this test</FieldLabel>
        <ChoiceSelect id={id + "-capture"} className="min-h-11 w-full min-w-0" value={capture}
          disabled={active || disabled} onValueChange={setCapture} options={[
            ["off", "Call details only"], ["text", "Transcript only"],
            ...(canRecord ? [["both", "Recording and transcript"]] : []),
          ]} />
      </Field>
      {variableNames.length > 0 && <FieldSet>
        <FieldLegend>Runtime values</FieldLegend>
        <FieldDescription>Use synthetic details. These values are saved with this test.</FieldDescription>
        <FieldGroup className="gap-3">{variableNames.map(name => <Field key={name}>
          <FieldLabel className="[overflow-wrap:anywhere]" htmlFor={id + name}>{name}</FieldLabel>
          <Input id={id + name} required maxLength={120} disabled={active}
            value={Object.hasOwn(samples, name) ? samples[name] : ""}
            onChange={event => setSamples({ ...samples, [name]: event.target.value })} />
        </Field>)}</FieldGroup>
      </FieldSet>}
      <p className="text-xs text-muted-foreground">
        {canRecord ? "Use synthetic information only. Workspace members with call access can review saved tests."
          : canRecord === undefined ? "Could not check recording availability. Refresh when the voice service is online."
          : "This voice service has no audio storage configured. You can still save a transcript."}
      </p>
      <p role="status" className="text-muted-foreground">{status === "Connected"
        ? rehearsal ? "Connected. You can interrupt the agent at any time." : "Connected. Say hello to start the conversation."
        : status}</p>
      {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
      {/* This stream is a live call with no prerecorded audio. */}
      <audio ref={output} autoPlay aria-label="Agent audio" />
      {active && <div className="flex items-center gap-3">
        <span className="text-xs text-muted-foreground">Agent volume</span>
        <Slider value={[volume]} min={0} max={100} aria-label="Agent volume" aria-valuetext={volume + "%"}
          className="min-h-9 min-w-0 flex-1" onValueChange={([next]) => {
            if (output.current) output.current.volume = next / 100;
            setVolume(next);
          }} />
        <output className="text-xs tabular-nums">{volume}%</output>
      </div>}
      <div className="flex flex-wrap gap-2">
        {active && playbackBlocked && (
          <Button type="button" variant="outline" onClick={() => { if (running.current) void playAudio(running.current); }}>
            Play agent audio
          </Button>
        )}
        {active && status === "Connected" && (
          <Button type="button" variant="secondary" aria-pressed={muted} aria-label="Mute microphone" onClick={() => {
            const tracks = running.current?.stream?.getAudioTracks() ?? [];
            for (const track of tracks) track.enabled = muted;
            setMuted(!muted);
          }}>
            {muted ? <MicOff weight="duotone" aria-hidden="true" data-icon="inline-start" /> : <Mic weight="duotone" aria-hidden="true" data-icon="inline-start" />}
            {muted ? "Unmute" : "Mute"}
          </Button>
        )}
        {active ? (
          <Button type="button" variant="outline" onClick={() => { if (running.current) finish(running.current); }}>
            <PhoneOff weight="duotone" aria-hidden="true" data-icon="inline-start" /> End test
          </Button>
        ) : (
          <Button type="button" disabled={disabled} onClick={start}>
            <Mic weight="duotone" aria-hidden="true" data-icon="inline-start" /> Test saved agent
          </Button>
        )}
        {active && status !== "Connected" && <Spinner aria-hidden="true" />}
        {result && !active && <Button asChild variant="link"><Link href={"/calls/" + result}>View call results</Link></Button>}
      </div>
    </div>
  );
}
