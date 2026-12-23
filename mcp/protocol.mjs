/**
 * Zero-dependency Model Context Protocol (MCP) stdio JSON-RPC 2.0 server.
 * Speaks newline-delimited JSON (NDJSON) over stdin/stdout per the MCP stdio spec.
 * Redirects console.log/info/debug/warn to stderr so tool/compiler logs never corrupt stdout.
 */
import readline from 'node:readline';

const SUPPORTED_VERSIONS = new Set(['2025-03-26', '2024-11-05']);

export class McpStdioServer {
  constructor({ name, version, instructions = '' }) {
    this.serverInfo = { name, version };
    this.instructions = instructions;
    this.tools = new Map();
    this.resources = new Map();
    this.prompts = new Map();
    this._rawWrite = process.stdout.write.bind(process.stdout);
  }

  registerTool(definition, handler) {
    this.tools.set(definition.name, { definition, handler });
  }

  registerResource(definition, reader) {
    this.resources.set(definition.uri, { definition, reader });
  }

  registerPrompt(definition, getter) {
    this.prompts.set(definition.name, { definition, getter });
  }

  _send(msg) {
    this._rawWrite(JSON.stringify(msg) + '\n');
  }

  _sendResult(id, result) {
    this._send({ jsonrpc: '2.0', id, result });
  }

  _sendError(id, code, message, data = undefined) {
    const error = data === undefined ? { code, message } : { code, message, data };
    this._send({ jsonrpc: '2.0', id, error });
  }

  async _handleMessage(msg) {
    if (!msg || typeof msg !== 'object') return;
    const { id, method, params = {} } = msg;
    const isNotification = id === undefined || id === null;

    if (!method || typeof method !== 'string') {
      if (!isNotification) this._sendError(id, -32600, 'Invalid Request: missing method');
      return;
    }

    try {
      if (method === 'initialize') {
        const requested = String(params?.protocolVersion || '');
        const protocolVersion = SUPPORTED_VERSIONS.has(requested) ? requested : '2024-11-05';
        const result = {
          protocolVersion,
          capabilities: {
            tools: { listChanged: false },
            resources: { subscribe: false, listChanged: false },
            prompts: { listChanged: false },
          },
          serverInfo: this.serverInfo,
          ...(this.instructions ? { instructions: this.instructions } : {}),
        };
        if (!isNotification) this._sendResult(id, result);
        return;
      }

      if (method === 'notifications/initialized' || method === 'notifications/cancelled') {
        return;
      }

      if (method === 'ping') {
        if (!isNotification) this._sendResult(id, {});
        return;
      }

      if (method === 'tools/list') {
        const tools = [...this.tools.values()].map((t) => t.definition);
        if (!isNotification) this._sendResult(id, { tools });
        return;
      }

      if (method === 'tools/call') {
        const toolName = params?.name;
        const entry = this.tools.get(toolName);
        if (!entry) {
          if (!isNotification) this._sendError(id, -32602, `Unknown tool: ${toolName}`);
          return;
        }
        try {
          const out = await entry.handler(params?.arguments || {});
          const normalized = Array.isArray(out?.content)
            ? out
            : { content: [{ type: 'text', text: typeof out === 'string' ? out : JSON.stringify(out, null, 2) }] };
          if (!isNotification) this._sendResult(id, normalized);
        } catch (err) {
          const errText = err instanceof Error ? `${err.message}${err.stack ? `\n${err.stack}` : ''}` : String(err);
          if (!isNotification) {
            this._sendResult(id, {
              isError: true,
              content: [{ type: 'text', text: `Tool "${toolName}" failed: ${errText}` }],
            });
          }
        }
        return;
      }

      if (method === 'resources/list') {
        const resources = [...this.resources.values()].map((r) => r.definition);
        if (!isNotification) this._sendResult(id, { resources });
        return;
      }

      if (method === 'resources/read') {
        const uri = params?.uri;
        const entry = this.resources.get(uri);
        if (!entry) {
          if (!isNotification) this._sendError(id, -32602, `Unknown resource URI: ${uri}`);
          return;
        }
        const text = await entry.reader();
        if (!isNotification) {
          this._sendResult(id, {
            contents: [{ uri, mimeType: entry.definition.mimeType || 'application/json', text }],
          });
        }
        return;
      }

      if (method === 'prompts/list') {
        const prompts = [...this.prompts.values()].map((p) => p.definition);
        if (!isNotification) this._sendResult(id, { prompts });
        return;
      }

      if (method === 'prompts/get') {
        const name = params?.name;
        const entry = this.prompts.get(name);
        if (!entry) {
          if (!isNotification) this._sendError(id, -32602, `Unknown prompt: ${name}`);
          return;
        }
        const result = await entry.getter(params?.arguments || {});
        if (!isNotification) this._sendResult(id, result);
        return;
      }

      if (!isNotification) {
        this._sendError(id, -32601, `Method not found: ${method}`);
      }
    } catch (err) {
      if (!isNotification) {
        this._sendError(id, -32603, err instanceof Error ? err.message : String(err));
      }
    }
  }

  start({ onClose } = {}) {
    // Guard stdout so compiler/Three.js console output never breaks JSON-RPC framing.
    const toStderr = (...args) => {
      const line = args.map((a) => (typeof a === 'string' ? a : JSON.stringify(a))).join(' ');
      process.stderr.write(`[mcp] ${line}\n`);
    };
    console.log = toStderr;
    console.info = toStderr;
    console.debug = toStderr;
    console.warn = toStderr;

    const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
    const queue = [];
    let processing = false;

    const drain = async () => {
      if (processing) return;
      processing = true;
      while (queue.length) {
        const line = queue.shift();
        if (!line.trim()) continue;
        let msg;
        try {
          msg = JSON.parse(line);
        } catch (err) {
          this._sendError(null, -32700, `Parse error: ${err.message}`);
          continue;
        }
        await this._handleMessage(msg);
      }
      processing = false;
    };

    rl.on('line', (line) => {
      queue.push(line);
      drain();
    });

    const shutdown = () => {
      if (onClose) {
        try { onClose(); } catch {}
      }
    };
    rl.on('close', shutdown);
    process.on('SIGINT', () => { shutdown(); process.exit(0); });
    process.on('SIGTERM', () => { shutdown(); process.exit(0); });
  }
}
