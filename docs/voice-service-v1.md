# PAI voice service contract v1

PAI owns workspace authorization, agent drafts and published revisions, and test-call records. The Pipecat service owns provider credentials, audio, and media transport. This contract uses an operator-authorized browser microphone and has no phone number, lead, campaign, or outbound dispatch in Phase 1.

## Configuration

Set `VOICE_SERVICE_URL` to the trusted service origin, `VOICE_SERVICE_TOKEN` to a server-to-server bearer secret, and `VOICE_WEBHOOK_SECRET` to a separate HMAC secret. Use HTTPS outside loopback. Configure `BETTER_AUTH_URL` as the public PAI origin. Do not place the voice secrets in browser configuration.

## Presets

PAI can fetch `GET /v1/test-presets` with the server bearer token. A supporting service returns JSON `{ version: 1, languages, stt: { provider, model }, llm: { provider, model }, tts: { provider, voice } }`. Use the returned language codes and provider presets when editing a draft. The Cartesia `default` voice preset uses the service's configured voice. Older services can omit this endpoint.

The response can also include a `voices` array of `{ id, label }` entries. PAI displays these beside the default and sends the selected ID in `agent.tts.voice`. Deploy the web update before enabling this field on the voice service.

The optional `llmModels` array lists supported Gemini model IDs. The editor uses `llm.model` as the default and sends the chosen model in `agent.llm.model`. A service without the list still exposes its single configured model.

The service can advertise `gemini` (Flash-Lite TTS with the service API key) and `google` (Chirp 3 HD with Application Default Credentials). Each accepts Kore, Aoede, Leda, Zephyr, Charon and Puck. The service selects the speech locale for bilingual replies.

When presets include `controls: true`, the editor can set `agent.idleTimeoutSeconds` from 5 to 600 (default 300). The service counts time waiting for the caller. Optional `agent.tts.speed` ranges are 0.5–1.5 for Deepgram in 0.05 steps, 0.6–1.5 for Cartesia, 0.25–2 for Google and 0.7–1.2 for ElevenLabs. Only ElevenLabs accepts `tts.stability` and `tts.similarityBoost`, both from 0 to 1. Configure its API key and voice ID on the voice service. Deploy the dashboard before the new preset response.

## Browser test variables

The test panel prefills Meera’s `prior_enquiry`, `current_offer` and `handoff` fields with safe, editable rehearsal values when her prompt uses them. The test has no live offer or transfer integration.

Drafts and published revisions keep the prompt template. At test time PAI fills `{{agent_name}}`, `{{product_interest}}`, `{{language}}`, `{{date}}` and `{{time}}` from the draft, synthetic scenario and IST clock. Other fields such as `{{lead_name}}` require synthetic sample values in the test panel. A template accepts up to 16 unique names of 1–48 ASCII letters, digits or underscores beginning with a letter. Values are 1–120 characters without braces or control characters. The resolved prompt is stored in the call snapshot and sent to the voice service. Keep real customer data and secrets out of these fields.

The optional `ttsProviders` array advertises additional providers with `{id, label, defaultVoice, voices}`; the default `tts` and `voices` fields retain their existing meaning. A Deepgram Flux preset names a pair of Hindi and English models. The voice service selects the model for each turn and uses its existing Deepgram credentials. The browser and PAI never receive those credentials.

## Provision and connect

1. PAI creates a test call with a UUID, workspace ownership and a frozen saved draft. PAI sends `POST /v1/test-sessions` to the service with the server bearer token and JSON `{ version: 1, callId, agent, eventUrl }`. The agent object contains `name`, `systemPrompt`, optional legacy `firstMessage`, `language`, `stt: { provider, model }`, `llm: { provider, model }`, and `tts: { provider, voice }`. System prompts support up to 1 MiB of UTF-8 text. When no first message is present, the agent waits for the operator to speak. Identifiers are service-owned presets. Accept only a configured PAI callback origin. Provision idempotently by callId.
2. Return JSON `{ version: 1, token, expiresAt, offerUrl, iceServers }`. Expiry is an ISO 8601 UTC timestamp within 5 minutes. Use an opaque bearer credential bound to this call and allow one negotiation. Use absolute same-origin offer URLs. ICE servers are optional and can include short-lived TURN credentials.
3. The browser requests permission to use the microphone and posts `{ type: "offer", sdp }` directly to offerUrl with the short-lived bearer token. Use a complete non-trickle offer. Return JSON `{ type: "answer", sdp }` with complete ICE candidates. Permit CORS only from configured PAI origins for POST and the Authorization and Content-Type headers. The browser never receives the server bearer token. The service should expire unused sessions, close when the peer disconnects, and enforce a 10-minute media limit.
4. PAI can send `DELETE /v1/test-sessions/{callId}` with the server bearer to end the call. Acknowledge repeated deletes. Send a signed terminal event even when the operator ends an already-connected call. PAI closes its local microphone and peer immediately, even if this request fails.

