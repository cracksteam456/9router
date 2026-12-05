# AI Maintenance & Upstream Sync Guide (`cracksteam456/9router`)

This document gives any AI assistant (or developer) the exact instructions, paths, constraints, and commands needed to **sync updates from upstream `decolua/9router`**, **build via GitHub Actions**, **deploy locally on Windows**, and **preserve all custom features** without breaking anything.

---

## 1. Environment & Repository Layout

- **Local repository**: `D:\9router`
- **Remotes**:
  - `origin`: `https://github.com/cracksteam456/9router.git` (public fork, default branch: `master`)
  - `upstream`: `https://github.com/decolua/9router.git` (original repo, branch: `master`)
- **Build policy**:
  - **ALWAYS build via GitHub Actions** (`.github/workflows/build-cli.yml`) by pushing to `origin/master`.
  - **Do NOT run `npm run build` locally** unless the user explicitly asks (local Next.js builds are slow on this machine).
- **Local Windows runtime**:
  - Port: `20128` (`http://127.0.0.1:20128`)
  - Global CLI location: `E:\Dev\packages\npm-global\node_modules\9router\cli.js`
  - Downloaded build artifact folder: `E:\Dev\downloads\9router-cli-package`
  - Windows Startup launcher (single instance, hidden):
    `C:\Users\crack\AppData\Roaming\Microsoft\Windows\Start Menu\Programs\Startup\9router.vbs`
  - Scheduled Task (for on-demand restarts only — its `LogonTrigger` is intentionally **disabled** so Windows does not spawn 2 instances on boot): `9RouterWarpRotator`

---

## 2. Custom Features to Preserve on Every Upstream Merge

When merging `upstream/master`, **never drop** these custom features or re-introduce `$` USD pricing in the API key quota UI:

### A. Native Cloudflare WARP Pool (`usque` IPv6-per-slot, 1–200 slots, 20s health checks, auto 429 recovery)
- `open-sse/services/warpPool.js`
- `open-sse/executors/opencode.js` (WARP slot routing & 429 rotation)
- `src/app/api/warp-pool/route.js`
- `src/app/(dashboard)/dashboard/warp-pool/page.js`
- `src/shared/components/Sidebar.js` & `src/shared/components/Header.js` (WARP Pool navigation entry)

### B. Token/Request-Only API Key Sharing & Limits (NO `$` USD pricing)
- `src/shared/utils/keyLimits.js` (`Free`, `Pro`, `Ultra`, `Unlimited / Custom` presets, validation)
- `src/lib/db/schema.js` & `src/lib/db/index.js` (`limitsJson` / key limits persistence)
- `src/lib/db/repos/apiKeysRepo.js` (quota calculation, rolling window, daily tokens/requests, expiration, usage reset)
- `src/sse/services/keyAccess.js` (enforcement on `/v1/*` requests)
- `src/app/api/keys/route.js` & `src/app/api/keys/[id]/route.js`
- `src/app/api/v1/usage/route.js` (`GET /v1/usage` free self-check endpoint for shared keys)
- `src/app/(dashboard)/dashboard/endpoint/components/KeyQuotaCard.js`
- `src/app/(dashboard)/dashboard/endpoint/components/KeyLimitsModal.js`
- `src/app/(dashboard)/dashboard/endpoint/EndpointPageClient.js`
- `tests/unit/key-limits-sharing.test.js`

### C. Vietnamese i18n Synchronization
- `public/i18n/literals/vi.json` (contains Vietnamese translations for all WARP Pool & Key Limits labels)
- Keep labels split cleanly in `KeyQuotaCard.js`, `KeyLimitsModal.js`, and `warp-pool/page.js` so `src/i18n/runtime.js` translates them automatically when Vietnamese is selected.

### D. GitHub Actions Remote Build Workflow
- `.github/workflows/build-cli.yml`
  - Runs `npm install`, `npm --prefix cli install`, `npm run cli:pack`, and uploads `9router-cli-package` (`9router-*.tgz`).
  - **Important**: Do NOT add a nested `npm install` on `tests/` inside the workflow (triggers npm 10.9.9 `edgesOut` crash).

---

## 3. Step-by-Step Procedure: Update from Upstream & Deploy

When the user says **"cập nhật từ bản gốc"** / **"update from upstream"**, follow these exact steps:

### Step 1: Fetch & Merge Upstream
```powershell
Set-Location D:\9router
git checkout master
git fetch upstream
git merge upstream/master
```
- If there are merge conflicts:
  - Keep all custom WARP Pool, Key Limits (no `$` pricing), `vi.json` keys, and `.github/workflows/build-cli.yml` intact while integrating upstream improvements.
  - Run unit test for key limits: `node --test tests/unit/key-limits-sharing.test.js`
- Commit the merge if needed.

### Step 2: Push to GitHub & Watch Remote Build
```powershell
git push origin master
Start-Sleep -Seconds 6
$runId = (gh run list -R cracksteam456/9router --branch master --limit 1 --json databaseId | ConvertFrom-Json)[0].databaseId
gh run watch $runId -R cracksteam456/9router --exit-status
```

### Step 3: Stop Running Instance, Download Artifact & Install Globally
```powershell
Get-CimInstance Win32_Process -Filter "name = 'node.exe'" | Where-Object { $_.CommandLine -match '9router' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
Get-Process -Name usque -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
Start-Sleep -Seconds 2

Remove-Item -Recurse -Force "E:\Dev\downloads\9router-cli-package" -ErrorAction SilentlyContinue
gh run download $runId -R cracksteam456/9router -n 9router-cli-package -D "E:\Dev\downloads\9router-cli-package"
$tgz = (Get-ChildItem "E:\Dev\downloads\9router-cli-package\9router-*.tgz" | Select-Object -First 1).FullName
npm.cmd install -g $tgz --no-audit --no-fund
```

### Step 4: Start Single Instance & Verify
```powershell
Start-Process -FilePath "wscript.exe" -ArgumentList '"C:\Users\crack\AppData\Roaming\Microsoft\Windows\Start Menu\Programs\Startup\9router.vbs"'

for ($i = 0; $i -lt 30; $i++) {
  Start-Sleep -Seconds 2
  $code = curl.exe -s -m 3 -o NUL -w "%{http_code}" "http://127.0.0.1:20128/api/keys"
  if ($code -eq "200") { break }
}

curl.exe -s -o NUL -w "endpoint=%{http_code}\n" "http://127.0.0.1:20128/dashboard/endpoint"
curl.exe -s -o NUL -w "warp-pool=%{http_code}\n" "http://127.0.0.1:20128/dashboard/warp-pool"
curl.exe -s -o NUL -w "vi.json=%{http_code}\n" "http://127.0.0.1:20128/i18n/literals/vi.json"
agy-byom test-tools --provider 9router --model 1 --json
```

---

## 4. Security Notes for Remote Sharing
If exposing `9router` to remote friends via tunnel/port-forward:
- Enable `requireLogin: true` and set a strong dashboard password (do not leave default `123456`).
- Set `tunnelDashboardAccess: false` so friends can still call `/v1/*` and `/v1/usage` with their API key, while `/dashboard` and admin `/api/*` remain inaccessible over the tunnel.
- Use **Restrict** on shared API keys to limit allowed models/combos.
