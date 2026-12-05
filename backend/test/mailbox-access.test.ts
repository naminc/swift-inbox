import assert from "node:assert/strict";
import test from "node:test";
import {
  createMailboxCapability,
  verifyMailboxCapability
} from "../src/services/mailbox-access.service";

test("mailbox capability is random and stored as a hash", () => {
  const first = createMailboxCapability();
  const second = createMailboxCapability();

  assert.match(first.token, /^[a-f0-9]{64}$/);
  assert.notEqual(first.token, second.token);
  assert.notEqual(first.token, first.tokenHash);
  assert.equal(verifyMailboxCapability(first.token, first.tokenHash), true);
});

test("missing or incorrect capability cannot access an inbox", () => {
  const { token, tokenHash } = createMailboxCapability();

  assert.equal(verifyMailboxCapability(undefined, tokenHash), false);
  assert.equal(verifyMailboxCapability("invalid", tokenHash), false);
  assert.equal(
    verifyMailboxCapability(createMailboxCapability().token, tokenHash),
    false
  );
  assert.equal(verifyMailboxCapability(token.toUpperCase(), tokenHash), false);
});
