import { defineConfig } from 'vite';
import path from 'node:path';
import fs from 'node:fs';
import net from 'node:net';
import crypto from 'node:crypto';
import { execFile, spawn, spawnSync } from 'node:child_process';
import { compositionItem, safeSkillId, slugifySkillId } from './src/composer/compositionRecipe.js';

const ROOT_DIR = import.meta.dirname;
const GODOT_BIN =
  process.env.GODOT_BIN ||
  (process.platform === 'darwin' ? '/Applications/Godot.app/Contents/MacOS/Godot' : 'godot');
const VERIFY_PROJECT_DIR = path.join(ROOT_DIR, 'godot_verify');
const EXPORT_DIR = process.env.VFX_EXPORT_DIR || path.join(ROOT_DIR, 'exports');
const LIVE_GODOT_PORT = Number(process.env.LIVE_GODOT_PORT) || 5179;
const SAVED_DIR = path.join(ROOT_DIR, 'saved_compositions');

function hasExplicitMissingGodotBin() {
  return (path.isAbsolute(GODOT_BIN) || GODOT_BIN.includes(path.sep)) && !fs.existsSync(GODOT_BIN);
}

let cachedGodotAvailable = null;
function isGodotAvailable() {
  if (hasExplicitMissingGodotBin()) return false;
  if (path.isAbsolute(GODOT_BIN) || GODOT_BIN.includes(path.sep)) return true;
  if (cachedGodotAvailable !== null) return cachedGodotAvailable;
  try {
    const res = spawnSync(GODOT_BIN, ['--version'], { stdio: 'ignore', timeout: 2500 });
    cachedGodotAvailable = !res.error && res.status === 0;
  } catch {
    cachedGodotAvailable = false;
  }
  return cachedGodotAvailable;
}

function writeFilesToDir(targetDir, files) {
  fs.rmSync(targetDir, { recursive: true, force: true });
  fs.mkdirSync(targetDir, { recursive: true });
  for (const file of files) {
    const rel = file.path.replace(/^\/+/, '');
    if (rel.includes('..')) throw new Error(`Invalid relative path: ${rel}`);
    const full = path.join(targetDir, rel);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    if (file.encoding === 'base64') {
      fs.writeFileSync(full, Buffer.from(file.content, 'base64'));
    } else {
      fs.writeFileSync(full, file.content, 'utf8');
    }
  }
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch (e) {
        reject(e);
      }
    });
    req.on('error', reject);
  });
}

function readSkill(file) {
  const { updatedAt, ...recipe } = JSON.parse(fs.readFileSync(file, 'utf8'));
  return compositionItem(recipe, updatedAt || fs.statSync(file).mtimeMs);
}

function writeSkill(file, item) {
  // Replace the JSON atomically so an interrupted save keeps the previous skill intact.
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify({ ...item.recipe, updatedAt: item.updatedAt }, null, 2));
  fs.renameSync(tmp, file);
}

export async function compositionsApi(req, res, directory = SAVED_DIR) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  const reply = (status, body) => {
    res.statusCode = status;
    res.end(JSON.stringify(body));
  };
  const fail = (status, error) => reply(status, { ok: false, error });
  const route = req.url.split('?')[0];
  try {
    fs.mkdirSync(directory, { recursive: true });
    if (route === '/' && req.method === 'GET') {
      const items = [];
      for (const file of fs.readdirSync(directory, { withFileTypes: true })) {
        if (!file.isFile() || file.name.startsWith('._') || !file.name.endsWith('.json')) continue;
        try {
          items.push(readSkill(path.join(directory, file.name)));
        } catch (err) {
          console.warn('Skipping invalid composition', file.name, err.message);
        }
      }
      return reply(200, { ok: true, items: items.sort((a, b) => b.updatedAt - a.updatedAt) });
    }
    if (req.method !== 'POST') return fail(405, 'METHOD_NOT_ALLOWED');
    if (!['/save', '/rename', '/delete'].includes(route)) return fail(404, 'NOT_FOUND');
    const body = await readJsonBody(req);
    const skillPath = (id) => path.join(directory, `${id}.json`);
    if (route === '/save') {
      const { recipe, overwrite = true } = body;
      const id = safeSkillId(recipe?.id) || slugifySkillId(recipe?.titleZh);
      const dest = skillPath(id);
      const item = compositionItem({ ...recipe, id });
      if (fs.existsSync(dest)) {
        if (!overwrite) return fail(409, 'EXISTS');
        if (readSkill(dest).kind !== item.kind) return fail(409, 'SCHEMA_MISMATCH');
      }
      writeSkill(dest, item);
      return reply(200, { ok: true, id, item });
    }

    const oldId = safeSkillId(route === '/rename' ? body.oldId : body.id);
    const src = skillPath(oldId);
    if (!oldId || !fs.existsSync(src) || !fs.lstatSync(src).isFile()) return fail(404, 'NOT_FOUND');
    if (route === '/delete') {
      fs.unlinkSync(src);
      return reply(200, { ok: true });
    }

    const id = safeSkillId(body.newId) || oldId;
    const dest = skillPath(id);
    if (id !== oldId && fs.existsSync(dest)) return fail(409, 'EXISTS');
    const { recipe } = readSkill(src);
    const titleZh = String(body.newTitleZh || '').trim() || recipe.titleZh;
    const item = compositionItem({ ...recipe, id, titleZh });
    writeSkill(dest, item);
    if (id !== oldId) fs.unlinkSync(src);
    return reply(200, { ok: true, id, item });
  } catch (err) {
    const invalid = err instanceof SyntaxError || err.message === 'INVALID_RECIPE';
    return fail(invalid ? 400 : 500, err.message);
  }
}

