import assert from "node:assert/strict";
import test from "node:test";
import {
  formatCountdown,
  parseRetryAfterSeconds,
  type RetryAfterData,
} from "./rateLimitCountdown.ts";

function responseWithRetryAfter(value: string | null) {
  return {
    headers: {
      get(name: string) {
        return name.toLowerCase() === "retry-after" ? value : null;
      },
    },
  };
}

test("uses retryAfterSeconds from the response body and rounds up", () => {
  assert.equal(
    parseRetryAfterSeconds(responseWithRetryAfter("30"), {
      retryAfterSeconds: 12.2,
    }),
    13,
  );
});

test("falls back to a numeric Retry-After header", () => {
  assert.equal(
    parseRetryAfterSeconds(responseWithRetryAfter("45"), {}),
    45,
  );
});

test("uses the header when the body retryAfterSeconds value is invalid", () => {
  const invalidValues: RetryAfterData["retryAfterSeconds"][] = [
    0,
    -1,
    Number.NaN,
    Number.POSITIVE_INFINITY,
    "12",
  ];

  for (const retryAfterSeconds of invalidValues) {
    assert.equal(
      parseRetryAfterSeconds(responseWithRetryAfter("20"), {
        retryAfterSeconds,
      }),
      20,
    );
  }
});

test("returns null when body and header contain no valid wait", () => {
  assert.equal(parseRetryAfterSeconds(responseWithRetryAfter(null), {}), null);
  assert.equal(
    parseRetryAfterSeconds(responseWithRetryAfter("not-a-number"), {
      retryAfterSeconds: 0,
    }),
    null,
  );
});

test("rejects malformed, non-positive, fractional, and unsafe header values", () => {
  const invalidHeaders = [
    "",
    "0",
    "-5",
    "1.5",
    "10seconds",
    "9007199254740992",
  ];

  for (const header of invalidHeaders) {
    assert.equal(
      parseRetryAfterSeconds(responseWithRetryAfter(header), {}),
      null,
      `expected ${JSON.stringify(header)} to be rejected`,
    );
  }
});

test("formats countdowns in seconds below one minute", () => {
  assert.equal(formatCountdown(0), "0 s");
  assert.equal(formatCountdown(1), "1 s");
  assert.equal(formatCountdown(59), "59 s");
});

test("formats countdowns in minutes with remaining seconds", () => {
  assert.equal(formatCountdown(60), "1 min");
  assert.equal(formatCountdown(61), "1 min 1 s");
  assert.equal(formatCountdown(125), "2 min 5 s");
});

test("rounds fractional seconds up and clamps invalid or negative values", () => {
  assert.equal(formatCountdown(1.1), "2 s");
  assert.equal(formatCountdown(-3), "0 s");
  assert.equal(formatCountdown(Number.NaN), "0 s");
});
