import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { run, createSpawnOptions, createSpawnInvocation, parseJsonRpcMessage, prepareToolArguments, requiresConfirmation } from "../src/cli.mjs";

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

test("Windows .cmd launch quotes paths with spaces and rejects shell syntax", () => {
  assert.equal(createSpawnOptions("nuphus-mcp", ["--confirm-write"], "win32").shell, true);
  assert.equal(createSpawnOptions("nuphus-mcp", ["--confirm-write"], "linux").shell, false);
  const invocation = createSpawnInvocation("C:\\Program Files\\nodejs\\node.exe", ["C:\\Temp\\mcp fake\\server.mjs"], "win32");
  assert.equal(invocation.command, '"C:\\Program Files\\nodejs\\node.exe"');
  assert.deepEqual(invocation.args, ['"C:\\Temp\\mcp fake\\server.mjs"']);
  assert.throws(() => createSpawnInvocation("nuphus-mcp", ["--confirm-write & whoami"], "win32"), /shell metacharacters/);
  assert.throws(() => createSpawnInvocation('bad"command', [], "win32"), /shell metacharacters/);
});

test("JSON-RPC parser rejects null, malformed envelopes, and ambiguous responses", () => {
  for (const line of ["null", "[]", "{}", '{"jsonrpc":"1.0","id":1,"result":{}}', '{"jsonrpc":"2.0","id":1}', '{"jsonrpc":"2.0","id":1,"result":{},"error":{"code":-1,"message":"bad"}}', '{"jsonrpc":"2.0","id":1,"error":{"code":"x","message":"bad"}}']) {
    assert.throws(() => parseJsonRpcMessage(line));
  }
});

test("JSON-RPC parser accepts valid result and error envelopes", () => {
  assert.deepEqual(parseJsonRpcMessage('{"jsonrpc":"2.0","id":3,"result":{"tools":[]}}').result, { tools: [] });
  assert.equal(parseJsonRpcMessage('{"jsonrpc":"2.0","id":3,"error":{"code":-1,"message":"bad"}}').error.code, -1);
});

test("fake server malformed response rejects pending request and closes child", async () => {
  const dir = await mkdtemp(join(tmpdir(), "mcp-fake-server-"));
  const server = join(dir, "server.mjs");
  await writeFile(server, `import readline from "node:readline";\nconst rl=readline.createInterface({input:process.stdin});\nrl.on("line",line=>{const q=JSON.parse(line);if(q.method==="initialize")process.stdout.write(JSON.stringify({jsonrpc:"2.0",id:q.id,result:{protocolVersion:"2024-11-05",capabilities:{},serverInfo:{name:"fake",version:"1"}}})+"\\n");else if(q.method==="tools/list")process.stdout.write("null\\n");});\n`);
  try {
    await assert.rejects(run(["list"], { NUPHUS_MCP_COMMAND: process.execPath, NUPHUS_MCP_ARGS: server }), /malformed JSON-RPC/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("fake server response missing result and error is rejected instead of succeeding", async () => {
  const dir = await mkdtemp(join(tmpdir(), "mcp-fake-missing-envelope-"));
  const server = join(dir, "server.mjs");
  await writeFile(server, `import readline from "node:readline";\nconst rl=readline.createInterface({input:process.stdin});\nrl.on("line",line=>{const q=JSON.parse(line);if(q.method==="initialize")process.stdout.write(JSON.stringify({jsonrpc:"2.0",id:q.id,result:{protocolVersion:"2024-11-05",capabilities:{},serverInfo:{name:"fake",version:"1"}}})+"\\n");else if(q.method==="tools/list")process.stdout.write(JSON.stringify({jsonrpc:"2.0",id:q.id})+"\\n");});\n`);
  try {
    await assert.rejects(run(["list"], { NUPHUS_MCP_COMMAND: process.execPath, NUPHUS_MCP_ARGS: server }), /exactly one of result or error/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