// Persistent local Godot 4.8 Metal 4.0 live viewport daemon manager
class LiveGodotDaemon {
  constructor() {
    this.proc = null;
    this.socket = null;
    this.starting = null;
    this.recvChunks = [];
    this.recvBytes = 0;
    this.expectedTotal = -1;
    this.queue = [];
    this.inflight = null;
  }

  async ensureReady() {
    if (this.socket && !this.socket.destroyed) return;
    if (this.starting) return this.starting;
    this.starting = this._startAndConnect().finally(() => {
      this.starting = null;
    });
    return this.starting;
  }

  async _startAndConnect() {
    if (hasExplicitMissingGodotBin()) {
      throw new Error(`Godot binary not found at ${GODOT_BIN} (set GODOT_BIN env var to configure)`);
    }
    // Try connecting first in case a daemon is already alive on port 5179
    try {
      await this._connectOnce(300);
      return;
    } catch {
      // Spawn new off-screen Metal 4.0 Godot 4.8 display process
    }

    if (!this.proc || this.proc.exitCode !== null) {
      this.proc = spawn(
        GODOT_BIN,
        [
          '--path',
          VERIFY_PROJECT_DIR,
          '--resolution',
          '1x1',
          '--position',
          '8,44',
          'res://live_godot_display.tscn',
        ],
        { stdio: ['ignore', 'ignore', 'ignore'] }
      );
      this.proc.on('exit', () => {
        this.proc = null;
        this._resetSocket(new Error('Live Godot display exited'));
      });
    }

    // Wait up to 8s for TCP server to listen
    const deadline = Date.now() + 8000;
    while (Date.now() < deadline) {
      try {
        await this._connectOnce(400);
        return;
      } catch {
        await new Promise((r) => setTimeout(r, 120));
      }
    }
    throw new Error('Timed out waiting for Godot 4.8 live display server on port 5179');
  }

  _connectOnce(timeoutMs) {
    return new Promise((resolve, reject) => {
      const sock = net.createConnection({ host: '127.0.0.1', port: LIVE_GODOT_PORT });
      sock.setNoDelay(true);
      const timer = setTimeout(() => {
        sock.destroy();
        reject(new Error('connect timeout'));
      }, timeoutMs);
      sock.once('connect', () => {
        clearTimeout(timer);
        this.socket = sock;
        this.recvChunks = [];
        this.recvBytes = 0;
        this.expectedTotal = -1;
        sock.on('data', (chunk) => this._onData(chunk));
        sock.on('error', (err) => this._resetSocket(err));
        sock.on('close', () => this._resetSocket(new Error('Godot display socket closed')));
        resolve();
      });
      sock.once('error', (err) => {
        clearTimeout(timer);
        reject(err);
      });
    });
  }

