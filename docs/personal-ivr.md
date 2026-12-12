# Personal IVR test

This optional, manually triggered test uses a Twilio voice number and a fixed keypad prompt. It does not connect Pipecat or launch a campaign batch. The default configuration cannot dial.

1. In Twilio, verify your personal destination. Check trial restrictions, outbound voice geographic permissions and the permitted origin for the destination before acquiring a voice-capable number.
2. In PAI, create a campaign for your own test contact, using a published revision. Use a current time window. Complete the dry run and simulate the contact. Missing phones, archived leads and exclusions block the test.
3. On a public HTTPS PAI deployment configure the server variables listed in `.env.example`. Set the campaign and operator UUIDs, account SID, primary auth token, Twilio caller ID and verified destination. Both numbers must be E.164. Keep credentials and personal numbers out of source control. Do not enable this on localhost.
4. After checking the selections, set `TWILIO_IVR_TEST=enabled` for that deployment. Only the specified owner or admin can confirm their number and request the call from the completed campaign. Only one reservation is allowed per campaign, including when the response is lost.
5. Answer and press 1 to acknowledge. Inspect Calls and the lead timeline for the signed completion result. If dispatch is unconfirmed, check Twilio before taking any further action. Keep the callback settings available until completion. Disable the test flag afterwards.

The app uses inline TwiML and HTTPS callbacks under `/api/twilio/{callId}/{event}`. No audio is recorded by the IVR test. A published revision is pinned for attribution only.

Run `node --import tsx --test features/campaigns/twilio.test.ts` for the offline adapter checks. They do not verify provider acceptance or carrier delivery.
