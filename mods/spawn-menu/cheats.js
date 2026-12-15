// Modular Cheats, Time Control, God Powers & Battle HUD for SEND MORE MEN
import { detectLang, t } from './i18n.js';

const CFG_KEY = 'smm-cheats-cfg';

const DEFAULT_CFG = {
  god: [false, false],
  ammo: [false, false],
  oneHit: [false, false],
  morale: [false, false],
  timeScale: 1,
  hud: true,
  fpsSaver: false,
};

function loadCfg() {
  const cfg = JSON.parse(JSON.stringify(DEFAULT_CFG));
  try {
    const raw = localStorage.getItem(CFG_KEY);
    if (raw) {
      const o = JSON.parse(raw);
      for (const k of ['god', 'ammo', 'oneHit', 'morale']) {
        if (Array.isArray(o[k]) && o[k].length >= 2) {
          cfg[k] = [!!o[k][0], !!o[k][1]];
        }
      }
      if (Number.isFinite(o.timeScale) && o.timeScale >= 0 && o.timeScale <= 10) {
        cfg.timeScale = o.timeScale;
      }
      if (typeof o.hud === 'boolean') cfg.hud = o.hud;
      if (typeof o.fpsSaver === 'boolean') cfg.fpsSaver = o.fpsSaver;
    }
  } catch (_) {}
  return cfg;
}

