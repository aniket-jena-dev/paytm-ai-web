"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldLabel } from "@/components/ui/field";
import { testPersonalNumber } from "./ivr-action";

export function IvrTest({ campaignId, suffix }: { campaignId: string; suffix: string }) {
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  return <div className="grid gap-3 rounded-xl border bg-card p-4">
    <h2 className="font-semibold">Twilio personal IVR test</h2>
    <p>One automated keypad check. This does not run the AI agent or call the rest of the audience. Carrier charges may apply.</p>
    <Field orientation="horizontal"><Checkbox id="test-consent" checked={consent} onCheckedChange={v => setConsent(v === true)} />
      <FieldLabel htmlFor="test-consent">I own the verified number ending in {suffix} and request one call now.</FieldLabel>
    </Field>
    <Button disabled={!consent || busy || !!message} onClick={async () => {
      setBusy(true);
      try { setMessage(await testPersonalNumber(campaignId, consent)); }
      catch { setMessage("Test status unknown. Check Calls before proceeding."); }
      finally { setBusy(false); }
    }}>Call my test number</Button>
    {message && <p role="status">{message}</p>}
  </div>;
}
