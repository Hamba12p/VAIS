import { test } from "node:test";
import assert from "node:assert/strict";
import { enquiryLimits, readEnquiry } from "../lib/contact-enquiry";

function sample(overrides: Record<string, string> = {}) {
  const form = new FormData();
  for (const [key, value] of Object.entries({
    name: " Synthetic Tester ", email: "tester@example.test", organisation: " Example Organisation ",
    type: "Enterprise", message: "A synthetic enquiry for local validation only.",
    outcome: "Inspect a workflow.", consent: "yes", ...overrides,
  })) form.set(key, value);
  return form;
}

test("validates and forwards only approved trimmed fields", () => {
  const form = sample({ website: "", unrelated: "do not forward" });
  assert.deepEqual(readEnquiry(form), {
    name: "Synthetic Tester", email: "tester@example.test", organisation: "Example Organisation",
    type: "Enterprise", message: "A synthetic enquiry for local validation only.",
    outcome: "Inspect a workflow.", consent: true,
  });
});

test("requires organisation, outcome and explicit consent", () => {
  for (const key of ["organisation", "outcome", "consent"]) {
    const form = sample();
    form.delete(key);
    assert.equal(readEnquiry(form), null, key);
  }
  assert.equal(readEnquiry(sample({ consent: "no" })), null);
});

test("rejects invalid email, category, trimmed minimum and maximum lengths", () => {
  assert.equal(readEnquiry(sample({ email: "invalid@address" })), null);
  assert.equal(readEnquiry(sample({ type: "unknown" })), null);
  assert.equal(readEnquiry(sample({ message: "   " })), null);
  assert.equal(readEnquiry(sample({ outcome: "x".repeat(enquiryLimits.outcome.max + 1) })), null);
});