  _resetSocket(err) {
    if (this.socket) {
      this.socket.destroy();
      this.socket = null;
    }
    this.recvChunks = [];
    this.recvBytes = 0;
    this.expectedTotal = -1;
    if (this.inflight) {
      this.inflight.reject(err);
      this.inflight = null;
    }
    while (this.queue.length) {
      this.queue.shift().reject(err);
    }
  }

  _onData(chunk) {
    this.recvChunks.push(chunk);
    this.recvBytes += chunk.length;
    while (this.inflight && this.recvBytes >= 4) {
      if (this.expectedTotal < 0) {
        const merged = this.recvChunks.length === 1 ? this.recvChunks[0] : Buffer.concat(this.recvChunks, this.recvBytes);
        this.recvChunks = [merged];
        this.expectedTotal = merged.readUInt32LE(0);
      }
      if (this.recvBytes < 4 + this.expectedTotal) break;
      const full = this.recvChunks.length === 1 ? this.recvChunks[0] : Buffer.concat(this.recvChunks, this.recvBytes);
      const frameEnd = 4 + this.expectedTotal;
      const body = full.subarray(4, frameEnd);
      const rem = full.subarray(frameEnd);
      this.recvChunks = rem.length ? [rem] : [];
      this.recvBytes = rem.length;
      this.expectedTotal = -1;
      const metaLen = body.readUInt32LE(0);
      const metaJson = body.subarray(4, 4 + metaLen).toString('utf8');
      const imgBytes = body.subarray(4 + metaLen);
      let meta = { mime: 'image/jpeg' };
      try {
        meta = JSON.parse(metaJson);
      } catch {}
      const cur = this.inflight;
      this.inflight = null;
      cur.resolve({ meta, imgBytes });
      this._pump();
    }
  }

  _pump() {
    if (this.inflight || this.queue.length === 0 || !this.socket || this.socket.destroyed) return;
    // Drop stale intermediate frames if queue backed up
    while (this.queue.length > 1 && !this.queue[0].req.reload) {
      const dropped = this.queue.shift();
      dropped.reject(new Error('DROPPED_STALE_FRAME'));
    }
    this.inflight = this.queue.shift();
    this.socket.write(JSON.stringify(this.inflight.req) + '\n');
  }

  async renderFrame(req) {
    await this.ensureReady();
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        if (this.inflight && this.inflight.req === req) {
          this._resetSocket(new Error('Godot render frame timeout'));
          // Auto-heal: kill hung Godot daemon so next request respawns cleanly
          if (this.proc) {
            try { this.proc.kill('SIGKILL'); } catch {}
            this.proc = null;
          }
        }
      }, req.reload ? 10000 : 4500);
      this.queue.push({
        req,
        resolve: (buf) => {
          clearTimeout(timer);
          resolve(buf);
        },
        reject: (err) => {
          clearTimeout(timer);
          reject(err);
        },
      });
      this._pump();
    });
  }

  shutdown() {
    if (this.socket) this.socket.destroy();
    if (this.proc) {
      try { this.proc.kill(); } catch {}
      this.proc = null;
    }
  }
}

const liveGodot = new LiveGodotDaemon();
process.on('exit', () => liveGodot.shutdown());

function writeWsBinaryParts(socket, parts) {
  if (socket.destroyed || !socket.writable) return;
  let totalLen = 0;
  for (const p of parts) totalLen += p.length;
  let header;
  if (totalLen < 126) {
    header = Buffer.allocUnsafe(2);
    header[0] = 0x82; // FIN + binary frame
    header[1] = totalLen;
  } else if (totalLen <= 65535) {
    header = Buffer.allocUnsafe(4);
    header[0] = 0x82;
    header[1] = 126;
    header.writeUInt16BE(totalLen, 2);
  } else {
    header = Buffer.allocUnsafe(10);
    header[0] = 0x82;
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(totalLen), 2);
  }
  socket.cork();
  socket.write(header);
  for (const p of parts) socket.write(p);
  socket.uncork();
}

