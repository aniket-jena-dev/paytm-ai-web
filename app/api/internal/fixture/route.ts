import { fixtureProof } from "@/scripts/fixture.mjs";

export async function POST(request: Request) {
  if (!process.env.PAI_FIXTURE_TOKEN || !["localhost", "127.0.0.1"].includes(new URL(request.url).hostname) ||
      request.headers.get("content-length") !== "36") return new Response(null, { status: 404 });
  try {
    const nonce = await request.text();
    if (/^[0-9a-f-]{36}$/.test(nonce)) return new Response(fixtureProof(nonce));
  } catch { /* Fail closed outside a disposable test environment. */ }
  return new Response(null, { status: 404 });
}