## Lifecycle events

Send JSON to the exact eventUrl from provision. Shape: `{ version: 1, id, callId, type, occurredAt, durationSeconds?, outcome? }`. IDs are UUIDs and remain unchanged on retries. Lifecycle types are `connected`, `completed`, `failed`, and `cancelled`. Use ISO 8601 UTC for occurredAt, 0–600 seconds for durationSeconds, and a short non-sensitive outcome.

Set `X-PAI-Timestamp` to current Unix seconds and `X-PAI-Signature` to `sha256=<lowercase hex>`, using HMAC-SHA256 over the bytes of `timestamp + "." + rawBody`. Re-sign retries with a fresh timestamp. PAI rejects over-five-minute skew, deduplicates by event ID, and prevents later events from replacing a terminal state. An acknowledged duplicate returns 200. The service should retry transient transport and 5xx errors, not other 4xx errors.

A fake service used by the local smoke check validates provisioning and signed state transitions. It does not return a working media answer or connect to Deepgram, Gemini or TTS.

## Live call behavior

- Handle caller-initiated inquiries within the current conversation. Record a callback request for its specific purpose if the caller asks for one. An inbound conversation or inquiry does not grant permission for separate promotional campaigns.
- For questions outside the agent’s scope or an explicit request for a person, route the current conversation to the configured senior sales queue. If no representative is available, offer to record a follow-up request and confirm only after the request is saved.
- When a caller asks to stop future promotional calls, record the workspace’s Do Not Call request against the number. Before live promotional dispatch, check workspace Do Not Call, telecom preferences and applicable registered consent. End-to-end transfer and voice-triggered opt-out recording require live telephony integration.

## Synthetic campaign rehearsals

The dashboard may include a `rehearsal` field in session provisioning. Supported values are `digital_gold`, `digital_silver`, `mutual_funds`, `unknown`, and `hindi_gold`. Scenarios start the agent’s opening automatically and use fixed synthetic context. The dashboard sends no customer record or phone number. Omit the field for the original browser test behavior.

The voice service advertises `en-hi` when its configured Deepgram model supports Nova-3 multilingual recognition. Pipecat uses Cartesia Sonic 3.6 over HTTPS for this preset and routes each response using its first spoken word. Write Hindi in Devanagari and begin Hinglish turns with a Devanagari word. Deploy the updated voice service before using the new preset or rehearsal controls in the dashboard.

## Browser test recordings

When a private bucket is configured with `GCS_CALL_RECORDINGS_BUCKET`, the voice service advertises `recordings: true`. PAI sends `capture: true` only for a browser test where the operator opted in. Keep these calls and transcripts synthetic.

For text without audio storage, send `transcriptOnly: true` instead. This mode collects turn events without installing the recorder. Sending both flags is invalid. Omit both for call details only. Choose a mode before each session. Transcripts contain up to 120 turns with a shared 7,500-byte text budget and 1,000 characters per turn.

The service sends a separate signed `artifacts` event with the same event IDs and signature rules. It includes `recordingObjectKey` (`browser-tests/<call UUID>.wav`) and/or a `transcript` array of `{speaker, text, interrupted}` turns. Artifacts can arrive after the terminal event. PAI verifies the call's capture request, resolves the workspace from the stored call and saves the first available artifact of each kind. A recording upload failure can still leave a transcript.

Recording playback is authorized against the active workspace and the call row before PAI streams the media from the authenticated voice service. The browser never receives service credentials or a public bucket URL. Deploy the updated dashboard before enabling the bucket in Cloud Run.