export function createCheatEngine(M, registry) {
  const cfg = loadCfg();
  let hookInstalled = false;
  let lastBattleN = -1;

  // FPS tracking
  let fps = 60;
  let frames = 0;
  let lastFpsAt = performance.now();
  let hudEl = null;
  let lastHudAt = 0;
  let lastSaverAt = 0;

  function saveCfg() {
    try {
      localStorage.setItem(CFG_KEY, JSON.stringify(cfg));
    } catch (_) {}
  }

  function installUnitHook() {
    if (hookInstalled || !M.Bb || !M.Bb.prototype) return;
    const proto = M.Bb.prototype;
    if (typeof proto.takeHit !== 'function' || proto.__smmCheatHooked) return;
    const origTakeHit = proto.takeHit;
    proto.takeHit = function (attacker, part, dmg, a4, a5, a6, heavy) {
      const t = this.team;
      if ((t === 0 || t === 1) && cfg.god[t]) {
        return false;
      }
      if (attacker && (attacker.team === 0 || attacker.team === 1) && attacker.team !== t && cfg.oneHit[attacker.team]) {
        dmg = Math.max(dmg || 0, (this.hpMax || this.hp || 100) * 10 + 9999);
        heavy = true;
      }
      return origTakeHit.call(this, attacker, part, dmg, a4, a5, a6, heavy);
    };
    proto.__smmCheatHooked = true;
    hookInstalled = true;
  }

  function applyTimeScale() {
    if (window.__dbg) {
      window.__dbg.ts = cfg.timeScale;
    }
  }

  function setTimeScale(ts) {
    cfg.timeScale = ts;
    applyTimeScale();
    saveCfg();
  }

  function toggleSideCheat(key, sideIdx) {
    if (sideIdx === -1) {
      const next = !(cfg[key][0] && cfg[key][1]);
      cfg[key][0] = next;
      cfg[key][1] = next;
    } else if (sideIdx === 0 || sideIdx === 1) {
      cfg[key][sideIdx] = !cfg[key][sideIdx];
    }
    saveCfg();
  }

  function rallySide(sideIdx) {
    let n = 0;
    for (const u of M.Sb || []) {
      if (!u || !u.alive || u.gone) continue;
      if (sideIdx !== -1 && u.team !== sideIdx) continue;
      u.hp = u.hpMax || u.hp;
      u.mor = 100;
      if (u.morS === 'wavering' || u.morS === 'broken') u.morS = 'steady';
      n++;
    }
    return n;
  }

  function killSide(sideIdx) {
    let n = 0;
    for (const u of M.Sb || []) {
      if (!u || !u.alive || u.gone) continue;
      if (sideIdx !== -1 && u.team !== sideIdx) continue;
      try {
        if (typeof u.die === 'function') u.die(null, 0, 99999, 0);
        else {
          u.hp = 0;
          u.alive = false;
        }
        n++;
      } catch (_) {}
    }
    return n;
  }

  // Cursor God Powers
  function applyPower(power, wx, wz, radius, targetTeam) {
    const units = M.Sb || [];
    const r2 = radius * radius;
    let affected = 0;

    if (power === 'strike') {
      try {
        if (window.__dbg && typeof window.__dbg.smoke === 'function') {
          window.__dbg.smoke(wx, wz);
          window.__dbg.smoke(wx + (Math.random() - 0.5) * radius * 0.4, wz + (Math.random() - 0.5) * radius * 0.4);
        }
      } catch (_) {}

      for (const u of units) {
        if (!u || !u.alive || u.gone) continue;
        const dx = u.x - wx;
        const dz = u.z - wz;
        const d2 = dx * dx + dz * dz;
        if (d2 > r2) continue;
        const dist = Math.sqrt(d2) || 0.1;
        const falloff = 1 - dist / (radius + 0.01);
        const dmg = Math.round(140 + 450 * falloff);
        try {
          if (typeof u.takeHit === 'function') u.takeHit(null, null, dmg, 0, 0, 0, true);
          else u.hp = Math.max(0, u.hp - dmg);
          if (u.alive) {
            const push = 8 * falloff;
            u.vx = (u.vx || 0) + (dx / dist) * push;
            u.vz = (u.vz || 0) + (dz / dist) * push;
            u.vy = (u.vy || 0) + 4 * falloff;
          }
          affected++;
        } catch (_) {}
      }
      return affected;
    }

    if (power === 'heal') {
      for (const u of units) {
        if (!u || !u.alive || u.gone) continue;
        const dx = u.x - wx;
        const dz = u.z - wz;
        if (dx * dx + dz * dz > r2) continue;
        u.hp = u.hpMax || u.hp;
        u.mor = 100;
        if (u.morS === 'wavering' || u.morS === 'broken') u.morS = 'steady';
        affected++;
      }
      return affected;
    }

    if (power === 'convert') {
      const team = M.ub && M.ub[targetTeam];
      const face = team && team.f != null ? (team.f > 0 ? 0 : Math.PI) : (targetTeam === 0 ? 0 : Math.PI);
      for (const u of units) {
        if (!u || !u.alive || u.gone || u.team === targetTeam) continue;
        const dx = u.x - wx;
        const dz = u.z - wz;
        if (dx * dx + dz * dz > r2) continue;
        u.team = targetTeam;
        u.fteam = targetTeam;
        u.face = face;
        u.mor = 100;
        u.morS = 'steady';
        affected++;
      }
      return affected;
    }

    if (power === 'erase') {
      for (const u of units) {
        if (!u || u.gone) continue;
        const dx = u.x - wx;
        const dz = u.z - wz;
        if (dx * dx + dz * dz > r2) continue;
        u.alive = false;
        u.gone = true;
        affected++;
      }
      return affected;
    }

    return 0;
  }

  function ensureHud() {
    if (hudEl) return hudEl;
    hudEl = document.createElement('div');
    hudEl.id = 'smm-cheat-hud';
    hudEl.style.cssText =
      'position:fixed;top:8px;left:50%;transform:translateX(-50%);z-index:9650;' +
      'display:none;gap:10px;align-items:center;padding:4px 10px;' +
      'background:rgba(14,17,12,0.86);border:1px solid #5a523b;color:#e6deca;' +
      'font-family:Silkscreen,ui-monospace,Consolas,monospace;font-size:10px;' +
      'letter-spacing:0.05em;pointer-events:none;white-space:nowrap;';
    document.body.appendChild(hudEl);
    return hudEl;
  }

  function updateHud(now) {
    frames++;
    if (now - lastFpsAt >= 500) {
      fps = Math.round((frames * 1000) / (now - lastFpsAt));
      frames = 0;
      lastFpsAt = now;
    }
    const el = ensureHud();
    const inBattle = M.bX && (M.bX.phase === 'fight' || M.bX.phase === 'deploy');
    if (!cfg.hud || !inBattle) {
      el.style.display = 'none';
      return;
    }
    if (now - lastHudAt < 250) return;
    lastHudAt = now;

    let blue = 0, red = 0, dead = 0;
    const units = M.Sb || [];
    for (let i = 0; i < units.length; i++) {
      const u = units[i];
      if (!u || u.gone) continue;
      if (!u.alive) {
        dead++;
      } else if (u.team === 0) {
        blue++;
      } else if (u.team === 1) {
        red++;
      }
    }
    const lang = (window.__smmLang) || detectLang();
    const tsLabel = cfg.timeScale === 0 ? t(lang, 'hud_pause') : `${cfg.timeScale}x`;
    const fpsCol = fps < 25 ? '#e06050' : fps < 45 ? '#d8ba68' : '#8fb862';
    el.style.display = 'flex';
    el.innerHTML =
      `<span style="color:${fpsCol}">${fps} FPS</span>` +
      `<span style="color:#7da0ee">${t(lang, 'hud_blue')}: ${blue}</span>` +
      `<span style="color:#e07864">${t(lang, 'hud_red')}: ${red}</span>` +
      `<span style="color:#8f8d7a">${t(lang, 'hud_dead')}: ${dead}</span>` +
      `<span style="color:#d8ba68">${tsLabel}</span>`;
  }

  function runFpsSaver(now) {
    if (!cfg.fpsSaver || fps >= 26 || now - lastSaverAt < 1500) return;
    lastSaverAt = now;
    const units = M.Sb || [];
    let cleared = 0;
    for (let i = 0; i < units.length && cleared < 250; i++) {
      const u = units[i];
      if (!u || u.alive || u.gone) continue;
      if (u.zombie || u.zRise != null || u.zRiseH != null || u.vRise != null || u.raised || u.skelRisen) continue;
      u.gone = true;
      cleared++;
    }
  }

  function step() {
    installUnitHook();

    if (M.bX && M.bX.n !== lastBattleN) {
      lastBattleN = M.bX.n;
      applyTimeScale();
    } else if (window.__dbg && cfg.timeScale !== 1 && window.__dbg.ts !== cfg.timeScale) {
      window.__dbg.ts = cfg.timeScale;
    }

    const needAmmo = cfg.ammo[0] || cfg.ammo[1];
    const needGod = cfg.god[0] || cfg.god[1];
    const needMorale = cfg.morale[0] || cfg.morale[1];

    if (needAmmo || needGod || needMorale) {
      const units = M.Sb || [];
      for (let i = 0; i < units.length; i++) {
        const u = units[i];
        if (!u || !u.alive || u.gone) continue;
        const t = u.team;
        if (t !== 0 && t !== 1) continue;

        if (cfg.god[t] && u.hpMax && u.hp < u.hpMax) {
          u.hp = u.hpMax;
        }
        if (cfg.morale[t]) {
          u.mor = 100;
          if (u.morS === 'wavering' || u.morS === 'broken') u.morS = 'steady';
        }
        if (cfg.ammo[t]) {
          const maxAmmo = u.mag || (u.T && u.T.rng && u.T.rng.ammo) || 0;
          if (maxAmmo > 0 && u.ammo < maxAmmo) u.ammo = maxAmmo;
          if (u.reload > 0) u.reload = 0;
          if (u.noShot > 0) u.noShot = 0;
          if (u.jams > 0) u.jams = 0;
        }
      }
    }

    const now = performance.now();
    updateHud(now);
    runFpsSaver(now);
  }

  if (registry && Array.isArray(registry.stepHooks)) {
    registry.stepHooks.push(() => step());
  }

  // Keep HUD alive even when simulation is paused (ts = 0)
  setInterval(() => {
    installUnitHook();
    if (cfg.timeScale === 0) applyTimeScale();
    updateHud(performance.now());
  }, 200);

  return {
    cfg,
    saveCfg,
    setTimeScale,
    toggleSideCheat,
    rallySide,
    killSide,
    applyPower,
  };
}
