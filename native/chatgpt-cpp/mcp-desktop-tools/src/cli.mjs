import { spawn } from "node:child_process";
import { pathToFileURL } from "node:url";

export function requiresConfirmation(tool) {
  return tool?.annotations?.readOnlyHint !== true;
}

export function prepareToolArguments(tool, supplied, confirmed) {
  if (!supplied || typeof supplied !== "object" || Array.isArray(supplied)) {
    throw new TypeError("Tool arguments must be a JSON object.");
  }
  if (requiresConfirmation(tool) && !confirmed) {
    throw new Error("Blocked: this tool is not explicitly marked read-only. Re-run with --confirm after reviewing its description and arguments.");
  }
  return requiresConfirmation(tool) ? { ...supplied, confirm: true } : supplied;
}

// cmd.exe is required to launch npm's .cmd shims on Windows. Quote each
// validated token so executable paths containing spaces remain usable.
export function createSpawnOptions(command, args, platform = process.platform) {
  if (platform !== "win32") {
    return { stdio: ["pipe", "pipe", "pipe"], windowsHide: true, shell: false };
  }
  const safeToken = /^[A-Za-z0-9_.:\\/ -]+$/;
  if (!safeToken.test(command) || args.some(arg => !safeToken.test(arg))) {
    throw new Error("Windows command and arguments must not contain quotes or shell metacharacters.");
  }
  return { stdio: ["pipe", "pipe", "pipe"], windowsHide: true, shell: true };
}

export function createSpawnInvocation(command, args, platform = process.platform) {
  const options = createSpawnOptions(command, args, platform);
  if (platform !== "win32") return { command, args, options };
  return { command: `"${command}"`, args: args.map(arg => `"${arg}"`), options };
}

export function parseJsonRpcMessage(line) {
  let message;
  try { message = JSON.parse(line); } catch {
    throw new Error("Nuphus MCP returned a non-JSON stdout line.");
  }
  if (!message || typeof message !== "object" || Array.isArray(message)) {
    throw new Error("Nuphus MCP returned a malformed JSON-RPC message.");
  }
  if (message.jsonrpc !== "2.0") {
    throw new Error("Nuphus MCP returned a message without JSON-RPC 2.0 version.");
  }
  if (message.id === undefined) {
    if (typeof message.method !== "string" || !message.method) {
      throw new Error("Nuphus MCP returned a malformed JSON-RPC notification.");
    }
    return message;
  }
  if (!(typeof message.id === "string" || Number.isSafeInteger(message.id))) {
    throw new Error("Nuphus MCP returned an invalid JSON-RPC response id.");
  }
  const hasResult = Object.hasOwn(message, "result");
  const hasError = Object.hasOwn(message, "error");
  if (hasResult === hasError) {
    throw new Error("Nuphus MCP returned a response with exactly one of result or error required.");
  }
  if (hasError && (!message.error || typeof message.error !== "object" || Array.isArray(message.error) || !Number.isInteger(message.error.code) || typeof message.error.message !== "string")) {
    throw new Error("Nuphus MCP returned a malformed JSON-RPC error object.");
  }
  return message;
}

class StdioMcpClient {
  constructor(command, args) {
    const invocation = createSpawnInvocation(command, args);
    this.child = spawn(invocation.command, invocation.args, invocation.options);
    this.nextId = 1;
    this.pending = new Map();
    this.buffer = "";
    this.stderr = "";
    this.failed = false;
    this.child.stdout.setEncoding("utf8");
    this.child.stdout.on("data", chunk => this.onData(chunk));
    this.child.stderr.setEncoding("utf8");
    this.child.stderr.on("data", chunk => { this.stderr = (this.stderr + chunk).slice(-8000); });
    this.child.on("error", error => this.fail(error));
    this.child.on("exit", (code, signal) => this.rejectAll(new Error("Nuphus MCP exited (code=" + code + ", signal=" + signal + "). " + this.stderr)));
  }

  onData(chunk) {
    this.buffer += chunk;
    let newline;
    while ((newline = this.buffer.indexOf("\n")) >= 0) {
      const line = this.buffer.slice(0, newline).trim();
      this.buffer = this.buffer.slice(newline + 1);
      if (!line) continue;
      let message;
      try { message = parseJsonRpcMessage(line); } catch (error) {
        this.fail(error);
        return;
      }
      if (message.id !== undefined && this.pending.has(message.id)) {
        const pending = this.pending.get(message.id);
        this.pending.delete(message.id);
        clearTimeout(pending.timer);
        if (Object.hasOwn(message, "error")) pending.reject(new Error(message.error.message || "MCP request failed."));
        else pending.resolve(message.result);
      }
    }
  }

