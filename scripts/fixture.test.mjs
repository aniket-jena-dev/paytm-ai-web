import test from "node:test";
import assert from "node:assert/strict";
import { fixtureProof } from "./fixture.mjs";

test("fixture writes reject the live proxy, cloud connector and unmarked databases", () => {
  const config = { DATABASE_URL: "postgres://localhost:55589/qa", PAI_FIXTURE_TOKEN: "b".repeat(64) };
  assert.equal(fixtureProof("nonce", config).length, 64);
  for (const override of [{ PAI_CLOUD_SQL: "{}" }, { PAI_FIXTURE_TOKEN: "" },
    { DATABASE_URL: "postgres://localhost:5433/pai" }, { DATABASE_URL: "postgres://localhost:55589/pai" },
    { DATABASE_URL: "postgres://localhost:55589/qa?host=other" }]) {
    assert.throws(() => fixtureProof("nonce", { ...config, ...override }));
  }
});
