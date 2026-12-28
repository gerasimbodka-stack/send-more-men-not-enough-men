param(
  [string]$GameDir = "",
  [switch]$Uninstall
)

$ErrorActionPreference = "Stop"

function Find-GameDir {
  param([string]$Hint)
  if ($Hint -and (Test-Path (Join-Path $Hint "resources\app.asar"))) {
    return (Resolve-Path $Hint).Path
  }

  $steamRoots = New-Object System.Collections.Generic.List[string]
  try {
    $reg = Get-ItemProperty -Path "HKCU:\Software\Valve\Steam" -ErrorAction SilentlyContinue
    if ($reg -and $reg.SteamPath) { $steamRoots.Add(($reg.SteamPath -replace '/', '\')) }
  } catch {}
  foreach ($p in @("C:\Program Files (x86)\Steam", "C:\Program Files\Steam", "D:\Steam", "E:\Steam", "F:\Steam", "D:\SteamLibrary", "E:\SteamLibrary")) {
    if ((Test-Path $p) -and -not $steamRoots.Contains($p)) { $steamRoots.Add($p) }
  }

  $libs = New-Object System.Collections.Generic.List[string]
  foreach ($root in $steamRoots) {
    if (-not $libs.Contains($root)) { $libs.Add($root) }
    $vdf = Join-Path $root "steamapps\libraryfolders.vdf"
    if (Test-Path $vdf) {
      $lines = Get-Content $vdf -ErrorAction SilentlyContinue
      foreach ($line in $lines) {
        if ($line -match '"path"\s+"([^"]+)"') {
          $lp = $matches[1] -replace '\\\\', '\'
          if ((Test-Path $lp) -and -not $libs.Contains($lp)) { $libs.Add($lp) }
        }
      }
    }
  }

  foreach ($lib in $libs) {
    $cand = Join-Path $lib "steamapps\common\SEND MORE MEN"
    if (Test-Path (Join-Path $cand "resources\app.asar")) {
      return $cand
    }
  }
  return $null
}

$resolvedGame = Find-GameDir -Hint $GameDir
if (-not $resolvedGame) {
  $inputDir = Read-Host "Could not auto-detect SEND MORE MEN. Paste full game folder path"
  $resolvedGame = Find-GameDir -Hint $inputDir.Trim('"')
}
if (-not $resolvedGame) {
  Write-Host "[ERROR] Could not find resources\app.asar in the specified folder." -ForegroundColor Red
  exit 1
}

$targetExe = Join-Path $resolvedGame "SendMoreMen.exe"
$running = Get-Process -Name "SendMoreMen" -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq $targetExe }
if ($running) {
  Write-Host "[ERROR] SendMoreMen.exe is currently running! Please close the game first." -ForegroundColor Red
  exit 1
}

Write-Host "Found game at: $resolvedGame" -ForegroundColor Cyan
$resDir = Join-Path $resolvedGame "resources"
$asarPath = Join-Path $resDir "app.asar"
$bakPath = Join-Path $resDir "app.asar.bak"
$modsDst = Join-Path $resolvedGame "mods"
$repoRoot = Split-Path -Parent $PSScriptRoot
$modsSrc = Join-Path $repoRoot "mods"

if ($Uninstall) {
  # After a game update the game is already vanilla and the backup is from the older version: keep the game's file.
  if (-not [System.Text.Encoding]::UTF8.GetString([System.IO.File]::ReadAllBytes($asarPath)).Contains('window.__smmMod={')) {
    Write-Host "[OK] app.asar is already vanilla, left as it is." -ForegroundColor Green
  } elseif (Test-Path $bakPath) {
    Copy-Item $bakPath $asarPath -Force
    Write-Host "[OK] Restored original vanilla app.asar from app.asar.bak." -ForegroundColor Green
  } else {
    Write-Host "[WARN] app.asar.bak not found. In Steam: Properties -> Installed Files -> Verify integrity of game files." -ForegroundColor Yellow
  }
  if (Test-Path $modsDst) {
    Remove-Item $modsDst -Recurse -Force
    Write-Host "[OK] Removed mods/ folder." -ForegroundColor Green
  }
  exit 0
}

# Create untouched backup once
$isCurrentPatched = [System.Text.Encoding]::UTF8.GetString([System.IO.File]::ReadAllBytes($asarPath)).Contains('window.__smmMod={')
if (-not (Test-Path $bakPath)) {
  Write-Host "Creating original backup: app.asar.bak..."
  Copy-Item -Path $asarPath -Destination $bakPath -Force
} elseif (-not $isCurrentPatched) {
  Write-Host "Detected fresh/updated vanilla app.asar - refreshing app.asar.bak..." -ForegroundColor Yellow
  Copy-Item -Path $asarPath -Destination $bakPath -Force
} else {
  Write-Host "Using existing original backup: app.asar.bak"
}

function Get-Sha256Hex {
  param([byte[]]$Bytes, [int]$Offset, [int]$Count)
  $sha = [System.Security.Cryptography.SHA256]::Create()
  try {
    $hash = $sha.ComputeHash($Bytes, $Offset, $Count)
    return ([System.BitConverter]::ToString($hash)).Replace("-", "").ToLowerInvariant()
  } finally {
    $sha.Dispose()
  }
}

function Get-AsarIntegrity {
  param([byte[]]$Bytes)
  $blockSize = 4194304
  $fullHash = Get-Sha256Hex -Bytes $Bytes -Offset 0 -Count $Bytes.Length
  $blocks = New-Object System.Collections.Generic.List[string]
  if ($Bytes.Length -eq 0) {
    $blocks.Add($fullHash)
  } else {
    for ($i = 0; $i -lt $Bytes.Length; $i += $blockSize) {
      $len = [Math]::Min($blockSize, $Bytes.Length - $i)
      $blocks.Add((Get-Sha256Hex -Bytes $Bytes -Offset $i -Count $len))
    }
  }
  $blocksArr = [string[]]$blocks.ToArray()
  $d = New-Object 'System.Collections.Generic.Dictionary[string,object]'
  $d["algorithm"] = "SHA256"
  $d["hash"] = $fullHash
  $d["blockSize"] = $blockSize
  $d["blocks"] = $blocksArr
  return ,$d
}

function Patch-MainJs {
  param([string]$Text)
  $targetMime = "  '.jpg': 'image/jpeg',`n};"
  $replMime = "  '.jpg': 'image/jpeg',`n  '.css': 'text/css; charset=utf-8',`n  '.json': 'application/json; charset=utf-8',`n  '.png': 'image/png',`n};`nconst MODS_DIR = path.join(path.dirname(process.execPath), 'mods');"
  if (-not $Text.Contains($targetMime)) { throw "Could not locate MIME block in main.js" }
  $Text = $Text.Replace($targetMime, $replMime)

  $targetProto = "  protocol.handle('app', req => {`n    const u = new URL(req.url),"
  $replProto = "  protocol.handle('app', req => {`n    const u = new URL(req.url);`n    if (u.host === 'game' && u.pathname.startsWith('/mods/')) {`n      const rel = decodeURIComponent(u.pathname.slice('/mods/'.length));`n      const mf = path.normalize(path.join(MODS_DIR, rel));`n      if (!mf.startsWith(MODS_DIR + path.sep) || !fs.existsSync(mf) || !fs.statSync(mf).isFile())`n        return new Response('mod file not found', { status: 404 });`n      const body = fs.readFileSync(mf);`n      return new Response(body, { headers: { 'content-type': MIME[path.extname(mf).toLowerCase()] || 'application/octet-stream', 'content-length': String(body.length) } });`n    }`n    const"
  if (-not $Text.Contains($targetProto)) { throw "Could not locate protocol.handle('app') in main.js" }
  $Text = $Text.Replace($targetProto, $replProto)

  return $Text
}

function Find-NearSym {
  param([string]$Text, [string]$Anchor, [int]$Pre, [int]$Post, [string]$Pattern, [string]$Label)
  $pos = 0
  while ($true) {
    $idx = $Text.IndexOf($Anchor, $pos)
    if ($idx -lt 0) { break }
    $s = [Math]::Max(0, $idx - $Pre)
    $l = [Math]::Min($Pre + $Anchor.Length + $Post, $Text.Length - $s)
    $m = [regex]::Match($Text.Substring($s, $l), $Pattern)
    if ($m.Success) { return $m }
    $pos = $idx + $Anchor.Length
  }
  throw "Could not locate $Label in app/index.html"
}

function Patch-IndexHtml {
  param([string]$Text)
  # 1. jit finally step hook (auto-detects symbol across updates)
  $mJit = Find-NearSym $Text '.on&&(' 35 10 '(\}finally\{)([A-Za-z0-9_$]+\(\),[A-Za-z0-9_$]+\.on&&\()' 'jit finally block'
  $jitOld = $mJit.Value
  $jitNew = $mJit.Groups[1].Value + 'window.__smmOnStep&&window.__smmOnStep(e);' + $mJit.Groups[2].Value
  $Text = $Text.Replace($jitOld, $jitNew)

  # 2. window.__dbg.knobs anchor + auto-detected window.__smmMod bridge
  $mKnobs = Find-NearSym $Text 'window.__dbg.knobs={grade:' 0 80 '(window\.__dbg\.knobs=\{grade:[^}]+\};)' 'window.__dbg.knobs'
  $endTarget = $mKnobs.Groups[1].Value

  $mBb  = Find-NearSym $Text '=function(){const e=this.hFall' 60 30 'const [A-Za-z0-9_$]+=([A-Za-z0-9_$]+)\.prototype\.draw;\1\.prototype\.draw=function\(\)\{const e=this\.hFall' 'unit class (Bb)'
  $mWt  = Find-NearSym $Text 'get armies(){return ' 0 25 'get armies\(\)\{return ([A-Za-z0-9_$]+)\}' 'armies dict (wt)'
  $mSb  = Find-NearSym $Text 'get units(){return ' 0 25 'get units\(\)\{return ([A-Za-z0-9_$]+)\}' 'units array (Sb)'
  $mUb  = Find-NearSym $Text 'get army(){return ' 0 25 'get army\(\)\{return ([A-Za-z0-9_$]+)\}' 'sides array (ub)'
  $mBx  = Find-NearSym $Text 'get battle(){return ' 0 25 'get battle\(\)\{return ([A-Za-z0-9_$]+)\}' 'battle state (bX)'
  $mShe = Find-NearSym $Text '={side:-1,' 25 60 'const ([A-Za-z0-9_$]+)=\{side:-1,(?:lessonPosture:!1,)?sides:\[\]' 'command state (She)'
  $mMd  = Find-NearSym $Text 'e.y=Math.max(e.y,' 0 30 'e\.y=Math\.max\(e\.y,([A-Za-z0-9_$]+)\(e\.x,e\.z\)\)' 'terrain height (md)'
  $mEd  = Find-NearSym $Text '=112,' 20 20 '([A-Za-z0-9_$]+)=112,([A-Za-z0-9_$]+)=70;' 'map bounds (Ed/cd)'

  $sBb  = $mBb.Groups[1].Value
  $sWt  = $mWt.Groups[1].Value
  $sSb  = $mSb.Groups[1].Value
  $sUb  = $mUb.Groups[1].Value
  $sBx  = $mBx.Groups[1].Value
  $sShe = $mShe.Groups[1].Value
  $sMd  = $mMd.Groups[1].Value
  $sEd  = $mEd.Groups[1].Value
  $sCd  = $mEd.Groups[2].Value

  $bridge = $endTarget +
    "window.__smmMod={" +
    "get Bb(){return $sBb},get wt(){return $sWt},get ub(){return $sUb},get Sb(){return $sSb}," +
    "get bX(){return $sBx},get She(){return $sShe},get md(){return $sMd},get Ed(){return $sEd},get cd(){return $sCd}" +
    "};" +
    "import('app://game/mods/loader.js').catch(err=>console.error('[SMM-ModLoader]',err));"
  $Text = $Text.Replace($endTarget, $bridge)

  # 3. Fix vanilla Custom Battle bug where "off" (AI commands both sides) wasn't restored
  $cmdTarget = 'if(["A","B","both"].includes(e))return e'
  if ($Text.Contains($cmdTarget)) {
    $Text = $Text.Replace($cmdTarget, 'if(["A","B","both","off"].includes(e))return e')
  }

  # 4. Lift vanilla 1,000-man army size cap to 10,000 per side (auto-detected)
  $capPos = $Text.IndexOf('new URLSearchParams(')
  while ($capPos -ge 0) {
    $capSlice = $Text.Substring($capPos, [Math]::Min(55, $Text.Length - $capPos))
    $mCap = [regex]::Match($capSlice, '(new URLSearchParams\([A-Za-z0-9_$]+\),[A-Za-z0-9_$]+)=1e3')
    if ($mCap.Success) {
      $Text = $Text.Replace($mCap.Value, $mCap.Groups[1].Value + '=1e4')
      break
    }
    $capPos = $Text.IndexOf('new URLSearchParams(', $capPos + 20)
  }
  # 6. Unit sprite atlas: only hold cells for on-screen units and recycle off-screen ones.
  #    Vanilla allocates one atlas cell per unit forever (dead bodies keep theirs until despawn),
  #    and the atlas is capped by maxTextureSize (21 cols x 170 rows = 3570 cells on 16K GPUs).
  #    With the raised 10,000/side cap, units past ~3570 never get a cell and are simply skipped
  #    by the renderer (they still fight, but their sprites disappear). Moving allocation after the
  #    frustum test and freeing cells when off-screen keeps the atlas bounded by visible units.
  $mStack = [regex]::Match($Text, '([A-Za-z0-9_$]+)\.gone\)\{(?:[A-Za-z0-9_$]+\(\1\),)?\1\.cell>=0&&\(([A-Za-z0-9_$]+)\.push\(\1\.cell\),\1\.cell=-1\)')
  $mAtlas = [regex]::Match($Text, 'if\(([A-Za-z0-9_$]+)\.cell<0\)\{if\(!([A-Za-z0-9_$]+)\(\1\)\)\{(?:[A-Za-z0-9_$]+=0,)?\(\1\.v3\|\|\1\.fly\)&&([A-Za-z0-9_$]+)\(\1,([A-Za-z0-9_$]+)\);continue\}\1\.dirty=!0\}if\(([A-Za-z0-9_$]+)\.center\.set\(\1\.x,\1\.y\+1,\1\.z\),\5\.radius=2\.6\*\1\.sc,!([A-Za-z0-9_$]+)\.intersectsSphere\(\5\)\)\{\1\.vis=!1,\(\1\.v3\|\|\1\.fly\)&&\3\(\1,\4\);continue\}')
  if ($mAtlas.Success -and $mStack.Success) {
    $sStack = $mStack.Groups[2].Value
    $sU   = $mAtlas.Groups[1].Value
    $sQh  = $mAtlas.Groups[2].Value
    $sDke = $mAtlas.Groups[3].Value
    $sDt  = $mAtlas.Groups[4].Value
    $sYl  = $mAtlas.Groups[5].Value
    $sFr  = $mAtlas.Groups[6].Value
    $atlasOld = $mAtlas.Value
    $atlasNew = "if(" + $sYl + ".center.set($sU.x,$sU.y+1,$sU.z)," + $sYl + ".radius=2.6*$sU.sc,!" + $sFr + ".intersectsSphere(" + $sYl + ")){$sU.vis=!1,$sU.cell>=0&&(" + $sStack + ".push($sU.cell),$sU.cell=-1),($sU.v3||$sU.fly)&&" + $sDke + "($sU,$sDt);continue}if($sU.cell<0){if(!" + $sQh + "($sU)){($sU.v3||$sU.fly)&&" + $sDke + "($sU,$sDt);continue}$sU.dirty=!0}"
    $Text = $Text.Replace($atlasOld, $atlasNew)
  } elseif ($Text.Contains('.bodyPicture&&(!') -and $Text.Contains('.intersectsSphere(')) {
    Write-Host "[OK] Game 1.12.6+ already tests frustum before atlas allocation (bodyPicture)." -ForegroundColor Cyan
  } else {
    throw "Could not locate unit atlas allocation loop in app/index.html"
  }

  # Double atlas width (2048 -> 4096, 21 -> 42 cells per row) so the cell cap rises
  # from 3570 to 7140 on 16K-texture GPUs (and 1785 -> 3570 on 8K GPUs).
  $mAtlasConst = [regex]::Match($Text, 'const ([A-Za-z0-9_$]+)=2048,([A-Za-z0-9_$]+)=21,([A-Za-z0-9_$]+)=96;')
  $mAtlasDyn = [regex]::Match($Text, '([A-Za-z0-9_$]+)=([A-Za-z0-9_$]+)\?49:21,([A-Za-z0-9_$]+)=\2\?\1\*([A-Za-z0-9_$]+):2048,')
  $mAtlasDyn3 = [regex]::Match($Text, '([A-Za-z0-9_$]+)=([A-Za-z0-9_$]+)\?49:([A-Za-z0-9_$]+)\?28:21,([A-Za-z0-9_$]+)=\2\|\|\3\?\1\*([A-Za-z0-9_$]+):2048,')
  if ($mAtlasDyn3.Success) {
    $e1 = $mAtlasDyn3.Groups[1].Value; $e2 = $mAtlasDyn3.Groups[2].Value; $e3 = $mAtlasDyn3.Groups[3].Value; $e4 = $mAtlasDyn3.Groups[4].Value; $e5 = $mAtlasDyn3.Groups[5].Value
    $Text = $Text.Replace($mAtlasDyn3.Value, "${e1}=${e2}?49:${e3}?42:42,${e4}=${e2}||${e3}?${e1}*${e5}:4096,")
    $mCapFn = [regex]::Match($Text, '50\*Math\.floor\(\.85\*\(21\*([A-Za-z0-9_$]+)-1\)/50\)')
    if (-not $mCapFn.Success) { throw "Could not locate unit atlas cell cap in app/index.html" }
    $Text = $Text.Replace($mCapFn.Value, $mCapFn.Value.Replace('(21*', '(42*'))
  } elseif ($mAtlasDyn.Success) {
    # Game 1.11.11+: atlas size is picked at start-up (49 cols on 8K GPUs, otherwise 21 cols x 2048 px) and the cell cap is derived from 21 cols
    $e2 = $mAtlasDyn.Groups[2].Value
    $Text = $Text.Replace($mAtlasDyn.Value, $mAtlasDyn.Groups[1].Value + "=" + $e2 + "?49:42," + $mAtlasDyn.Groups[3].Value + "=" + $e2 + "?" + $mAtlasDyn.Groups[1].Value + "*" + $mAtlasDyn.Groups[4].Value + ":4096,")
    $mCapFn = [regex]::Match($Text, '50\*Math\.floor\(\.85\*\(21\*([A-Za-z0-9_$]+)-1\)/50\)')
    if (-not $mCapFn.Success) { throw "Could not locate unit atlas cell cap in app/index.html" }
    $Text = $Text.Replace($mCapFn.Value, $mCapFn.Value.Replace('(21*', '(42*'))
  } else {
  if (-not $mAtlasConst.Success) {
    throw "Could not locate unit atlas constants in app/index.html"
  }
  $atlasConstOld = $mAtlasConst.Value
  $atlasConstNew = "const " + $mAtlasConst.Groups[1].Value + "=4096," + $mAtlasConst.Groups[2].Value + "=42," + $mAtlasConst.Groups[3].Value + "=96;"
  $Text = $Text.Replace($atlasConstOld, $atlasConstNew)
  }

  # Cleanup helpers for mods/cleanup: ground (blood) reset, obstacle removal,
  #     dropped-part kill, plus a base-ground snapshot for single-buffer maps.
  $mGround = [regex]::Match($Text, 'function ([A-Za-z0-9_$]+)\(\)\{[A-Za-z0-9_$]+\.length=0,([A-Za-z0-9_$]+)!==([A-Za-z0-9_$]+)&&\2\.set\(\3\),[A-Za-z0-9_$]+\.fill\(0\),[A-Za-z0-9_$]+=0,([A-Za-z0-9_$]+)\.needsUpdate=!0\}')
  if (-not $mGround.Success) { throw "Could not locate ground-reset function in app/index.html" }
  $sQd = $mGround.Groups[1].Value
  $sUd = $mGround.Groups[2].Value
  $sBd = $mGround.Groups[3].Value
  $sGt = $mGround.Groups[4].Value

  $mDirty = [regex]::Match($Text, 'const (?<t>[A-Za-z0-9_$]+)=64;let (?<w>[A-Za-z0-9_$]+)=[A-Za-z0-9_$]+/\k<t>,(?<x>[A-Za-z0-9_$]+)=new Uint8Array\(\k<w>\*\k<w>\),(?<p>[A-Za-z0-9_$]+)=0;')
  if (-not $mDirty.Success) { throw "Could not locate ground dirty-tile state in app/index.html" }
  $sWd = $mDirty.Groups['w'].Value
  $sXd = $mDirty.Groups['x'].Value
  $sPd = $mDirty.Groups['p'].Value

  $mGs = [regex]::Match($Text, 'const ([A-Za-z0-9_$]+)=\{on:!1,ovA:1,CT:320,E:new Map')
  if (-not $mGs.Success) { throw "Could not locate big-map ground overlay in app/index.html" }
  $sGs = $mGs.Groups[1].Value

  $mObst = [regex]::Match($Text, 'function ([A-Za-z0-9_$]+)\(e\)\{const t=([A-Za-z0-9_$]+)\.indexOf\(e\);t>=0&&\2\.splice\(t,1\);for\(const t of ([A-Za-z0-9_$]+)\)if\(t\)\{const ([A-Za-z0-9_$]+)=t\.indexOf\(e\);\4>=0&&t\.splice\(\4,1\)\}')
  if (-not $mObst.Success) { throw "Could not locate obstacle-removal function in app/index.html" }
  $sXw = $mObst.Groups[1].Value

  $mParts = [regex]::Match($Text, 'let ([A-Za-z0-9_$]+)=\[\];const ([A-Za-z0-9_$]+)=\[\];let ([A-Za-z0-9_$]+)=220,([A-Za-z0-9_$]+)=0;')
  if (-not $mParts.Success) { throw "Could not locate dropped-part pool in app/index.html" }
  $sHx = $mParts.Groups[1].Value
  $sRx = $mParts.Groups[4].Value

  $mMapBase = [regex]::Match($Text, 'yield\*(?<g>[A-Za-z0-9_$]+)\(\),(?<m>[A-Za-z0-9_$]+)\.magFilter=e\.LinearFilter')
  if (-not $mMapBase.Success) { throw "Could not locate map base generator call in app/index.html" }
  $Text = $Text.Replace($mMapBase.Value, "yield*" + $mMapBase.Groups['g'].Value + "(),window.__smmCleanBase=(" + $sBd + "===" + $sUd + "?" + $sUd + ".slice():null)," + $mMapBase.Groups['m'].Value + ".magFilter=e.LinearFilter")

  $help = "window.__smmClean={" +
    "resetGround(){try{" +
      "if($sUd===$sBd){if(!window.__smmCleanBase)return !1;$sUd.set(window.__smmCleanBase);$sXd.fill(1);$sPd=$sWd*$sWd;$sGt.needsUpdate=!0;}" +
      "else{$sQd();}" +
      "if($sGs.on&&$sGs.E){for(const e of $sGs.E.values()){e.h=null;e.row=0;e.done=!1;e.ops.length=0;if(e.dirty){e.dirty.fill(1);e.dn=e.dirty.length;}}}" +
      "return !0}catch(e){return !1}}," +
    "removeObst(o){try{if(!o)return !1;$sXw(o);return !0}catch(e){return !1}}," +
    "killPart(p){try{if(!p||p.dying)return !1;p.dying=!0;p.fade=0;$sRx--;return !0}catch(e){return !1}}," +
    "get groundMode(){return($sGs.on?'big':(${sUd}===${sBd}?'one':'std'))}," +
    "get parts(){return $sHx}" +
    "};"
  $loaderAnchor = "import('app://game/mods/loader.js').catch(err=>console.error('[SMM-ModLoader]',err));"
  if (-not $Text.Contains($loaderAnchor)) { throw "Could not locate mod loader import anchor in app/index.html" }
  $Text = $Text.Replace($loaderAnchor, $help + $loaderAnchor)

  # No Steam achievements while this mod is installed: spawning and cheats would make them free.
  # One gate grants them; the three progress counters are stopped too, so nothing piles up for later.
  $id = '[A-Za-z0-9_$]+'
  $mAch = [regex]::Match($Text, "($id)=\(\)=>!$id\.on&&!$id\(\)(?=;function $id\(e\)\{return!\(!$id\[e\]\|\|)")
  if (-not $mAch.Success) { throw "Could not locate the achievement gate in app/index.html" }
  $Text = $Text.Remove($mAch.Index, $mAch.Length).Insert($mAch.Index, $mAch.Groups[1].Value + '=()=>!1')
  foreach ($counter in 'n', 'sets', 'best') {
    $mCount = [regex]::Match($Text, "function $id\(e,t\)\{(?=(const $id=)?$id\.st\.$counter\[e\])")
    if (-not $mCount.Success) { throw "Could not locate the achievement counter '$counter' in app/index.html" }
    $Text = $Text.Insert($mCount.Index + $mCount.Length, 'return;')
  }

  return $Text
}

Write-Host "Patching app.asar from app.asar.bak..."
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)
$tmpAsar = "$asarPath.tmp"

$fsIn = [System.IO.File]::OpenRead($bakPath)
try {
  $br = New-Object System.IO.BinaryReader($fsIn)
  $p1Size = $br.ReadUInt32()
  $hdrSize = $br.ReadUInt32()
  $p2Size = $br.ReadUInt32()
  $jsonLen = $br.ReadUInt32()
  $hdrBytes = $br.ReadBytes([int]$jsonLen)
  $dataOffset = [int64](8 + $hdrSize)
  $hdrJson = $utf8NoBom.GetString($hdrBytes)

  Add-Type -AssemblyName System.Web.Extensions
  $jsSer = New-Object System.Web.Script.Serialization.JavaScriptSerializer
  $jsSer.MaxJsonLength = 67108864
  $header = $jsSer.DeserializeObject($hdrJson)

  $chunks = New-Object System.Collections.Generic.List[byte[]]
  $script:curOffset = [int64]0

  function Rebuild-Node {
    param($Node, [string]$RelPath)
    $outFiles = New-Object 'System.Collections.Generic.Dictionary[string,object]'
    foreach ($key in $Node["files"].Keys) {
      $entry = $Node["files"][$key]
      $childRel = if ($RelPath) { "$RelPath/$key" } else { $key }
      if ($entry.ContainsKey("files")) {
        $outFiles[$key] = Rebuild-Node -Node $entry -RelPath $childRel
      } elseif ($entry.ContainsKey("unpacked") -and $entry["unpacked"]) {
        $outFiles[$key] = $entry
      } else {
        $origOff = [int64]$entry["offset"]
        $origSize = [int]$entry["size"]
        $fsIn.Position = $dataOffset + $origOff
        $raw = $br.ReadBytes($origSize)

        if ($childRel -eq "main.js") {
          $patched = Patch-MainJs -Text ($utf8NoBom.GetString($raw) -replace "`r`n", "`n")
          $raw = $utf8NoBom.GetBytes($patched)
          $integ = Get-AsarIntegrity -Bytes $raw
        } elseif ($childRel -eq "app/index.html") {
          $patched = Patch-IndexHtml -Text ($utf8NoBom.GetString($raw) -replace "`r`n", "`n")
          $raw = $utf8NoBom.GetBytes($patched)
          $integ = Get-AsarIntegrity -Bytes $raw
        } else {
          $integ = $entry["integrity"]
        }

        $chunks.Add($raw)
        $newEntry = New-Object 'System.Collections.Generic.Dictionary[string,object]'
        $newEntry["size"] = $raw.Length
        $newEntry["offset"] = [string]$script:curOffset
        $newEntry["integrity"] = $integ
        $outFiles[$key] = $newEntry
        $script:curOffset += $raw.Length
      }
    }
    $res = New-Object 'System.Collections.Generic.Dictionary[string,object]'
    $res["files"] = $outFiles
    return ,$res
  }

  $newHeader = Rebuild-Node -Node $header -RelPath ""
  $newJsonStr = ConvertTo-Json -InputObject $newHeader -Depth 100 -Compress
  $newJsonBytes = $utf8NoBom.GetBytes($newJsonStr)
  $jLen = $newJsonBytes.Length
  $paddedLen = ($jLen + 3) -band (-bnot 3)
  $padCount = $paddedLen - $jLen

  $fsOut = [System.IO.File]::Create($tmpAsar)
  try {
    $bw = New-Object System.IO.BinaryWriter($fsOut)
    $bw.Write([uint32]4)
    $bw.Write([uint32](4 + 4 + $paddedLen))
    $bw.Write([uint32](4 + $paddedLen))
    $bw.Write([uint32]$jLen)
    $bw.Write($newJsonBytes)
    if ($padCount -gt 0) {
      $bw.Write((New-Object byte[] $padCount))
    }
    foreach ($c in $chunks) {
      $bw.Write($c)
    }
    $bw.Flush()
  } finally {
    $fsOut.Dispose()
  }
} finally {
  $fsIn.Dispose()
}

Move-Item $tmpAsar $asarPath -Force
Write-Host "[OK] Patched app.asar successfully!" -ForegroundColor Green

if (Test-Path $modsDst) { Remove-Item $modsDst -Recurse -Force }
Copy-Item $modsSrc $modsDst -Recurse -Force
Write-Host "[OK] Installed mods/ to $modsDst" -ForegroundColor Green
Write-Host "Done! Launch SEND MORE MEN from Steam. Press F10 or Alt+S in battle for the Spawn Menu and Cleanup." -ForegroundColor Cyan