function attachGodotLiveWs(server) {
  server.httpServer?.on('upgrade', (req, socket) => {
    if (req.url !== '/ws/godot-live') return;
    const key = req.headers['sec-websocket-key'];
    if (!key) {
      socket.destroy();
      return;
    }
    const accept = crypto
      .createHash('sha1')
      .update(`${key}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`)
      .digest('base64');
    socket.setNoDelay(true);
    socket.write(
      'HTTP/1.1 101 Switching Protocols\r\n' +
      'Upgrade: websocket\r\n' +
      'Connection: Upgrade\r\n' +
      `Sec-WebSocket-Accept: ${accept}\r\n\r\n`
    );

    let wsBuf = Buffer.alloc(0);
    let busy = false;
    let nextPayload = null;

    const drainNext = async () => {
      if (busy || !nextPayload || socket.destroyed) return;
      const payload = nextPayload;
      nextPayload = null;
      busy = true;
      try {
        const { meta, imgBytes } = await liveGodot.renderFrame(payload);
        if (!socket.destroyed) {
          const metaBuf = Buffer.from(JSON.stringify(meta), 'utf8');
          const lenBuf = Buffer.allocUnsafe(4);
          lenBuf.writeUInt32LE(metaBuf.length, 0);
          writeWsBinaryParts(socket, [lenBuf, metaBuf, imgBytes]);
        }
      } catch (err) {
        if (!socket.destroyed && err.message !== 'DROPPED_STALE_FRAME') {
          const errBuf = Buffer.from(JSON.stringify({ error: err.message }), 'utf8');
          const lenBuf = Buffer.allocUnsafe(4);
          lenBuf.writeUInt32LE(errBuf.length, 0);
          writeWsBinaryParts(socket, [lenBuf, errBuf]);
        }
      } finally {
        busy = false;
        if (nextPayload && !socket.destroyed) drainNext();
      }
    };

    socket.on('data', (chunk) => {
      wsBuf = wsBuf.length ? Buffer.concat([wsBuf, chunk]) : chunk;
      while (wsBuf.length >= 2) {
        const opcode = wsBuf[0] & 0x0f;
        const masked = (wsBuf[1] & 0x80) !== 0;
        let payloadLen = wsBuf[1] & 0x7f;
        let offset = 2;
        if (payloadLen === 126) {
          if (wsBuf.length < 4) return;
          payloadLen = wsBuf.readUInt16BE(2);
          offset = 4;
        } else if (payloadLen === 127) {
          if (wsBuf.length < 10) return;
          payloadLen = Number(wsBuf.readBigUInt64BE(2));
          offset = 10;
        }
        const maskLen = masked ? 4 : 0;
        if (wsBuf.length < offset + maskLen + payloadLen) return;
        const mask = masked ? wsBuf.subarray(offset, offset + 4) : null;
        const data = Buffer.from(wsBuf.subarray(offset + maskLen, offset + maskLen + payloadLen));
        wsBuf = wsBuf.subarray(offset + maskLen + payloadLen);
        if (mask) {
          for (let i = 0; i < data.length; i++) data[i] ^= mask[i & 3];
        }
        if (opcode === 0x08) {
          socket.end(Buffer.from([0x88, 0x00]));
          return;
        }
        if (opcode === 0x09) {
          const pong = Buffer.allocUnsafe(2 + data.length);
          pong[0] = 0x8a;
          pong[1] = data.length;
          data.copy(pong, 2);
          socket.write(pong);
          continue;
        }
        if (opcode === 0x01) {
          try {
            const parsed = JSON.parse(data.toString('utf8'));
            // Preserve reload flag if an incoming frame coalesces over a pending reload
            if (nextPayload?.reload && !parsed.reload) parsed.reload = true;
            nextPayload = parsed;
            drainNext();
          } catch {}
        }
      }
    });
    socket.on('error', () => { nextPayload = null; });
    socket.on('close', () => { nextPayload = null; });
  });
}

