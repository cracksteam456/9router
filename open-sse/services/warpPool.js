// Native Standalone Cloudflare WARP Pool (usque MASQUE HTTP/2) for 9Router.
// Supports user-configurable pool size (1..200 slots, persisted in ~/.9router/warp-pool/config.json),
// IPv6-only tunnel exit (-F) so every slot gets a distinct IPv6 address, /64 prefix-aware rotation,
// in-flight stream lease protection, rolling 20s health checks against opencode.ai, and rich telemetry.

import fs from "fs";
import path from "path";
import os from "os";
import net from "net";
import { spawn, execFile } from "child_process";

const POOL_ENABLED = process.env.NINEROUTER_WARP_POOL !== "0" && process.env.NINEROUTER_WARP_POOL !== "false";
const MIN_POOL_SIZE = 1;
const MAX_POOL_SIZE = 200;
const DEFAULT_POOL_SIZE = clampPoolSize(parseInt(process.env.NINEROUTER_WARP_SLOTS || "8", 10) || 8);
const BASE_PORT = parseInt(process.env.NINEROUTER_WARP_BASE_PORT || "40011", 10) || 40011;
const WATCHDOG_MS = parseInt(process.env.NINEROUTER_WARP_WATCHDOG_MS || "20000", 10) || 20000;
const STALE_HEALTH_MS = parseInt(process.env.NINEROUTER_WARP_STALE_MS || "45000", 10) || 45000;
const COOLDOWN_MS = 90_000;
const CF_API_GAP_MS = 1500;
const CHECK_BATCH_SIZE = 6;

function clampPoolSize(n) {
  const num = Number(n);
  if (!Number.isFinite(num)) return 8;
  return Math.max(MIN_POOL_SIZE, Math.min(MAX_POOL_SIZE, Math.floor(num)));
}

function getIpv6Prefix64(ip) {
  if (!ip || !ip.includes(":")) return "";
  const [head] = String(ip).split("::");
  const groups = head.split(":").filter(Boolean);
  while (groups.length < 4) groups.push("0");
  return groups.slice(0, 4).map((g) => g.toLowerCase()).join(":");
}

function getWarpDataDir() {
  if (process.env.NINEROUTER_WARP_DIR) return process.env.NINEROUTER_WARP_DIR;
  return path.join(os.homedir(), ".9router", "warp-pool");
}

function getConfigPath() {
  return path.join(getWarpDataDir(), "config.json");
}

function loadSavedPoolSize() {
  try {
    const cfgPath = getConfigPath();
    if (fs.existsSync(cfgPath)) {
      const parsed = JSON.parse(fs.readFileSync(cfgPath, "utf8"));
      if (parsed && Number.isFinite(Number(parsed.poolSize))) {
        return clampPoolSize(parsed.poolSize);
      }
    }
  } catch {}
  return DEFAULT_POOL_SIZE;
}

function savePoolSize(size) {
  try {
    const dir = getWarpDataDir();
    fs.mkdirSync(dir, { recursive: true });
    let prev = {};
    const cfgPath = getConfigPath();
    if (fs.existsSync(cfgPath)) {
      try { prev = JSON.parse(fs.readFileSync(cfgPath, "utf8")) || {}; } catch {}
    }
    fs.writeFileSync(cfgPath, JSON.stringify({ ...prev, poolSize: size, updatedAt: new Date().toISOString() }, null, 2), "utf8");
  } catch {}
}

function findUsqueBinary() {
  const exe = process.platform === "win32" ? "usque.exe" : "usque";
  const candidates = [
    process.env.NINEROUTER_USQUE_BIN,
    path.join(getWarpDataDir(), "bin", exe),
    path.join("E:\\Dev\\tools\\warp-rotator\\bin", exe),
    path.join(os.homedir(), ".9router-warp-rotator", "bin", exe),
    path.join(process.cwd(), "bin", exe),
  ].filter(Boolean);
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return null;
}

