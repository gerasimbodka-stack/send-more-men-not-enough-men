// Standalone Battle Cheat & Spawn Menu for SEND MORE MEN (F10 / Alt+S)
import { createCheatEngine } from './cheats.js';
import { LANGS, detectLang, setLang, t } from './i18n.js';

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

// Exact screen-to-ground unprojection matching fT (FOV 38) + jg (tx, ty, tz, az, el/pitch, dist, lift)
function screenToGround(M, clientX, clientY) {
  const dbg = window.__dbg;
  const cam = dbg && dbg.cam;
  if (!cam) return null;

  const md = typeof M.md === 'function' ? M.md : () => 0;
  const tx = Number.isFinite(cam.tx) ? cam.tx : (cam.mx || 0);
  const tz = Number.isFinite(cam.tz) ? cam.tz : (cam.mz || 0);
  const ty = Number.isFinite(cam.ty) ? cam.ty : md(tx, tz);
  const az = Number.isFinite(cam.az) ? cam.az : 0;
  const dist = Number.isFinite(cam.dist) ? cam.dist : 45;
  const el = Number.isFinite(cam.el) ? cam.el : (Number.isFinite(cam.pitch) ? cam.pitch : 0.62);
  const lift = Number.isFinite(cam.lift) ? cam.lift : 0;

  const cx = tx + Math.cos(az) * Math.cos(el) * dist;
  const cz = tz + Math.sin(az) * Math.cos(el) * dist;
  let cy = ty + Math.sin(el) * dist;
  cy = Math.max(cy, md(cx, cz) + 4) + lift;

  // Forward, right, up basis (right-handed, world up = +Y)
  let fx = tx - cx, fy = ty - cy, fz = tz - cz;
  const fl = Math.hypot(fx, fy, fz) || 1;
  fx /= fl; fy /= fl; fz /= fl;

  // right = normalize(forward x (0,1,0)) = (-fz, 0, fx)
  let rx = -fz, ry = 0, rz = fx;
  const rl = Math.hypot(rx, ry, rz) || 1;
  rx /= rl; rz /= rl;

  // up = right x forward
  const ux = ry * fz - rz * fy;
  const uy = rz * fx - rx * fz;
  const uz = rx * fy - ry * fx;

  const w = window.innerWidth || 1920;
  const h = window.innerHeight || 1080;
  const ndcX = (clientX / w) * 2 - 1;
  const ndcY = -(clientY / h) * 2 + 1;
  const tanHalf = Math.tan((38 * Math.PI) / 360);
  const aspect = w / h;

  let dx = fx + rx * ndcX * tanHalf * aspect + ux * ndcY * tanHalf;
  let dy = fy + ry * ndcX * tanHalf * aspect + uy * ndcY * tanHalf;
  let dz = fz + rz * ndcX * tanHalf * aspect + uz * ndcY * tanHalf;
  const dl = Math.hypot(dx, dy, dz) || 1;
  dx /= dl; dy /= dl; dz /= dl;

  if (dy > -0.002) return { x: tx, z: tz };

  // Iterative terrain intersection (matches vanilla Fle)
  let hitY = ty;
  let s = 0;
  for (let i = 0; i < 5; i++) {
    s = (hitY - cy) / dy;
    if (s < 0) return { x: tx, z: tz };
    hitY = md(cx + dx * s, cz + dz * s);
  }
  return { x: cx + dx * s, z: cz + dz * s };
}

function unitTag(uDef) {
  if (!uDef) return 'INF';
  if (uDef.mount) return 'CAV';
  if (uDef.rank === 'standard' || (uDef.gear && uDef.gear.banner)) return 'STD';
  if ((uDef.G && uDef.G.officer) || uDef.key === 'officer') return 'OFC';
  if (uDef.rank === 'skirm') return 'SKR';
  if (uDef.ranged) return 'RNG';
  return 'INF';
}

