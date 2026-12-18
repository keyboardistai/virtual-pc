import test from "node:test";
import assert from "node:assert/strict";
import { prepareToolArguments, requiresConfirmation } from "../src/cli.mjs";

test("read-only annotation is the only no-confirmation path", () => {
  assert.equal(requiresConfirmation({ annotations: { readOnlyHint: true } }), false);
  assert.equal(requiresConfirmation({ annotations: { destructiveHint: false } }), true);
  assert.equal(requiresConfirmation({ annotations: {} }), true);
  assert.equal(requiresConfirmation({}), true);
});

test("write-capable tools fail closed without explicit confirmation", () => {
  const tool = { name: "desktop_input", annotations: { destructiveHint: true } };
  assert.throws(() => prepareToolArguments(tool, { mode: "type" }, false), /Blocked/);
});

test("confirmed writes include Nuphus strict-confirm argument", () => {
  const tool = { name: "desktop_input", annotations: { destructiveHint: true } };
  assert.deepEqual(prepareToolArguments(tool, { mode: "type" }, true), { mode: "type", confirm: true });
});

test("read-only calls do not receive a confirmation field", () => {
  const tool = { name: "desktop_screenshot", annotations: { readOnlyHint: true } };
  assert.deepEqual(prepareToolArguments(tool, {}, false), {});
});

test("tool arguments must be an object", () => {
  const tool = { annotations: { readOnlyHint: true } };
  assert.throws(() => prepareToolArguments(tool, [], false), /JSON object/);
});
