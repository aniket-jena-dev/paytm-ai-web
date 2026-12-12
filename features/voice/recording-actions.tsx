"use client";

import { useState } from "react";
import { DownloadSimpleIcon } from "@phosphor-icons/react/dist/ssr/DownloadSimple";
import { ShareNetworkIcon } from "@phosphor-icons/react/dist/ssr/ShareNetwork";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { Turn } from "./timing";

export function RecordingActions({ id, recorded, turns, canShare, sharing, agent }: {
  id: string; recorded: boolean; turns?: Turn[]; canShare: boolean; sharing: boolean; agent: string;
}) {
  const [shared, setShared] = useState(sharing);
  const [link, setLink] = useState("");
  const [busy, setBusy] = useState(false);
  const src = "/api/voice/recordings/" + id;

  async function share(revoke: boolean) {
    setBusy(true);
    try {
      const response = await fetch(src + "/share", { method: revoke ? "DELETE" : "POST" });
      if (!response.ok) throw Error();
      const { token } = await response.json();
      setShared(!revoke);
      setLink("");
      if (revoke) return toast.success("Recording link revoked.");
      const url = window.location.origin + "/listen#" + token;
      setLink(url);
      try {
        await navigator.clipboard.writeText(url);
        toast.success("Public link copied. Expires in one hour.");
      } catch { toast.info("Select and copy the link below."); }
    } catch { toast.error("Could not update the recording link."); }
    finally { setBusy(false); }
  }

  function downloadTranscript() {
    const text = turns?.map(turn => (turn.speaker === "caller" ? "Caller" : agent) +
      (turn.interrupted ? " (interrupted)" : "") + "\n" + turn.text).join("\n\n");
    if (!text) return;
    const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "transcript-" + id + ".txt";
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return <div className="flex flex-wrap items-center gap-1">
    {recorded && <Button asChild size="sm" variant="ghost"><a href={src} download={"recording-" + id + ".wav"}>
      <DownloadSimpleIcon aria-hidden="true" /> Audio</a></Button>}
    {turns && <Button variant="ghost" size="sm" onClick={downloadTranscript}><DownloadSimpleIcon aria-hidden="true" /> Transcript</Button>}
    {recorded && canShare && <Popover><PopoverTrigger asChild>
      <Button variant="outline" size="sm"><ShareNetworkIcon weight="duotone" aria-hidden="true" /> Share</Button>
    </PopoverTrigger><PopoverContent align="end" className="grid max-w-[calc(100vw-2rem)] gap-3">
      <h3 className="font-semibold">Share recording</h3>
      <p className="text-sm text-muted-foreground">Anyone with the link can listen to and save this audio for one hour. Only share with permission. The transcript stays private.</p>
      {shared && <p className="text-xs">Creating a new link invalidates the previous one.</p>}
      <Button disabled={busy} onClick={() => share(false)}>{shared ? "Replace and copy link" : "Copy public link"}</Button>
      {link && <input aria-label="Public recording link" readOnly value={link} onFocus={e => e.target.select()} className="min-w-0 rounded-md border p-2 text-xs" />}
      {shared && <Button disabled={busy} variant="outline" onClick={() => share(true)}>Revoke link</Button>}
    </PopoverContent></Popover>}
  </div>;
}