function spawnSquadAt(M, armyKey, uDef, teamIdx, cx, cz, count, form) {
  const Bb = M.Bb;
  const Sb = M.Sb;
  const ub = M.ub;
  if (!Bb || !Sb || !ub || !ub[teamIdx]) return 0;

  const team = ub[teamIdx];
  const tpl = Object.assign({}, uDef);
  if (!tpl.src) tpl.src = armyKey;

  const f = team.f != null ? team.f : (teamIdx === 0 ? 1 : -1);
  const face = f > 0 ? 0 : Math.PI;
  const Ed = (M.Ed || 112) - 4;
  const cd = (M.cd || 70) - 4;
  const czArena = (window.__dbg && window.__dbg.ter && Number.isFinite(window.__dbg.ter.cz)) ? window.__dbg.ter.cz : 0;

  const sp = uDef.mount ? 2.15 : 1.35;
  const cols =
    form === 'column' ? Math.max(1, Math.min(4, count)) :
    form === 'square' ? Math.max(1, Math.ceil(Math.sqrt(count))) :
    form === 'scatter' ? Math.max(1, Math.ceil(Math.sqrt(count))) :
    Math.max(1, Math.ceil(count / 2));

  let spawned = 0;
  for (let i = 0; i < count; i++) {
    let dx = 0, dz = 0;
    if (form === 'scatter') {
      const a = Math.random() * Math.PI * 2;
      const r = Math.sqrt(Math.random()) * Math.max(2.2, Math.sqrt(count) * 1.35);
      dx = Math.cos(a) * r;
      dz = Math.sin(a) * r;
    } else {
      const row = Math.floor(i / cols);
      const col = i % cols;
      const rows = Math.ceil(count / cols);
      dx = -f * (row - (rows - 1) * 0.5) * sp;
      dz = (col - (cols - 1) * 0.5) * sp;
    }

    const wx = clamp(cx + dx, -Ed, Ed);
    const wz = clamp(cz + dz, czArena - cd, czArena + cd);

    try {
      const u = new Bb(tpl, teamIdx, wx, wz, null);
      u.face = face;
      u.fteam = teamIdx;
      u.engaged = true;
      Sb.push(u);
      team.total = (team.total || 0) + 1;
      spawned++;
    } catch (err) {
      console.error('[SMM-SpawnMenu] Spawn failed:', err);
      break;
    }
  }
  return spawned;
}

