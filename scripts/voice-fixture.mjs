import { createServer } from "node:http";
import { once } from "node:events";

// Used only after verifyFixture() has checked the app and disposable database.
export async function startVoiceFixture(handleSession) {
  const url = new URL(process.env.VOICE_SERVICE_URL);
  const token = process.env.VOICE_SERVICE_TOKEN;
  if (url.protocol !== "http:" || !["localhost", "127.0.0.1"].includes(url.hostname) ||
      !url.port || !token || token.length < 32) throw Error("Local voice fixture required");

  const server = createServer((req, res) => {
    if (req.headers.authorization !== "Bearer " + token) return res.writeHead(401).end();
    if (req.method === "GET" && req.url === "/v1/test-presets") {
      return res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({
        version: 1, controls: true, languages: ["en-IN", "hi-IN", "en-hi"], stt: { provider: "deepgram", model: "test-model" },
        llm: { provider: "gemini", model: "test-model" }, tts: { provider: "cartesia", voice: "default" },
        ttsProviders: ["cartesia", "elevenlabs"].map(id => ({
          id, label: id === "cartesia" ? "Cartesia" : "ElevenLabs", defaultVoice: "default",
          voices: [{ id: "default", label: "Default voice" }],
        })),
      }));
    }
    if (!handleSession) return res.writeHead(404).end();
    handleSession(req, res).catch(() => res.destroy());
  });
  server.listen(Number(url.port), url.hostname);
  await once(server, "listening");
  return async () => {
    const closed = once(server, "close");
    server.close();
    server.closeAllConnections();
    await closed;
  };
}
