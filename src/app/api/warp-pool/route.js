import { NextResponse } from "next/server";
import { nativeWarpPool } from "open-sse/services/warpPool.js";

export async function GET() {
  return NextResponse.json(nativeWarpPool.getStatus());
}

export async function POST(request) {
  let body = {};
  try {
    body = await request.json();
  } catch {}

  const action = body?.action || "rotate";

  if (action === "init") {
    nativeWarpPool.init().catch(() => {});
    return NextResponse.json({ ok: true, status: nativeWarpPool.getStatus() });
  }

  if (action === "set-size") {
    const requested = Number(body?.poolSize);
    if (!Number.isFinite(requested) || requested < 1 || requested > 200) {
      return NextResponse.json({ ok: false, error: "Pool size must be between 1 and 200" }, { status: 400 });
    }
    const status = await nativeWarpPool.setPoolSize(requested);
    return NextResponse.json({ ok: true, status });
  }

  if (action === "refresh-slot") {
    await nativeWarpPool.init();
    const slotNum = Number(body?.slot);
    const worker = nativeWarpPool.workers.find((w) => w.index + 1 === slotNum);
    if (!worker) {
      return NextResponse.json({ ok: false, error: `Slot #${slotNum} not found` }, { status: 404 });
    }
    nativeWarpPool.refreshWorker(worker, Boolean(body?.forceNew)).catch(() => {});
    return NextResponse.json({ ok: true, status: nativeWarpPool.getStatus() });
  }

  if (action === "probe-all") {
    const status = await nativeWarpPool.probeAllSlots();
    return NextResponse.json({ ok: true, status });
  }

  if (action === "refresh-all") {
    await nativeWarpPool.init();
    for (const w of nativeWarpPool.workers) {
      nativeWarpPool.refreshWorker(w, Boolean(body?.forceNew)).catch(() => {});
    }
    return NextResponse.json({ ok: true, status: nativeWarpPool.getStatus() });
  }

  const cur = await nativeWarpPool.getActiveProxyUrl();
  const next = nativeWarpPool.markFailedAndRotate(cur, "manual_api");
  return NextResponse.json({ ok: true, nextProxy: next, status: nativeWarpPool.getStatus() });
}