  request(method, params = {}, timeoutMs = 20000) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error("Timed out waiting for MCP method " + method + "."));
      }, timeoutMs);
      this.pending.set(id, { resolve, reject, timer });
      this.child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n", error => {
        if (error) {
          clearTimeout(timer);
          this.pending.delete(id);
          reject(error);
        }
      });
    });
  }

  notify(method, params = {}) {
    this.child.stdin.write(JSON.stringify({ jsonrpc: "2.0", method, params }) + "\n");
  }

  async connect() {
    const result = await this.request("initialize", {
      protocolVersion: "2024-11-05",
      capabilities: {},
      clientInfo: { name: "chatgpt-cpp-mcp-desktop-tools", version: "0.1.0" }
    });
    this.notify("notifications/initialized");
    return result;
  }

  async close() {
    for (const pending of this.pending.values()) {
      clearTimeout(pending.timer);
      pending.reject(new Error("MCP client closed."));
    }
    this.pending.clear();
    if (!this.child.killed) this.child.kill();
  }

  rejectAll(error) {
    for (const pending of this.pending.values()) {
      clearTimeout(pending.timer);
      pending.reject(error);
    }
    this.pending.clear();
  }

  fail(error) {
    if (this.failed) return;
    this.failed = true;
    this.rejectAll(error);
    if (!this.child.killed) this.child.kill();
  }
}

export function parseArgs(argv) {
  const command = argv[0] || "help";
  const rest = argv.slice(1);
  if (command === "list") return { command };
  if (command === "call") {
    const name = rest[0];
    if (!name) throw new Error("Usage: node src/cli.mjs call <tool-name> '<json-object>' [--confirm]");
    const confirm = rest.includes("--confirm");
    const json = rest.filter((v, i) => i > 0 && v !== "--confirm").join(" ") || "{}";
    let args;
    try { args = JSON.parse(json); } catch { throw new Error("Tool arguments are not valid JSON."); }
    if (!args || typeof args !== "object" || Array.isArray(args)) throw new Error("Tool arguments must be a JSON object.");
    return { command, name, args, confirm };
  }
  return { command: "help" };
}

export async function run(argv = process.argv.slice(2), env = process.env) {
  const parsed = parseArgs(argv);
  if (parsed.command === "help") {
    process.stdout.write("MCP Desktop Tools\n  list\n  call <tool-name> '<json-object>' [--confirm]\n\nWrite-capable tools require --confirm. Nuphus strict confirmation is always enabled.\n");
    return 0;
  }
  const command = env.NUPHUS_MCP_COMMAND || "nuphus-mcp";
  const serverArgs = (env.NUPHUS_MCP_ARGS || "--confirm-write").split(/\s+/).filter(Boolean);
  const client = new StdioMcpClient(command, serverArgs);
  try {
    await client.connect();
    const response = await client.request("tools/list");
    const tools = Array.isArray(response?.tools) ? response.tools : [];
    if (parsed.command === "list") {
      process.stdout.write(JSON.stringify(tools.map(tool => ({
        name: tool.name,
        description: tool.description || "",
        readOnly: tool.annotations?.readOnlyHint === true,
        requiresConfirmation: requiresConfirmation(tool),
        inputSchema: tool.inputSchema || {}
      })), null, 2) + "\n");
      return 0;
    }
    const tool = tools.find(item => item.name === parsed.name);
    if (!tool) throw new Error("Unknown Nuphus tool: " + parsed.name + ". Run the list command first.");
    const args = prepareToolArguments(tool, parsed.args, parsed.confirm);
    const result = await client.request("tools/call", { name: parsed.name, arguments: args }, 60000);
    process.stdout.write(JSON.stringify(result, null, 2) + "\n");
    if (result?.isError) return 2;
    return 0;
  } finally {
    await client.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  run().then(code => { process.exitCode = code; }).catch(error => {
    process.stderr.write("MCP Desktop Tools: " + error.message + "\n");
    process.exitCode = 1;
  });
}
