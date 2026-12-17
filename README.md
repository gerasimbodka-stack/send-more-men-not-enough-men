# NOT ENOUGH MEN! — Sandbox Cheat & Spawn Suite (v2.0)

**A native-styled in-battle Cheat, God Powers, Performance & Spawn Menu (`F10`) + 10,000-man battle size limit unlocker for *SEND MORE MEN*.**

![2090 English vs 1550 Sparta with Spawn Menu](assets/hero.jpg)

## Features
* **No 1,000-Man Limit:** Lifts the army size cap from `1,000` to **`10,000` men per side** across Custom Battles, sliders, and the Army Editor.
* **Map cleanup:** opens next to the Spawn Menu. Bodies, wrecks and dropped gear are removed automatically (each delay can be changed or turned off). Also fixes invisible soldiers in huge battles. Atlas fix and cleanup logic by [dr-meynard](https://github.com/dr-meynard).
* **In-Battle 4-Tab Menu (`F10` / `Alt+S`):** Native *SEND MORE MEN* UI style (`Silkscreen`, sharp brass-olive panels), completely hidden when closed:
  * **SPAWN:** Pick any side/army/unit, choose count (`1 / 5 / 10 / 25 / 50 / 100`) & formation (`LINE / COL / SQ / SCT`), click ground to spawn (`PLACE: ON`), hold & drag to paint squads (`BRUSH: ON`), or spawn at camera (`B`).
  * **CHEATS:** Time Scale (`PAUSE 0x`, `0.25x`, `0.5x`, `1x`, `2x`, `4x`), per-side (`BLUE / RED / BOTH`) **God Mode**, **Infinite Ammo / No Reload**, **One-Hit Kill**, **Unbreakable Morale**, plus **Heal & Rally** / **Kill Target**.
  * **POWERS:** Cursor God Powers (`6m / 12m / 20m / 35m` radius) — **Arty Strike** (blast + knockback + smoke), **Heal Wave**, **Mind Control** (convert side), and **Erase Units**.
  * **PERF:** Live **Battle HUD** (`FPS | BLUE | RED | DEAD | TIME`), **Auto FPS Saver** (auto-clears corpses when FPS drops below 26), and **Multi-Language UI** (`EN / RU / 中文` with auto-detection).

---

## How to Install (Windows / Steam)

> **Important:** Close **SEND MORE MEN** before installing or uninstalling.

### Option 1 — Easiest (1-Click Auto-Installer)
1. Download **`SMM-NotEnoughMen-AutoInstall.bat`** from the [GitHub](https://github.com/gerasimbodka-stack/send-more-men-not-enough-men/releases/latest/download/SMM-NotEnoughMen-AutoInstall.bat). · [**Uninstall**](https://github.com/gerasimbodka-stack/send-more-men-not-enough-men/releases/latest/download/SMM-Uninstall.bat)
2. Save it anywhere (for example, your **Desktop** or **Downloads** folder) and **double-click it**.
3. It automatically downloads the latest release, finds your Steam `SEND MORE MEN` folder, backs up `app.asar.bak`, and installs the mod.
4. Launch **SEND MORE MEN** from Steam!

### Option 2 — Manual Install (ZIP)
1. Download **`Source code (zip)`** from the [**Latest Release**](https://github.com/gerasimbodka-stack/send-more-men-not-enough-men/releases/latest).
2. **Extract the ZIP anywhere outside the game folder** (e.g., Desktop or Downloads — *you do NOT need to unpack it into the Steam folder*).
3. Open the extracted folder and double-click **`install_mod.bat`**.
   * It automatically detects your Steam `SEND MORE MEN` installation, backs up the original `resources\app.asar.bak`, patches `app.asar`, and copies the `mods\` folder into the game directory.
4. Launch **SEND MORE MEN** from Steam!

---

## Achievements

Steam achievements are turned off while this mod is installed. Ones you already have stay. Uninstall the mod to earn them again.

## Keep the mod after game updates

A game update removes script mods. If you installed from the ZIP (keep the folder), you can have the mod put back automatically: in Steam open *SEND MORE MEN > Properties > Launch options* and enter, with your own folder path:

```
"C:\path\to\this-folder\SMM-Launch.bat" %command%
```

If a game update changes too much for the installer, the game starts without the mod and you need a newer mod version.

## Nothing happens on F10 / Alt+S?
When the mod is installed, a small **NOT ENOUGH MEN is installed** note shows in the bottom left corner as the game starts.

* **No note:** the mod is not in the game. Every Steam game update removes it. Close the game, run **`SMM-NotEnoughMen-AutoInstall.bat`** again and check that it ends with `Patched app.asar successfully`. Downloading or cloning the files is not enough: the installer has to run.
* **Note shows, but no menu:** start a battle and press `F10` (on some laptops `Fn+F10`) or `Alt+S`.
* **Still nothing:** open an [issue](https://github.com/gerasimbodka-stack/send-more-men-not-enough-men/issues) with the installer's output.

## Controls
* **`F10`** or **`Alt+S`** — Open / close the menu in battle
* **`LMB` on ground** — Spawn squad (`SPAWN` tab) or cast power (`POWERS` tab)
* **`B`** — Spawn selected squad at camera center (`SPAWN` tab)
* **`P`** — Quick Pause / Resume simulation (while menu is open)

## Updating & Uninstalling
* **Updating:** Close the game and rerun the auto-installer to download and install the latest published release.
* **Uninstall / Restore Vanilla:** Run **`uninstall_mod.bat`** (or in Steam: *Properties → Installed Files → Verify integrity of game files*).
* **Compatibility error after a game update:** Rerun the auto-installer. If the error persists, report it with the game build and installer output.
