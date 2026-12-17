import assert from "node:assert/strict";
import test from "node:test";
import { leadSearchPattern, readAudienceFilters } from "./filters";

test("directory and campaign searches normalize formatted phones and keep LIKE metacharacters literal", () => {
  assert.equal(leadSearchPattern("+91 (98765) 432-10"), "%919876543210%");
  assert.equal(leadSearchPattern("Riya   Synthetic"), "%Riya Synthetic%");
  assert.equal(leadSearchPattern("a_b%\\one@example.test"), "%a\\_b\\%\\\\one@example.test%");
  assert.equal(leadSearchPattern("user+91@example.test"), "%user+91@example.test%");
});

test("a blank live search clears just the query without dropping other filters", () => {
  assert.deepEqual(readAudienceFilters({ q: "   ", stage: "new" }), { stage: "new" });
  assert.throws(() => readAudienceFilters({ q: ["first", "second"] }));
});