export function init(M, registry) {
  const cheats = createCheatEngine(M, registry);
  const style = document.createElement('style');
  style.id = 'smm-spawn-menu-style';
  style.textContent = `
    body.smm-sp-placing #gl { cursor: crosshair !important; }

    #smm-sp {
      position: fixed;
      right: 12px;
      top: 52px;
      width: 316px;
      max-height: calc(100vh - 80px);
      display: none;
      flex-direction: column;
      background: #0e110c;
      border: 1px solid #6e6346;
      box-shadow:
        inset 0 0 0 1px #1d211a,
        0 0 0 2px #050705,
        0 8px 20px rgba(0,0,0,0.72);
      color: #e6deca;
      font-family: Silkscreen, ui-monospace, Consolas, monospace;
      font-size: 10px;
      letter-spacing: 0.04em;
      z-index: 9700;
      user-select: none;
    }
    #smm-sp * { box-sizing: border-box; font-family: inherit; }

    .sp-hd {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 7px 9px;
      background: #171b14;
      border-bottom: 1px solid #3c3a2f;
      color: #d8ba68;
      font-size: 11px;
      letter-spacing: 0.08em;
    }
    .sp-bd {
      padding: 8px 9px;
      display: flex;
      flex-direction: column;
      gap: 7px;
      overflow-y: auto;
    }
    .sp-lbl {
      color: #8f8d7a;
      font-size: 9px;
      letter-spacing: 0.08em;
      margin-bottom: -4px;
    }
    .sp-row {
      display: flex;
      gap: 4px;
    }
    .sp-in, .sp-sel {
      width: 100%;
      background: #090b08;
      color: #e6deca;
      border: 1px solid #3b392e;
      padding: 5px 6px;
      font-size: 10px;
      outline: none;
    }
    .sp-in:focus, .sp-sel:focus { border-color: #c8a855; }
    .sp-btn {
      flex: 1;
      background: #1a1e16;
      color: #d8d0ba;
      border: 1px solid #3d3b30;
      padding: 5px 4px;
      font-size: 9px;
      letter-spacing: 0.05em;
      cursor: pointer;
      text-align: center;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .sp-btn:hover { background: #262b20; border-color: #8d7a4a; color: #f2ead4; }
    .sp-btn.on {
      background: #2f2a1a;
      border-color: #c8a855;
      color: #f3d680;
    }
    .sp-btn.place-on {
      background: #27321d;
      border-color: #8fb862;
      color: #d6f0b0;
    }
    .sp-btn.close {
      flex: none;
      width: 22px;
      padding: 2px 0;
    }
    .sp-list {
      max-height: 196px;
      overflow-y: auto;
      background: #090b08;
      border: 1px solid #333228;
    }
    .sp-list::-webkit-scrollbar { width: 6px; }
    .sp-list::-webkit-scrollbar-track { background: #090b08; }
    .sp-list::-webkit-scrollbar-thumb { background: #3f3d30; }
    .sp-it {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 6px;
      padding: 5px 6px;
      border-bottom: 1px solid #161914;
      cursor: pointer;
      font-size: 9px;
      color: #cfc7b2;
    }
    .sp-it:hover { background: #191d16; color: #f0e8d2; }
    .sp-it.sel {
      background: #2d2718;
      color: #f3d680;
      border-left: 2px solid #c8a855;
      padding-left: 4px;
    }
    .sp-tag {
      flex: none;
      color: #8b8770;
      font-size: 8px;
      border: 1px solid #343328;
      padding: 1px 3px;
    }
    .sp-it.sel .sp-tag { color: #d8ba68; border-color: #8a743b; }
    .sp-div { height: 1px; background: #2a2c24; }
    .sp-msg {
      min-height: 12px;
      font-size: 9px;
      color: #d8ba68;
      text-align: center;
    }
    .sp-hint {
      font-size: 8px;
      color: #7c7a69;
      text-align: center;
      line-height: 1.4;
    }
    .sp-tabs {
      display: flex;
      background: #121510;
      border-bottom: 1px solid #3c3a2f;
    }
    .sp-tab {
      flex: 1;
      background: transparent;
      color: #8f8d7a;
      border: none;
      border-right: 1px solid #262920;
      padding: 6px 2px;
      font-size: 9px;
      letter-spacing: 0.06em;
      cursor: pointer;
    }
    .sp-tab:last-child { border-right: none; }
    .sp-tab:hover { color: #e6deca; background: #191d16; }
    .sp-tab.on {
      background: #232216;
      color: #f3d680;
      border-bottom: 2px solid #c8a855;
    }
    .sp-btn.danger { border-color: #7a3c35; color: #f0a89a; }
    .sp-btn.danger:hover { background: #331c19; border-color: #c86050; }
  `;
  document.head.appendChild(style);

  const panel = document.createElement('div');
  panel.id = 'smm-sp';
  panel.addEventListener('pointerdown', e => e.stopPropagation());
  panel.addEventListener('click', e => e.stopPropagation());
  panel.addEventListener('wheel', e => e.stopPropagation());
  document.body.appendChild(panel);

  let open = false;
  let lang = (window.__smmLang = detectLang());
  let tab = 'spawn'; // 'spawn' | 'cheats' | 'powers' | 'perf'
  let placeMode = true;
  let brushMode = false;
  let brushDragging = false;
  let lastBrushPos = null;
  let powerMode = 'strike'; // 'strike' | 'heal' | 'convert' | 'erase'
  let powerRadius = 12;
  let cheatSide = 0; // 0 | 1 | -1 (both)
  let teamIdx = 0;
  let armyKey = '';
  let unitKey = '';
  let search = '';
  let count = 10;
  let form = 'line';
  let msg = '';
  let msgTimer = null;

  function setMsg(t) {
    msg = t;
    clearTimeout(msgTimer);
    render();
    msgTimer = setTimeout(() => {
      msg = '';
      if (open) render();
    }, 1800);
  }

  function updateCursorClass() {
    const active = open && ((tab === 'spawn' && placeMode) || tab === 'powers');
    document.body.classList.toggle('smm-sp-placing', active);
  }

  function getSideArmyKey(tIdx) {
    const ub = M.ub || [];
    const A = ub[tIdx];
    return (A && A.D && A.D.key) ? A.D.key : '';
  }

  function getArmiesList() {
    const wt = M.wt || {};
    const sideKey = getSideArmyKey(teamIdx);
    const otherSideKeys = new Set();
    for (const A of M.ub || []) {
      if (A && A.D && A.D.key && A.D.key !== sideKey) otherSideKeys.add(A.D.key);
    }
    const keys = Object.keys(wt).filter(k => {
      const a = wt[k];
      return a && Array.isArray(a.units) && a.units.some(u => u && u.rank !== 'gun' && u.rank !== 'crew');
    });
    keys.sort((a, b) => {
      const ra = a === sideKey ? 0 : otherSideKeys.has(a) ? 1 : 2;
      const rb = b === sideKey ? 0 : otherSideKeys.has(b) ? 1 : 2;
      if (ra !== rb) return ra - rb;
      return String(wt[a].name || a).localeCompare(String(wt[b].name || b));
    });
    return keys;
  }

  function ensureArmy() {
    if (armyKey && M.wt && M.wt[armyKey]) return;
    armyKey = getSideArmyKey(teamIdx) || getArmiesList()[0] || '';
  }

  function getFilteredUnits() {
    const wt = M.wt || {};
    const army = wt[armyKey];
    if (!army || !Array.isArray(army.units)) return [];
    const q = search.trim().toLowerCase();
    return army.units.filter(u => {
      if (!u || u.rank === 'gun' || u.rank === 'crew') return false;
      if (!q) return true;
      return String(u.name || u.key || '').toLowerCase().includes(q) || String(u.key || '').toLowerCase().includes(q);
    });
  }

  function spawnAtWorld(wx, wz) {
    if (!M.bX || (M.bX.phase !== 'fight' && M.bX.phase !== 'deploy')) {
      setMsg(t(lang, 'msg_start_battle'));
      return;
    }
    const wt = M.wt || {};
    const army = wt[armyKey];
    const uDef = army && army.units && army.units.find(u => u && u.key === unitKey);
    if (!uDef) {
      setMsg(t(lang, 'msg_select_unit'));
      return;
    }
    const n = spawnSquadAt(M, armyKey, uDef, teamIdx, wx, wz, count, form);
    setMsg(n > 0 ? `${t(lang, 'msg_spawned')} ${n}x ${String(uDef.name || uDef.key).toUpperCase()}` : t(lang, 'msg_spawn_fail'));
  }

  function spawnAtCamera() {
    const cam = window.__dbg && window.__dbg.cam;
    const cx = cam && Number.isFinite(cam.tx) ? cam.tx : (cam && Number.isFinite(cam.mx) ? cam.mx : 0);
    const cz = cam && Number.isFinite(cam.tz) ? cam.tz : (cam && Number.isFinite(cam.mz) ? cam.mz : 0);
    spawnAtWorld(cx, cz);
  }

  function rallySide() {
    const n = cheats.rallySide(teamIdx);
    setMsg(`${t(lang, 'msg_rallied')} ${n} ${t(lang, 'msg_men')}`);
  }

  // Click-to-spawn or God Power directly on the battlefield ground under cursor
  window.addEventListener('pointerdown', e => {
    if (!open || e.button !== 0) return;
    if (e.target && e.target.closest && e.target.closest('#smm-sp, #smm-cl, #hudb, #hudtop, #hudtr, #minimap, #nap-hud-root')) return;
    if (!M.bX || (M.bX.phase !== 'fight' && M.bX.phase !== 'deploy')) return;

    if (tab === 'powers') {
      const hit = screenToGround(M, e.clientX, e.clientY);
      if (!hit) return;
      e.stopPropagation();
      e.preventDefault();
      const n = cheats.applyPower(powerMode, hit.x, hit.z, powerRadius, teamIdx);
      setMsg(`${t(lang, 'pwr_' + powerMode)}: ${n} ${t(lang, 'msg_affected')}`);
      return;
    }

    if (tab === 'spawn' && placeMode) {
      const hit = screenToGround(M, e.clientX, e.clientY);
      if (!hit) return;
      e.stopPropagation();
      e.preventDefault();
      spawnAtWorld(hit.x, hit.z);
      if (brushMode) {
        brushDragging = true;
        lastBrushPos = { x: hit.x, z: hit.z };
      }
    }
  }, true);

  window.addEventListener('pointermove', e => {
    if (!open || !brushDragging || !brushMode || tab !== 'spawn' || !placeMode) return;
    if (!M.bX || (M.bX.phase !== 'fight' && M.bX.phase !== 'deploy')) return;
    const hit = screenToGround(M, e.clientX, e.clientY);
    if (!hit || !lastBrushPos) return;
    const dist = Math.hypot(hit.x - lastBrushPos.x, hit.z - lastBrushPos.z);
    if (dist >= 4.5) {
      lastBrushPos = { x: hit.x, z: hit.z };
      spawnAtWorld(hit.x, hit.z);
    }
  }, true);

  window.addEventListener('pointerup', () => {
    brushDragging = false;
    lastBrushPos = null;
  }, true);

  function isCheatOn(key) {
    if (cheatSide === -1) return cheats.cfg[key][0] && cheats.cfg[key][1];
    return !!cheats.cfg[key][cheatSide];
  }

  function renderSideBtns(selectedTeam) {
    const ub = M.ub || [];
    return (ub.length ? ub : [{ team: 0 }, { team: 1 }])
      .map((A, i) => {
        if (!A) return '';
        const t = A.team != null ? A.team : i;
        const label = (A.D && (A.D.short || A.D.name)) || `SIDE ${t + 1}`;
        const col = (A.D && A.D.hud) || (t === 0 ? '#6a8ad8' : '#d8604a');
        return `<button class="sp-btn ${selectedTeam === t ? 'on' : ''}" data-team="${t}" style="border-left:3px solid ${col};">${label}</button>`;
      })
      .join('');
  }

  function render() {
    updateCursorClass();
    panel.style.display = open ? 'flex' : 'none';
    if (!open) return;

    const tabsHtml = [
      ['spawn', t(lang, 'tab_spawn')],
      ['cheats', t(lang, 'tab_cheats')],
      ['powers', t(lang, 'tab_powers')],
      ['perf', t(lang, 'tab_perf')],
    ]
      .map(([k, lbl]) => `<button class="sp-tab ${tab === k ? 'on' : ''}" data-tab="${k}">${lbl}</button>`)
      .join('');

    let bodyHtml = '';

    if (tab === 'spawn') {
      ensureArmy();
      const armies = getArmiesList();
      const units = getFilteredUnits();
      if (!units.some(u => u.key === unitKey)) {
        unitKey = units[0] ? units[0].key : '';
      }

      const sideBtns = renderSideBtns(teamIdx);
      const countBtns = [1, 5, 10, 25, 50, 100]
        .map(n => `<button class="sp-btn ${count === n ? 'on' : ''}" data-cnt="${n}">${n}</button>`)
        .join('');
      const formBtns = [
        ['line', t(lang, 'form_line')],
        ['column', t(lang, 'form_col')],
        ['square', t(lang, 'form_sq')],
        ['scatter', t(lang, 'form_sct')],
      ]
        .map(([k, lbl]) => `<button class="sp-btn ${form === k ? 'on' : ''}" data-form="${k}">${lbl}</button>`)
        .join('');
      const sideKey = getSideArmyKey(teamIdx);
      const armyOpts = armies
        .map(k => {
          const prefix = k === sideKey ? '* ' : '';
          return `<option value="${k}" ${k === armyKey ? 'selected' : ''}>${prefix}${M.wt[k].name || k}</option>`;
        })
        .join('');
      const listHtml = units.length
        ? units
            .map(
              u => `
            <div class="sp-it ${u.key === unitKey ? 'sel' : ''}" data-unit="${u.key}">
              <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${u.name || u.key}</span>
              <span class="sp-tag">${unitTag(u)}</span>
            </div>`,
            )
            .join('')
        : `<div class="sp-it" style="justify-content:center;color:#787664;">${t(lang, 'no_units')}</div>`;

      bodyHtml = `
        <div class="sp-lbl">${t(lang, 'side')}</div>
        <div class="sp-row">${sideBtns}</div>
        <div class="sp-lbl">${t(lang, 'army')}</div>
        <select class="sp-sel" id="sp-army">${armyOpts}</select>
        <input class="sp-in" id="sp-q" type="text" placeholder="${t(lang, 'filter_ph')}" value="${search.replace(/"/g, '&quot;')}" />
        <div class="sp-list">${listHtml}</div>
        <div class="sp-lbl">${t(lang, 'count')}</div>
        <div class="sp-row">${countBtns}</div>
        <div class="sp-lbl">${t(lang, 'formation')}</div>
        <div class="sp-row">${formBtns}</div>
        <div class="sp-div"></div>
        <div class="sp-row">
          <button class="sp-btn ${placeMode ? 'place-on' : ''}" data-act="place">${t(lang, placeMode ? 'place_on' : 'place_off')}</button>
          <button class="sp-btn ${brushMode ? 'on' : ''}" data-act="brush">${t(lang, brushMode ? 'brush_on' : 'brush_off')}</button>
          <button class="sp-btn" data-act="cam">${t(lang, 'at_cam')}</button>
        </div>
        <button class="sp-btn" data-act="rally">${t(lang, 'rally_heal')}</button>
        <div class="sp-msg">${msg}</div>
        <div class="sp-hint">${t(lang, 'hint_spawn')}</div>
      `;
    } else if (tab === 'cheats') {
      const tsBtns = [
        [0, t(lang, 'pause')],
        [0.25, '0.25x'],
        [0.5, '0.5x'],
        [1, '1x'],
        [2, '2x'],
        [4, '4x'],
      ]
        .map(([v, lbl]) => `<button class="sp-btn ${cheats.cfg.timeScale === v ? 'on' : ''}" data-ts="${v}">${lbl}</button>`)
        .join('');

      const targetBtns = [
        [0, t(lang, 'blue')],
        [1, t(lang, 'red')],
        [-1, t(lang, 'both')],
      ]
        .map(([v, lbl]) => `<button class="sp-btn ${cheatSide === v ? 'on' : ''}" data-cside="${v}">${lbl}</button>`)
        .join('');

      const cheatRows = [
        ['god', t(lang, 'god_mode')],
        ['ammo', t(lang, 'inf_ammo')],
        ['oneHit', t(lang, 'one_hit')],
        ['morale', t(lang, 'unbreakable')],
      ]
        .map(
          ([k, lbl]) =>
            `<button class="sp-btn ${isCheatOn(k) ? 'place-on' : ''}" data-cheat="${k}">${lbl}: ${t(lang, isCheatOn(k) ? 'on' : 'off')}</button>`,
        )
        .join('');

      bodyHtml = `
        <div class="sp-lbl">${t(lang, 'time_scale')}</div>
        <div class="sp-row">${tsBtns}</div>
        <div class="sp-div"></div>
        <div class="sp-lbl">${t(lang, 'target_side')}</div>
        <div class="sp-row">${targetBtns}</div>
        ${cheatRows}
        <div class="sp-div"></div>
        <div class="sp-row">
          <button class="sp-btn" data-act="c-rally">${t(lang, 'heal_rally')}</button>
          <button class="sp-btn danger" data-act="c-kill">${t(lang, 'kill_target')}</button>
        </div>
        <div class="sp-msg">${msg}</div>
        <div class="sp-hint">${t(lang, 'hint_cheats')}</div>
      `;
    } else if (tab === 'powers') {
      const pwrRow1 = [
        ['strike', t(lang, 'pwr_strike')],
        ['heal', t(lang, 'pwr_heal')],
      ]
        .map(([k, lbl]) => `<button class="sp-btn ${powerMode === k ? 'on' : ''}" data-pwr="${k}">${lbl}</button>`)
        .join('');
      const pwrRow2 = [
        ['convert', t(lang, 'pwr_convert')],
        ['erase', t(lang, 'pwr_erase')],
      ]
        .map(([k, lbl]) => `<button class="sp-btn ${powerMode === k ? 'on' : ''}" data-pwr="${k}">${lbl}</button>`)
        .join('');

      const radBtns = [6, 12, 20, 35]
        .map(r => `<button class="sp-btn ${powerRadius === r ? 'on' : ''}" data-rad="${r}">${r}m</button>`)
        .join('');

      bodyHtml = `
        <div class="sp-lbl">${t(lang, 'cursor_power')}</div>
        <div class="sp-row">${pwrRow1}</div>
        <div class="sp-row">${pwrRow2}</div>
        <div class="sp-lbl">${t(lang, 'radius')}</div>
        <div class="sp-row">${radBtns}</div>
        <div class="sp-lbl">${t(lang, 'convert_side')}</div>
        <div class="sp-row">${renderSideBtns(teamIdx)}</div>
        <div class="sp-div"></div>
        <div class="sp-msg">${msg}</div>
        <div class="sp-hint">${t(lang, 'hint_powers')}: ${t(lang, 'pwr_' + powerMode)} (${powerRadius}m)</div>
      `;
    } else if (tab === 'perf') {
      const langBtns = LANGS.map(
        ([code, lbl]) => `<button class="sp-btn ${lang === code ? 'on' : ''}" data-lang="${code}">${lbl}</button>`,
      ).join('');

      bodyHtml = `
        <div class="sp-lbl">${t(lang, 'language')}</div>
        <div class="sp-row">${langBtns}</div>
        <div class="sp-div"></div>
        <div class="sp-lbl">${t(lang, 'hud_perf')}</div>
        <button class="sp-btn ${cheats.cfg.hud ? 'place-on' : ''}" data-act="toggle-hud">${t(lang, 'battle_hud')}: ${t(lang, cheats.cfg.hud ? 'on' : 'off')}</button>
        <button class="sp-btn ${cheats.cfg.fpsSaver ? 'place-on' : ''}" data-act="toggle-saver">${t(lang, 'fps_saver')}: ${t(lang, cheats.cfg.fpsSaver ? 'on' : 'off')}</button>
        <div class="sp-div"></div>
        <button class="sp-btn" data-ts="1">${t(lang, 'reset_time')}</button>
        <div class="sp-msg">${msg}</div>
        <div class="sp-hint">${t(lang, 'hint_perf')}</div>
      `;
    }

    const curLangLbl = (LANGS.find(([c]) => c === lang) || LANGS[0])[1];
    panel.innerHTML = `
      <div class="sp-hd">
        <span>${t(lang, 'title')}</span>
        <div style="display:flex;gap:4px;align-items:center;">
          <button class="sp-btn" data-act="cycle-lang" style="flex:none;padding:2px 5px;font-size:8px;">${curLangLbl}</button>
          <button class="sp-btn close" data-act="close">X</button>
        </div>
      </div>
      <div class="sp-tabs">${tabsHtml}</div>
      <div class="sp-bd">${bodyHtml}</div>
    `;

    panel.querySelector('[data-act="close"]').onclick = () => {
      open = false;
      render();
    };
    panel.querySelector('[data-act="cycle-lang"]').onclick = () => {
      const idx = LANGS.findIndex(([c]) => c === lang);
      const next = LANGS[(idx + 1) % LANGS.length][0];
      lang = setLang(next);
      window.__smmLang = lang;
      render();
    };
    panel.querySelectorAll('[data-tab]').forEach(b => {
      b.onclick = () => {
        tab = b.dataset.tab;
        render();
      };
    });

    if (tab === 'spawn') {
      panel.querySelector('[data-act="place"]').onclick = () => {
        placeMode = !placeMode;
        setMsg(t(lang, placeMode ? 'msg_click_spawn' : 'msg_place_off'));
      };
      panel.querySelector('[data-act="brush"]').onclick = () => {
        brushMode = !brushMode;
        setMsg(t(lang, brushMode ? 'msg_brush_on' : 'msg_brush_off'));
      };
      panel.querySelector('[data-act="cam"]').onclick = () => spawnAtCamera();
      panel.querySelector('[data-act="rally"]').onclick = () => rallySide();
      panel.querySelector('#sp-army').onchange = e => {
        armyKey = e.target.value;
        search = '';
        render();
      };
      const inp = panel.querySelector('#sp-q');
      inp.oninput = e => {
        search = e.target.value;
        const pos = inp.selectionStart;
        render();
        const next = panel.querySelector('#sp-q');
        if (next) {
          next.focus();
          try { next.setSelectionRange(pos, pos); } catch (_) {}
        }
      };
      panel.querySelectorAll('[data-team]').forEach(b => {
        b.onclick = () => {
          teamIdx = Number(b.dataset.team) || 0;
          const sKey = getSideArmyKey(teamIdx);
          if (sKey && M.wt && M.wt[sKey]) {
            armyKey = sKey;
            search = '';
          }
          render();
        };
      });
      panel.querySelectorAll('[data-cnt]').forEach(b => {
        b.onclick = () => {
          count = Number(b.dataset.cnt) || 1;
          render();
        };
      });
      panel.querySelectorAll('[data-form]').forEach(b => {
        b.onclick = () => {
          form = b.dataset.form;
          render();
        };
      });
      panel.querySelectorAll('[data-unit]').forEach(el => {
        el.onclick = () => {
          unitKey = el.dataset.unit;
          render();
        };
      });
    } else if (tab === 'cheats') {
      panel.querySelectorAll('[data-ts]').forEach(b => {
        b.onclick = () => {
          const v = Number(b.dataset.ts);
          cheats.setTimeScale(v);
          setMsg(v === 0 ? t(lang, 'msg_paused') : `${t(lang, 'msg_time')}: ${v}x`);
        };
      });
      panel.querySelectorAll('[data-cside]').forEach(b => {
        b.onclick = () => {
          cheatSide = Number(b.dataset.cside);
          render();
        };
      });
      panel.querySelectorAll('[data-cheat]').forEach(b => {
        b.onclick = () => {
          cheats.toggleSideCheat(b.dataset.cheat, cheatSide);
          render();
        };
      });
      panel.querySelector('[data-act="c-rally"]').onclick = () => {
        const n = cheats.rallySide(cheatSide);
        setMsg(`${t(lang, 'msg_rallied')} ${n} ${t(lang, 'msg_men')}`);
      };
      panel.querySelector('[data-act="c-kill"]').onclick = () => {
        const n = cheats.killSide(cheatSide);
        setMsg(`${t(lang, 'msg_killed')} ${n} ${t(lang, 'msg_men')}`);
      };
    } else if (tab === 'powers') {
      panel.querySelectorAll('[data-pwr]').forEach(b => {
        b.onclick = () => {
          powerMode = b.dataset.pwr;
          render();
        };
      });
      panel.querySelectorAll('[data-rad]').forEach(b => {
        b.onclick = () => {
          powerRadius = Number(b.dataset.rad) || 12;
          render();
        };
      });
      panel.querySelectorAll('[data-team]').forEach(b => {
        b.onclick = () => {
          teamIdx = Number(b.dataset.team) || 0;
          render();
        };
      });
    } else if (tab === 'perf') {
      panel.querySelectorAll('[data-lang]').forEach(b => {
        b.onclick = () => {
          lang = setLang(b.dataset.lang);
          window.__smmLang = lang;
          render();
        };
      });
      panel.querySelector('[data-act="toggle-hud"]').onclick = () => {
        cheats.cfg.hud = !cheats.cfg.hud;
        cheats.saveCfg();
        render();
      };
      panel.querySelector('[data-act="toggle-saver"]').onclick = () => {
        cheats.cfg.fpsSaver = !cheats.cfg.fpsSaver;
        cheats.saveCfg();
        render();
      };
      panel.querySelectorAll('[data-ts]').forEach(b => {
        b.onclick = () => {
          cheats.setTimeScale(1);
          setMsg(t(lang, 'msg_time_reset'));
        };
      });
    }
  }

  window.addEventListener('keydown', e => {
    const tag = document.activeElement && document.activeElement.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    if (e.code === 'F10' || (e.altKey && e.code === 'KeyS')) {
      e.preventDefault();
      open = !open;
      render();
    } else if (open && tab === 'spawn' && e.code === 'KeyB') {
      e.preventDefault();
      spawnAtCamera();
    } else if (open && e.code === 'KeyP') {
      e.preventDefault();
      const next = cheats.cfg.timeScale === 0 ? 1 : 0;
      cheats.setTimeScale(next);
      setMsg(t(lang, next === 0 ? 'msg_paused' : 'msg_resumed'));
    } else if (open && e.code === 'Escape') {
      open = false;
      render();
    }
  });

  console.log('[SMM-SpawnMenu] Ready (F10 / Alt+S).');
}
