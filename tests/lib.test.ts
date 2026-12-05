import assert from "node:assert/strict";
import { test } from "node:test";
import { passwordStrengthScore, strengthLabel } from "@/components/auth/password-strength";
import { mapAuthError } from "@/lib/auth-errors";
import { compareSemver } from "@/lib/extension-semver";
import {
  decodeLibraryOffsetCursor,
  encodeLibraryOffsetCursor,
  glossFromMeaningJson,
  parseLibraryListLimit,
} from "@/lib/library-api";
import { buildSourceLangProbeOrder } from "@/lib/translate-source-lang-ranking";
import { getCalendarDatesEndingToday, instantToCalendarDate, isValidIanaTimeZone } from "@/lib/user-calendar";

test("compareSemver compares numerically, not lexically", () => {
  assert.equal(compareSemver("0.0.9", "0.0.80"), -1);
  assert.equal(compareSemver("1.2", "1.2.0"), 0);
  assert.equal(compareSemver("2.0.0", "1.9.9"), 1);
});

test("library cursor round-trips and rejects garbage", () => {
  assert.equal(decodeLibraryOffsetCursor(encodeLibraryOffsetCursor(150)), 150);
  assert.equal(decodeLibraryOffsetCursor("not-a-cursor"), 0);
  assert.equal(decodeLibraryOffsetCursor(null), 0);
});

test("library page size is clamped", () => {
  assert.equal(parseLibraryListLimit("500"), 50);
  assert.equal(parseLibraryListLimit("-1"), 50);
  assert.equal(parseLibraryListLimit("10"), 10);
});

test("gloss falls back to an empty string", () => {
  assert.equal(glossFromMeaningJson({ translation: " hello " }), "hello");
  assert.equal(glossFromMeaningJson(null), "");
});

test("source language order is deduplicated and ranked first", () => {
  const order = buildSourceLangProbeOrder({
    sourceLangPercentage: [{ lang: "DE", percent: 70 }, { lang: "en", percent: 30 }],
    sourceLangMix: [],
    fallbackChain: ["en", "fr"],
  });
  assert.deepEqual(order, ["de", "en", "fr"]);
});

test("calendar days follow the user's time zone", () => {
  assert.equal(isValidIanaTimeZone("Europe/Berlin"), true);
  assert.equal(isValidIanaTimeZone("Mars/Olympus"), false);
  assert.equal(instantToCalendarDate("2026-01-01T23:30:00Z", "Europe/Berlin"), "2026-01-02");
  assert.equal(getCalendarDatesEndingToday("UTC", 7).length, 7);
});

test("auth errors are mapped to readable text", () => {
  assert.equal(mapAuthError("Invalid login credentials"), "Incorrect email or password.");
  assert.equal(mapAuthError("something else"), "something else");
});

test("password strength", () => {
  assert.equal(passwordStrengthScore("Abcdef1!"), 5);
  assert.equal(strengthLabel(1), "Weak");
  assert.equal(strengthLabel(5), "Strong");
});