function godotBridgePlugin() {
  return {
    name: 'godot-compiler-bridge',
    configureServer(server) {
      attachGodotLiveWs(server);
      server.httpServer?.on('close', () => liveGodot.shutdown());
      server.middlewares.use('/api/bridge-info', (req, res) => {
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        res.end(
          JSON.stringify({
            ok: true,
            bridge: true,
            godotAvailable: isGodotAvailable(),
            godotBin: GODOT_BIN,
            exportDir: EXPORT_DIR,
          })
        );
      });
      server.middlewares.use('/api/compositions', (req, res) => compositionsApi(req, res));

      server.middlewares.use('/api/godot-stage', async (req, res) => {
        if (req.method !== 'POST') { res.statusCode = 405; res.end(); return; }
        try {
          const { effectId, files } = await readJsonBody(req);
          const safeId = String(effectId || 'vfx').replace(/[^a-zA-Z0-9_-]/g, '_');
          const outDir = path.join(VERIFY_PROJECT_DIR, 'compiled', safeId);
          writeFilesToDir(outDir, files);
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ ok: true, outDir }));
        } catch (err) {
          res.statusCode = 500;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ ok: false, error: err.message }));
        }
      });

      server.middlewares.use('/api/godot-patch-file', async (req, res) => {
        if (req.method !== 'POST') { res.statusCode = 405; res.end(); return; }
        try {
          const { effectId, filePath, content } = await readJsonBody(req);
          const safeId = String(effectId || 'vfx').replace(/[^a-zA-Z0-9_-]/g, '_');
          const rel = String(filePath || '').replace(/^\/+/, '');
          if (!rel || rel.includes('..')) throw new Error('Invalid file path');
          const full = path.join(VERIFY_PROJECT_DIR, 'compiled', safeId, rel);
          fs.mkdirSync(path.dirname(full), { recursive: true });
          fs.writeFileSync(full, content, 'utf8');
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ ok: true, full }));
        } catch (err) {
          res.statusCode = 500;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ ok: false, error: err.message }));
        }
      });

      server.middlewares.use('/api/godot-frame', async (req, res) => {
        if (req.method !== 'POST') { res.statusCode = 405; res.end(); return; }
        try {
          const payload = await readJsonBody(req);
          const { meta, imgBytes } = await liveGodot.renderFrame(payload);
          res.setHeader('Content-Type', meta.mime || 'image/jpeg');
          res.setHeader('Cache-Control', 'no-store');
          res.setHeader('X-Godot-Width', String(meta.width || 0));
          res.setHeader('X-Godot-Height', String(meta.height || 0));
          res.setHeader('X-Godot-Codec', String(meta.codec || 'jpeg'));
          res.setHeader('X-Godot-Driver', String(meta.driver || ''));
          res.setHeader('X-Godot-Method', String(meta.method || ''));
          res.setHeader('X-Godot-Adapter', encodeURIComponent(String(meta.adapter || '')));
          res.setHeader('X-Godot-Frame-Id', String(meta.frameId || 0));
          res.setHeader('X-Godot-Revision', String(meta.revision || 0));
          res.end(imgBytes);
        } catch (err) {
          if (err.message === 'DROPPED_STALE_FRAME') {
            res.statusCode = 204;
            res.end();
            return;
          }
          res.statusCode = 500;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ ok: false, error: err.message }));
        }
      });

      server.middlewares.use('/api/export-local', async (req, res) => {
        if (req.method !== 'POST') { res.statusCode = 405; res.end('Method Not Allowed'); return; }
        try {
          const { effectId, files } = await readJsonBody(req);
          const safeId = String(effectId || 'vfx').replace(/[^a-zA-Z0-9_-]/g, '_');
          const outDir = path.join(EXPORT_DIR, safeId);
          writeFilesToDir(outDir, files);
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ ok: true, outDir, fileCount: files.length }));
        } catch (err) {
          res.statusCode = 500;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ ok: false, error: err.message }));
        }
      });

      server.middlewares.use('/api/verify-godot', async (req, res) => {
        if (req.method !== 'POST') { res.statusCode = 405; res.end('Method Not Allowed'); return; }
        try {
          const { effectId, files } = await readJsonBody(req);
          const safeId = String(effectId || 'vfx').replace(/[^a-zA-Z0-9_-]/g, '_');
          const outDir = path.join(VERIFY_PROJECT_DIR, 'compiled', safeId);
          writeFilesToDir(outDir, files);

          const runnerPath = path.join(VERIFY_PROJECT_DIR, 'verify_runner.gd');
          fs.writeFileSync(
            runnerPath,
            `extends SceneTree

func _init():
\tvar args := OS.get_cmdline_user_args()
\tif args.size() < 1:
\t\tprinterr("VERIFY_FAIL: missing effect id")
\t\tquit(2)
\t\treturn
\tvar effect_id: String = args[0]
\tvar base_dir := "res://compiled/" + effect_id
\tvar shader_dir := DirAccess.open(base_dir + "/shaders")
\tvar shader_count := 0
\tvar shader_errors := 0
\tif shader_dir:
\t\tshader_dir.list_dir_begin()
\t\tvar fname := shader_dir.get_next()
\t\twhile fname != "":
\t\t\tif fname.ends_with(".gdshader"):
\t\t\t\tvar sh = load(base_dir + "/shaders/" + fname)
\t\t\t\tif sh == null or not (sh is Shader):
\t\t\t\t\tprinterr("SHADER_LOAD_FAIL: " + fname)
\t\t\t\t\tshader_errors += 1
\t\t\t\telse:
\t\t\t\t\tvar _u: Array = (sh as Shader).get_shader_uniform_list()
\t\t\t\t\tshader_count += 1
\t\t\tfname = shader_dir.get_next()
\t\tshader_dir.list_dir_end()
\tvar scene_path := base_dir + "/" + effect_id + ".tscn"
\tvar packed = load(scene_path)
\tif packed == null or not (packed is PackedScene):
\t\tprinterr("SCENE_LOAD_FAIL: " + scene_path)
\t\tquit(3)
\t\treturn
\tvar inst: Node = (packed as PackedScene).instantiate()
\tif inst == null:
\t\tprinterr("SCENE_INSTANTIATE_FAIL")
\t\tquit(4)
\t\treturn
\troot.add_child(inst)
\tif inst.has_method("_load_and_build") and not bool(inst.get("_initialized")):
\t\tinst.call("_load_and_build")
\tif inst.has_method("seek"):
\t\tinst.call("seek", 0.0)
\t\tinst.call("seek", 0.5)
\tvar mesh_nodes := 0
\tvar multi_nodes := 0
\tfor child in inst.find_children("*", "", true, false):
\t\tif child is MeshInstance3D and (child as MeshInstance3D).mesh != null:
\t\t\tmesh_nodes += 1
\t\telif child is MultiMeshInstance3D and (child as MultiMeshInstance3D).multimesh != null:
\t\t\tmulti_nodes += 1
\tprint("GODOT_VERIFY_OK effect=%s shaders=%d shader_errors=%d meshes=%d multimeshes=%d" % [effect_id, shader_count, shader_errors, mesh_nodes, multi_nodes])
\tquit(0 if shader_errors == 0 else 5)
`,
            'utf8'
          );

          if (hasExplicitMissingGodotBin()) {
            res.setHeader('Content-Type', 'application/json');
            res.end(
              JSON.stringify({
                ok: false,
                error: `Godot binary not found at ${GODOT_BIN} (set GODOT_BIN env var to configure)`,
                outDir,
              })
            );
            return;
          }

          execFile(
            GODOT_BIN,
            ['--headless', '--path', VERIFY_PROJECT_DIR, '-s', 'res://verify_runner.gd', '--', safeId],
            { timeout: 30000, maxBuffer: 4 * 1024 * 1024 },
            (error, stdout, stderr) => {
              const combined = `${stdout || ''}\n${stderr || ''}`.trim();
              const hasScriptOrShaderErr =
                /\bERROR:|SCRIPT ERROR:|SHADER ERROR:|Parse Error:|SCENE_LOAD_FAIL|SHADER_LOAD_FAIL/i.test(
                  combined
                );
              const passed = !error && /GODOT_VERIFY_OK/.test(combined) && !hasScriptOrShaderErr;
              res.setHeader('Content-Type', 'application/json');
              res.end(
                JSON.stringify({
                  ok: passed,
                  exitCode: error ? error.code || 1 : 0,
                  outDir,
                  stdout: stdout || '',
                  stderr: stderr || '',
                })
              );
            }
          );
        } catch (err) {
          res.statusCode = 500;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ ok: false, error: err.message }));
        }
      });
    },
  };
}

export default defineConfig({
  base: process.env.VITE_BASE_PATH || '/',
  plugins: [godotBridgePlugin()],
  resolve: {
    alias: [
      { find: /^three\/addons\/(.*)/, replacement: path.resolve(ROOT_DIR, 'node_modules/three/examples/jsm/$1') },
      { find: /^three\/examples\/jsm\/(.*)/, replacement: path.resolve(ROOT_DIR, 'node_modules/three/examples/jsm/$1') },
      { find: /^three$/, replacement: path.resolve(ROOT_DIR, 'node_modules/three/build/three.module.js') },
    ],
  },
  server: {
    port: 5178,
    watch: { ignored: ['**/saved_compositions/**'] },
    fs: {
      allow: [ROOT_DIR],
    },
  },
});
