import assert from "node:assert/strict";
import test from "node:test";
import { randomUUID } from "node:crypto";
import { campaignCommand, campaignDraft } from "./contract";

const draft = {
  requestId: randomUUID(), agentRevisionId: randomUUID(), name: "  Test campaign  ",
  product: "demat", restrictToImports: true,
};

test("campaign retry identifiers are stable across UUID casing", () => {
  const original = campaignDraft.parse(draft);
  assert.equal(original.name, "Test campaign");
  assert.deepEqual(campaignDraft.parse({
    ...draft, requestId: draft.requestId.toUpperCase(), agentRevisionId: draft.agentRevisionId.toUpperCase(),
  }), original);
});

test("campaigns reject invalid text in drafts and audience filters", () => {
  for (const patch of [{ name: "bad\0name" }, { description: "bad\0text" }, { audienceFilters: { q: "bad\0search" } }]) {
    assert.equal(campaignDraft.safeParse({ ...draft, ...patch }).success, false);
  }
});

test("dry run schedules accept open windows and reject inverted or ambiguous times", () => {
  const schedule = { action: "schedule", id: randomUUID(), version: 0, startsAt: "2030-01-01T01:00:00Z", endsAt: null };
  assert.ok(campaignCommand.safeParse(schedule).success);
  assert.ok(!campaignCommand.safeParse({ ...schedule, endsAt: schedule.startsAt }).success);
  assert.ok(!campaignCommand.safeParse({ ...schedule, endsAt: "2029-12-31T23:59:59Z" }).success);
  assert.ok(!campaignCommand.safeParse({ ...schedule, startsAt: "2030-01-01T01:00:00" }).success);
});