function cleanEnv() {
  const env = {};
  for (const [k, v] of Object.entries(process.env)) {
    if (!/^(http_proxy|https_proxy|all_proxy)$/i.test(k)) env[k] = v;
  }
  return env;
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function runExec(cmd, args, timeoutMs = 20000) {
  return new Promise((resolve, reject) => {
    execFile(cmd, args, { timeout: timeoutMs, windowsHide: true, env: cleanEnv() }, (err, stdout, stderr) => {
      if (err) return reject(new Error(`${path.basename(cmd)} ${args.join(" ")} failed: ${err.message} ${stderr || ""}`.trim()));
      resolve(String(stdout || "").trim());
    });
  });
}

function waitPortReady(port, timeoutMs = 8000) {
  const deadline = Date.now() + timeoutMs;
  return new Promise((resolve) => {
    const check = () => {
      const sock = net.connect({ host: "127.0.0.1", port }, () => {
        sock.destroy();
        resolve(true);
      });
      sock.on("error", () => {
        sock.destroy();
        if (Date.now() >= deadline) return resolve(false);
        setTimeout(check, 150);
      });
    };
    check();
  });
}

async function getExitTrace(proxyPort, timeoutMs = 6000) {
  const startedAt = Date.now();
  try {
    const curl = process.platform === "win32" ? "curl.exe" : "curl";
    const maxSec = String(Math.max(2, Math.ceil(timeoutMs / 1000)));
    const out = await runExec(
      curl,
      ["-s", "--max-time", maxSec, "-x", `http://127.0.0.1:${proxyPort}`, "https://opencode.ai/cdn-cgi/trace"],
      timeoutMs + 1500
    );
    const ipLine = out.split(/\r?\n/).find((l) => l.startsWith("ip="));
    const coloLine = out.split(/\r?\n/).find((l) => l.startsWith("colo="));
    return {
      ip: ipLine ? ipLine.slice(3).trim() : "unknown",
      colo: coloLine ? coloLine.slice(5).trim() : "-",
      latencyMs: Date.now() - startedAt,
    };
  } catch {
    return { ip: "unknown", colo: "-", latencyMs: Date.now() - startedAt };
  }
}

function createWorkerState(idx, profilePath) {
  return {
    index: idx,
    port: BASE_PORT + idx,
    profilePath,
    proc: null,
    reEnrolling: false,
    healthy: false,
    inFlight: 0,
    pendingRefresh: false,
    pendingRefreshForceNew: false,
    retiring: false,
    lastIp: "connecting...",
    previousIp: null,
    lastColo: "-",
    rateLimitedUntil: 0,
    lastCheckedAt: null,
    lastRefreshedAt: null,
    lastIpChangedAt: null,
    last429At: null,
    lastIpChanged: null,
    ipChangeCount: 0,
    rotate429Count: 0,
    lastLatencyMs: null,
    lastError: null,
    phase: "initializing",
    statusDetail: "Starting up...",
  };
}

class NativeWarpPool {
  constructor() {
    this.workers = [];
    this.activeIdx = 0;
    this.initialized = false;
    this.initPromise = null;
    this.usqueBin = findUsqueBinary();
    this.targetPoolSize = loadSavedPoolSize();
    this.rotateCount = 0;
    this.total429Saved = 0;
    this.totalIpChanges = 0;
    this.eventHistory = [];
    this.shuttingDown = false;
    this.watchdogTimer = null;
    this.enrollQueue = Promise.resolve();
    this.cfQueueSlots = [];
    this.prefixCooldowns = new Map();
    this.scaling = false;
    this.scalePromise = Promise.resolve();
  }

  pushEvent(type, detail) {
    this.eventHistory.unshift({ time: new Date().toISOString(), type, detail });
    if (this.eventHistory.length > 100) this.eventHistory.pop();
  }

  enqueueCloudflareApi(slotIndex, fn) {
    if (slotIndex >= 0 && !this.cfQueueSlots.includes(slotIndex)) {
      this.cfQueueSlots.push(slotIndex);
    }
    const run = this.enrollQueue.then(async () => {
      try {
        return await fn();
      } finally {
        const pos = this.cfQueueSlots.indexOf(slotIndex);
        if (pos >= 0) this.cfQueueSlots.splice(pos, 1);
        await sleep(CF_API_GAP_MS);
      }
    });
    this.enrollQueue = run.catch(() => {});
    return run;
  }

  getQueuePosition(slotIndex) {
    const idx = this.cfQueueSlots.indexOf(slotIndex);
    return idx >= 0 ? idx + 1 : null;
  }

  async ensureProfile(worker) {
    const { profilePath, index: idx } = worker;
    if (fs.existsSync(profilePath)) {
      try {
        const raw = fs.readFileSync(profilePath, "utf8").trim();
        if (raw.startsWith("{") && raw.includes("private_key")) return true;
      } catch {}
    }
    fs.mkdirSync(path.dirname(profilePath), { recursive: true });
    worker.phase = "queued_register";
    worker.statusDetail = "Queued to register WARP profile";

    return this.enqueueCloudflareApi(idx, async () => {
      if (this.shuttingDown || worker.retiring) return false;
      if (fs.existsSync(profilePath)) return true;

      for (let attempt = 1; attempt <= 3; attempt++) {
        if (this.shuttingDown || worker.retiring) return false;
        worker.phase = "registering";
        worker.statusDetail = attempt === 1 ? "Registering new WARP profile..." : `Retrying register (${attempt}/3)...`;
        try {
          await runExec(this.usqueBin, ["register", "-a", "-n", `9router-slot-${idx + 1}`, "-c", profilePath], 25000);
          worker.lastError = null;
          return fs.existsSync(profilePath);
        } catch (err) {
          const msg = String(err?.message || "register failed");
          worker.lastError = msg.slice(0, 120);
          if (/429|rate|too many/i.test(msg) && attempt < 3) {
            worker.phase = "cf_backoff";
            worker.statusDetail = `Cloudflare rate-limit backoff (attempt ${attempt}/3)...`;
            await sleep(6000 * attempt);
            continue;
          }
          throw err;
        }
      }
      return fs.existsSync(profilePath);
    });
  }

  spawnWorker(worker) {
    if (this.shuttingDown || worker.retiring || !this.usqueBin) return;
    if (!fs.existsSync(worker.profilePath)) return;
    if (worker.proc) {
      try { worker.proc.kill(); } catch {}
      worker.proc = null;
    }
    const child = spawn(
      this.usqueBin,
      [
        "http-proxy",
        "-c",
        worker.profilePath,
        "-b",
        "127.0.0.1",
        "-p",
        String(worker.port),
        "--http2",
        "--always-reconnect",
        "-F",
        "-d",
        "2606:4700:4700::1111",
        "-d",
        "2620:fe::fe",
      ],
      { stdio: ["ignore", "ignore", "ignore"], windowsHide: true, env: cleanEnv() }
    );
    worker.proc = child;
    child.on("exit", () => {
      worker.proc = null;
      if (this.shuttingDown || worker.reEnrolling || worker.retiring) return;
      worker.healthy = false;
      worker.phase = "offline";
      worker.statusDetail = "Proxy exited, respawning...";
      setTimeout(() => {
        if (!this.shuttingDown && !worker.reEnrolling && !worker.retiring) {
          this.spawnWorker(worker);
          waitPortReady(worker.port, 6000).then((ok) => {
            if (ok && !worker.retiring) this.checkNetwork(worker).catch(() => {});
          });
        }
      }, 1500);
    });
  }

  async checkNetwork(worker) {
    if (worker.retiring) return { ip: "unknown", colo: "-" };
    if (!fs.existsSync(worker.profilePath)) {
      worker.healthy = false;
      worker.phase = "offline";
      worker.statusDetail = "Profile missing";
      return { ip: "unknown", colo: "-" };
    }
    if (!worker.proc && !worker.reEnrolling) {
      this.spawnWorker(worker);
      await waitPortReady(worker.port, 5000);
    }
    if (!worker.reEnrolling) {
      worker.phase = "probing";
      worker.statusDetail = "Checking WARP exit IP...";
    }
    const t = await getExitTrace(worker.port, 6500);
    worker.lastCheckedAt = new Date().toISOString();
    worker.lastLatencyMs = t.latencyMs;
    if (t.ip && t.ip !== "unknown") {
      worker.lastIp = t.ip;
      worker.lastColo = t.colo;
      worker.healthy = true;
      worker.lastError = null;
      if (!worker.reEnrolling) {
        if (worker.pendingRefresh && worker.inFlight > 0) {
          worker.phase = "waiting_streams";
          worker.statusDetail = `Waiting ${worker.inFlight} stream(s) before IP refresh`;
        } else if (worker.rateLimitedUntil > Date.now()) {
          worker.phase = "cooldown";
          worker.statusDetail = "429 cooldown";
        } else {
          worker.phase = "ready";
          worker.statusDetail = "Online & ready";
        }
      }
    } else {
      worker.healthy = false;
      if (!worker.reEnrolling) {
        worker.phase = "offline";
        worker.statusDetail = "Exit check failed / timeout";
      }
    }
    return t;
  }

  acquireLease(proxyUrl) {
    const port = Number(String(proxyUrl || "").split(":").pop());
    const worker = this.workers.find((w) => w.port === port);
    if (!worker) return () => {};
    worker.inFlight = (worker.inFlight || 0) + 1;
    let released = false;
    let safetyTimer = null;
    const release = () => {
      if (released) return;
      released = true;
      if (safetyTimer) {
        clearTimeout(safetyTimer);
        safetyTimer = null;
      }
      worker.inFlight = Math.max(0, (worker.inFlight || 1) - 1);
      if (worker.inFlight === 0 && worker.retiring) {
        if (worker.proc) {
          try { worker.proc.kill(); } catch {}
          worker.proc = null;
        }
        const idx = this.workers.indexOf(worker);
        if (idx >= this.targetPoolSize) {
          this.workers.splice(idx, 1);
        }
        return;
      }
      if (worker.inFlight === 0 && worker.pendingRefresh && !worker.reEnrolling && !this.shuttingDown && !worker.retiring) {
        const forceNew = worker.pendingRefreshForceNew;
        worker.pendingRefresh = false;
        worker.pendingRefreshForceNew = false;
        this.refreshWorker(worker, forceNew).catch(() => {});
      }
    };
    safetyTimer = setTimeout(release, 6 * 60 * 1000);
    if (safetyTimer.unref) safetyTimer.unref();
    return release;
  }

  async refreshWorker(worker, forceNewAccount = false) {
    if (worker.reEnrolling || this.shuttingDown || worker.retiring) return;

    if ((worker.inFlight || 0) > 0) {
      worker.pendingRefresh = true;
      worker.pendingRefreshForceNew = worker.pendingRefreshForceNew || forceNewAccount;
      worker.phase = "waiting_streams";
      worker.statusDetail = `Waiting ${worker.inFlight} active stream(s) to finish before IP change`;
      return;
    }

    const oldIp = worker.lastIp && worker.lastIp !== "connecting..." ? worker.lastIp : null;
    worker.reEnrolling = true;
    worker.healthy = false;
    worker.pendingRefresh = false;
    worker.pendingRefreshForceNew = false;
    worker.phase = "queued_refresh";
    worker.statusDetail = forceNewAccount ? "Queued for fresh WARP registration" : "Queued for IP refresh (usque enroll -r)";

    let cfApiSucceeded = false;
    let cfError = null;

    try {
      const hasProfile = fs.existsSync(worker.profilePath);
      let backupContent = null;
      if (hasProfile) {
        try { backupContent = fs.readFileSync(worker.profilePath, "utf8"); } catch {}
      }

      if (worker.proc) {
        try { worker.proc.kill(); } catch {}
        worker.proc = null;
      }
      await sleep(250);

      await this.enqueueCloudflareApi(worker.index, async () => {
        if (this.shuttingDown || worker.retiring) return;
        if (!hasProfile || forceNewAccount) {
          worker.phase = "registering";
          worker.statusDetail = "Registering brand-new WARP device...";
          const tmpProfile = `${worker.profilePath}.tmp`;
          try { if (fs.existsSync(tmpProfile)) fs.unlinkSync(tmpProfile); } catch {}
          try {
            await runExec(this.usqueBin, ["register", "-a", "-n", `9router-slot-${worker.index + 1}`, "-c", tmpProfile], 25000);
            if (fs.existsSync(tmpProfile)) {
              fs.renameSync(tmpProfile, worker.profilePath);
              cfApiSucceeded = true;
            }
          } catch (e) {
            cfError = e?.message || "register failed";
            try { if (fs.existsSync(tmpProfile)) fs.unlinkSync(tmpProfile); } catch {}
            if (!fs.existsSync(worker.profilePath) && backupContent) {
              fs.writeFileSync(worker.profilePath, backupContent, "utf8");
            }
            throw e;
          }
        } else {
          worker.phase = "enrolling";
          worker.statusDetail = "Renewing device key (usque enroll -r)...";
          try {
            await runExec(this.usqueBin, ["enroll", "-r", "-c", worker.profilePath], 20000);
            cfApiSucceeded = true;
          } catch (e) {
            cfError = e?.message || "enroll failed";
            if (!fs.existsSync(worker.profilePath) && backupContent) {
              fs.writeFileSync(worker.profilePath, backupContent, "utf8");
            }
            throw e;
          }
        }
      }).catch((err) => {
        cfError = err?.message || cfError || "Cloudflare API failed";
        worker.lastError = cfError.slice(0, 120);
        this.pushEvent("WARN", `Slot #${worker.index + 1} key renew failed (${cfError.slice(0, 75)}) — keeping current profile`);
      });

      if (this.shuttingDown || worker.retiring) return;

      worker.phase = "starting";
      worker.statusDetail = "Starting usque tunnel & waiting port...";
      this.spawnWorker(worker);
      await waitPortReady(worker.port, 7000);

      worker.phase = "probing";
      worker.statusDetail = "Verifying new exit IP...";
      const t = await this.checkNetwork(worker);
      worker.lastRefreshedAt = new Date().toISOString();

      if (t.ip !== "unknown") {
        const changed = Boolean(oldIp && t.ip !== oldIp);
        if (oldIp) worker.previousIp = oldIp;

        if (changed) {
          worker.rateLimitedUntil = 0;
          worker.lastIpChanged = true;
          worker.ipChangeCount++;
          worker.lastIpChangedAt = worker.lastRefreshedAt;
          worker.lastError = null;
          worker.phase = "ready";
          worker.statusDetail = `IP changed (${oldIp} -> ${t.ip})`;
          this.totalIpChanges++;
          this.pushEvent("IP_CHANGED", `Slot #${worker.index + 1} IP changed: ${oldIp} -> ${t.ip} (${t.colo})`);
        } else if (cfApiSucceeded) {
          worker.rateLimitedUntil = 0;
          worker.lastIpChanged = oldIp ? false : true;
          if (!oldIp) {
            worker.ipChangeCount++;
            worker.lastIpChangedAt = worker.lastRefreshedAt;
            this.totalIpChanges++;
          }
          worker.lastError = null;
          worker.phase = "ready";
          worker.statusDetail = oldIp ? `Key renewed; same exit IP (${t.ip})` : `Online (${t.ip})`;
          this.pushEvent(
            "REFRESH",
            oldIp
              ? `Slot #${worker.index + 1} renewed key, edge returned same IP (${t.ip})`
              : `Slot #${worker.index + 1} online -> ${t.ip} (${t.colo})`
          );
        } else {
          worker.lastIpChanged = false;
          worker.phase = worker.rateLimitedUntil > Date.now() ? "cooldown" : "ready";
          worker.statusDetail = `Reconnected old IP (${t.ip}) after renew error`;
        }
      } else {
        worker.phase = "offline";
        worker.statusDetail = cfError ? `Offline (${cfError.slice(0, 60)})` : "Tunnel offline after refresh";
      }
    } catch (err) {
      worker.lastError = String(err?.message || "refresh failed").slice(0, 120);
      if (fs.existsSync(worker.profilePath) && !worker.proc && !worker.retiring) {
        this.spawnWorker(worker);
      }
      worker.phase = worker.healthy ? "ready" : "offline";
    } finally {
      worker.reEnrolling = false;
    }
  }

  async _provisionAndBootWorkers(targetWorkers) {
    if (this.shuttingDown || targetWorkers.length === 0) return;

    for (const w of targetWorkers) {
      if (this.shuttingDown || w.retiring) continue;
      try {
        await this.ensureProfile(w);
      } catch (err) {
        w.phase = "offline";
        w.statusDetail = `Register failed: ${String(err?.message || "").slice(0, 60)}`;
        this.pushEvent("WARN", `Slot #${w.index + 1} register deferred: ${err?.message?.slice(0, 70)}`);
      }
      if (!w.retiring && fs.existsSync(w.profilePath) && !w.proc) {
        w.phase = "starting";
        w.statusDetail = "Spawning HTTP/2 proxy...";
        this.spawnWorker(w);
      }
      await sleep(80);
    }

    for (let i = 0; i < targetWorkers.length; i += CHECK_BATCH_SIZE) {
      if (this.shuttingDown) break;
      const batch = targetWorkers.slice(i, i + CHECK_BATCH_SIZE).filter((w) => !w.retiring);
      await Promise.all(batch.map((w) => (w.proc ? waitPortReady(w.port, 9000) : Promise.resolve(false))));
      await Promise.all(batch.map((w) => this.checkNetwork(w)));
    }
  }

  async setPoolSize(newSize) {
    const target = clampPoolSize(newSize);
    this.targetPoolSize = target;
    savePoolSize(target);

    if (!POOL_ENABLED) return this.getStatus();
    if (!this.usqueBin) this.usqueBin = findUsqueBinary();
    if (!this.usqueBin) {
      this.pushEvent("WARN", `Saved pool size ${target}, waiting for usque binary`);
      return this.getStatus();
    }

    if (!this.initialized) {
      this.init().catch(() => {});
      return this.getStatus();
    }

    this.scalePromise = this.scalePromise.then(() => this._applyPoolSize(target)).catch(() => {});
    return this.getStatus();
  }

  async _applyPoolSize(target) {
    if (this.shuttingDown) return;
    this.scaling = true;
    const prevCount = this.workers.length;

    try {
      if (target > prevCount) {
        const profilesDir = path.join(getWarpDataDir(), "profiles");
        fs.mkdirSync(profilesDir, { recursive: true });
        const added = [];
        for (let i = prevCount; i < target; i++) {
          const profilePath = path.join(profilesDir, `profile${i + 1}.json`);
          const w = createWorkerState(i, profilePath);
          w.phase = fs.existsSync(profilePath) ? "starting" : "queued_register";
          w.statusDetail = fs.existsSync(profilePath) ? "Queued to start proxy..." : "Queued to register WARP profile...";
          this.workers.push(w);
          added.push(w);
        }
        this.pushEvent("SCALE", `Scaling up WARP pool: ${prevCount} -> ${target} slots`);
        await this._provisionAndBootWorkers(added);
        const online = this.workers.filter((w) => w.healthy).length;
        this.pushEvent("SCALE", `Scale-up complete: ${online}/${this.workers.length} slots online`);
      } else if (target < prevCount) {
        const removed = this.workers.slice(target);
        let retiredNow = 0;
        let waitingStreams = 0;
        for (const w of removed) {
          w.retiring = true;
          if ((w.inFlight || 0) === 0) {
            if (w.proc) {
              try { w.proc.kill(); } catch {}
              w.proc = null;
            }
            retiredNow++;
          } else {
            w.phase = "waiting_streams";
            w.statusDetail = `Retiring after ${w.inFlight} stream(s) finish`;
            waitingStreams++;
          }
        }
        this.workers = this.workers.filter((w) => !w.retiring || (w.inFlight || 0) > 0);
        if (this.activeIdx >= target) {
          const fallback = this.workers.findIndex((w) => !w.retiring && w.healthy);
          this.activeIdx = fallback >= 0 ? fallback : 0;
        }
        this.pushEvent(
          "SCALE",
          `Scaled down WARP pool: ${prevCount} -> ${target} slots (stopped ${retiredNow}${waitingStreams ? `, ${waitingStreams} retiring after stream` : ""})`
        );
      }
    } finally {
      this.scaling = false;
    }
  }

  async init() {
    if (!POOL_ENABLED) return false;
    if (this.initialized) return true;
    if (this.initPromise) return this.initPromise;

    this.initPromise = (async () => {
      this.usqueBin = findUsqueBinary();
      if (!this.usqueBin) return false;

      this.scaling = true;
      const profilesDir = path.join(getWarpDataDir(), "profiles");
      fs.mkdirSync(profilesDir, { recursive: true });

      const initialTarget = this.targetPoolSize;
      for (let i = 0; i < initialTarget; i++) {
        const profilePath = path.join(profilesDir, `profile${i + 1}.json`);
        const w = createWorkerState(i, profilePath);
        w.phase = fs.existsSync(profilePath) ? "starting" : "queued_register";
        w.statusDetail = fs.existsSync(profilePath) ? "Starting proxy..." : "Queued to register...";
        this.workers.push(w);
      }

      this.initialized = true;

      const fastWorkers = [];
      const bgWorkers = [];
      let newCount = 0;
      for (const w of this.workers) {
        if (fs.existsSync(w.profilePath) || newCount < 4) {
          if (!fs.existsSync(w.profilePath)) newCount++;
          fastWorkers.push(w);
        } else {
          bgWorkers.push(w);
        }
      }

      try {
        await this._provisionAndBootWorkers(fastWorkers);
        if (bgWorkers.length > 0) {
          this.scaling = true;
          this.scalePromise = this.scalePromise.then(async () => {
            try {
              await this._provisionAndBootWorkers(bgWorkers);
              if (this.targetPoolSize !== this.workers.length) {
                await this._applyPoolSize(this.targetPoolSize);
              }
            } finally {
              this.scaling = false;
            }
          });
        } else if (this.targetPoolSize !== this.workers.length) {
          await this._applyPoolSize(this.targetPoolSize);
        }
      } finally {
        if (bgWorkers.length === 0) this.scaling = false;
      }

      const online = this.workers.filter((w) => w.healthy).length;
      this.pushEvent("STARTUP", `Native WARP Pool started (${online}/${this.workers.length} slots online${bgWorkers.length ? `, ${bgWorkers.length} provisioning in background` : ""})`);

      this.watchdogTimer = setInterval(() => {
        this._runHealthTick(false).catch(() => {});
      }, WATCHDOG_MS);
      if (this.watchdogTimer.unref) this.watchdogTimer.unref();

      const stop = () => this.shutdown();
      process.once("SIGINT", stop);
      process.once("SIGTERM", stop);
      return true;
    })();

    return this.initPromise;
  }

  async _runHealthTick(forceAll = false) {
    if (this.shuttingDown || this.scaling || this._healthTickBusy) return;
    this._healthTickBusy = true;
    try {
      const now = Date.now();
      const idle = this.workers.filter((w) => !w.reEnrolling && !w.retiring && (w.inFlight || 0) === 0);
      let targets;
      if (forceAll) {
        targets = idle;
      } else {
        targets = idle
          .filter((w) => {
            if (!w.healthy || !w.proc) return true;
            const checkedMs = w.lastCheckedAt ? Date.parse(w.lastCheckedAt) : 0;
            return !checkedMs || now - checkedMs >= STALE_HEALTH_MS;
          })
          .sort((a, b) => {
            if (a.healthy !== b.healthy) return a.healthy ? 1 : -1;
            const ta = a.lastCheckedAt ? Date.parse(a.lastCheckedAt) : 0;
            const tb = b.lastCheckedAt ? Date.parse(b.lastCheckedAt) : 0;
            return ta - tb;
          })
          .slice(0, CHECK_BATCH_SIZE);
      }

      for (let i = 0; i < targets.length; i += CHECK_BATCH_SIZE) {
        if (this.shuttingDown) break;
        const batch = targets.slice(i, i + CHECK_BATCH_SIZE);
        await Promise.all(
          batch.map(async (w) => {
            try {
              if (!fs.existsSync(w.profilePath)) {
                await this.ensureProfile(w).catch(() => {});
                this.spawnWorker(w);
                await waitPortReady(w.port, 6000);
              }
              const t = await this.checkNetwork(w);
              if (t.ip === "unknown" && !w.reEnrolling) {
                this.pushEvent("HEALTH_FAIL", `Slot #${w.index + 1} health check failed — auto-recovering`);
                this.refreshWorker(w, false).catch(() => {});
              }
            } catch {}
          })
        );
      }
    } finally {
      this._healthTickBusy = false;
    }
  }

  async probeAllSlots() {
    if (!this.initialized) await this.init();
    this._runHealthTick(true).catch(() => {});
    return this.getStatus();
  }

  _isPrefixClean(worker, now = Date.now()) {
    const p64 = getIpv6Prefix64(worker?.lastIp);
    return !p64 || (this.prefixCooldowns.get(p64) || 0) <= now;
  }

  _pickNextSlot(startIdx, now, allowSameIdx = false) {
    const len = this.workers.length;
    const startOffset = allowSameIdx ? 0 : 1;
    for (let offset = startOffset; offset < len + startOffset; offset++) {
      const cand = (startIdx + offset) % len;
      if (!allowSameIdx && cand === startIdx) continue;
      const w = this.workers[cand];
      if (w && !w.retiring && !w.reEnrolling && w.healthy && w.proc && w.rateLimitedUntil <= now && this._isPrefixClean(w, now)) {
        return cand;
      }
    }
    for (let offset = startOffset; offset < len + startOffset; offset++) {
      const cand = (startIdx + offset) % len;
      if (!allowSameIdx && cand === startIdx) continue;
      const w = this.workers[cand];
      if (w && !w.retiring && !w.reEnrolling && w.healthy && w.proc && w.rateLimitedUntil <= now) {
        return cand;
      }
    }
    for (let offset = startOffset; offset < len + startOffset; offset++) {
      const cand = (startIdx + offset) % len;
      if (!allowSameIdx && cand === startIdx) continue;
      const w = this.workers[cand];
      if (w && !w.retiring && !w.reEnrolling && w.healthy && w.proc) {
        return cand;
      }
    }
    for (let offset = startOffset; offset < len + startOffset; offset++) {
      const cand = (startIdx + offset) % len;
      if (!allowSameIdx && cand === startIdx) continue;
      const w = this.workers[cand];
      if (w && !w.retiring && !w.reEnrolling && w.proc) {
        return cand;
      }
    }
    return -1;
  }

  async getActiveProxyUrl() {
    if (!POOL_ENABLED) return "";
    if (!this.initialized) {
      const ok = await this.init();
      if (!ok) return "";
    }
    if (this.workers.length === 0) return "";

    const now = Date.now();
    const cur = this.workers[this.activeIdx];
    if (cur && !cur.retiring && !cur.reEnrolling && cur.healthy && cur.proc && cur.rateLimitedUntil <= now && this._isPrefixClean(cur, now)) {
      return `http://127.0.0.1:${cur.port}`;
    }

    const picked = this._pickNextSlot(this.activeIdx, now, false);
    if (picked >= 0) {
      this.activeIdx = picked;
      return `http://127.0.0.1:${this.workers[picked].port}`;
    }

    return "";
  }

  markFailedAndRotate(failedProxyUrl, reason = "429") {
    if (!this.initialized || this.workers.length === 0) return "";
    const failedPort = Number(String(failedProxyUrl || "").split(":").pop());
    const failedIdx = this.workers.findIndex((w) => w.port === failedPort);
    const prevIdx = failedIdx >= 0 ? failedIdx : this.activeIdx;
    const prevWorker = this.workers[prevIdx];
    const now = Date.now();

    if (prevWorker) {
      prevWorker.rateLimitedUntil = now + COOLDOWN_MS;
      prevWorker.rotate429Count = (prevWorker.rotate429Count || 0) + 1;
      prevWorker.last429At = new Date(now).toISOString();
      const p64 = getIpv6Prefix64(prevWorker.lastIp);
      if (p64 && /429|limit|rate/i.test(reason)) {
        this.prefixCooldowns.set(p64, now + COOLDOWN_MS);
      }
      if (/network:|10061|refused|reset|lost/i.test(reason)) {
        prevWorker.healthy = false;
        prevWorker.phase = "offline";
        prevWorker.statusDetail = `Transport error: ${reason.slice(0, 60)}`;
      } else if (!prevWorker.reEnrolling) {
        prevWorker.phase = prevWorker.inFlight > 0 ? "waiting_streams" : "cooldown";
        prevWorker.statusDetail = prevWorker.inFlight > 0
          ? `Waiting ${prevWorker.inFlight} stream(s) to finish before IP refresh`
          : `Hit ${reason.slice(0, 24)} — refreshing IP...`;
      }
    }

    const nextIdx = this._pickNextSlot(prevIdx, now, false);
    if (nextIdx === -1) {
      return "";
    }

    this.activeIdx = nextIdx;
    const nextWorker = this.workers[nextIdx];
    this.rotateCount++;
    if (/429|limit|rate/i.test(reason)) this.total429Saved++;
    this.pushEvent(
      "ROTATE",
      `Slot #${prevIdx + 1} (${prevWorker?.lastIp || "?"}) -> Slot #${nextIdx + 1} (${nextWorker.lastIp}) [${reason.slice(0, 80)}]`
    );

    if (prevWorker && prevIdx !== nextIdx) {
      this.refreshWorker(prevWorker, false).catch(() => {});
    }

    return `http://127.0.0.1:${nextWorker.port}`;
  }

  getStatus() {
    const now = Date.now();
    return {
      enabled: POOL_ENABLED,
      initialized: this.initialized,
      scaling: this.scaling || this.cfQueueSlots.length > 0,
      usqueBin: this.usqueBin,
      minPoolSize: MIN_POOL_SIZE,
      maxPoolSize: MAX_POOL_SIZE,
      targetPoolSize: this.targetPoolSize,
      poolSize: this.workers.length,
      cfQueueLength: this.cfQueueSlots.length,
      activeSlot: this.workers[this.activeIdx]
        ? {
            slot: this.activeIdx + 1,
            port: this.workers[this.activeIdx].port,
            ip: this.workers[this.activeIdx].lastIp,
            colo: this.workers[this.activeIdx].lastColo,
          }
        : null,
      rotateCount: this.rotateCount,
      total429Saved: this.total429Saved,
      totalIpChanges: this.totalIpChanges,
      slots: this.workers.map((w) => {
        const cooldownRemainingSec = w.rateLimitedUntil > now ? Math.ceil((w.rateLimitedUntil - now) / 1000) : 0;
        const queuePosition = this.getQueuePosition(w.index);
        let phase = w.phase || "initializing";
        if (w.pendingRefresh && (w.inFlight || 0) > 0 && !w.reEnrolling) {
          phase = "waiting_streams";
        } else if (!w.reEnrolling && w.healthy && cooldownRemainingSec > 0) {
          phase = "cooldown";
        } else if (!w.reEnrolling && w.healthy && cooldownRemainingSec === 0 && phase !== "probing") {
          phase = "ready";
        }
        return {
          slot: w.index + 1,
          port: w.port,
          healthy: w.healthy,
          reEnrolling: w.reEnrolling,
          pendingRefresh: w.pendingRefresh,
          retiring: w.retiring,
          inFlight: w.inFlight || 0,
          ip: w.lastIp,
          previousIp: w.previousIp,
          lastIpChanged: w.lastIpChanged,
          colo: w.lastColo,
          rateLimited: cooldownRemainingSec > 0,
          cooldownRemainingSec,
          queuePosition,
          phase,
          statusDetail:
            (phase === "queued_refresh" || phase === "queued_register") && queuePosition
              ? `${phase === "queued_register" ? "Queued to register" : "Queued for IP refresh"} (#${queuePosition} in CF queue)`
              : phase === "cooldown"
              ? `429 cooldown (${cooldownRemainingSec}s remaining)`
              : w.statusDetail,
          ipChangeCount: w.ipChangeCount || 0,
          rotate429Count: w.rotate429Count || 0,
          last429At: w.last429At,
          lastRefreshedAt: w.lastRefreshedAt,
          lastIpChangedAt: w.lastIpChangedAt,
          lastCheckedAt: w.lastCheckedAt,
          lastLatencyMs: w.lastLatencyMs,
          lastError: w.lastError,
        };
      }),
      eventHistory: this.eventHistory,
    };
  }

  shutdown() {
    this.shuttingDown = true;
    if (this.watchdogTimer) {
      clearInterval(this.watchdogTimer);
      this.watchdogTimer = null;
    }
    for (const w of this.workers) {
      if (w.proc) {
        try { w.proc.kill(); } catch {}
      }
    }
  }
}

export const nativeWarpPool = new NativeWarpPool();
export default nativeWarpPool;
