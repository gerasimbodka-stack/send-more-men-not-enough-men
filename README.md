# NOT ENOUGH MEN! — Spawn Menu & No 1000-Man Limit

**A native-styled in-battle Spawn Menu (`F10`) + 10,000-man battle size limit unlocker for *SEND MORE MEN*.**

![2090 English vs 1550 Sparta with Spawn Menu](assets/hero.jpg)

## Features
* **No 1,000-Man Limit:** Lifts the army size cap from `1,000` to **`10,000` men per side** across Custom Battles, sliders, and the Army Editor.
* **Map cleanup:** opens next to the Spawn Menu. Bodies, wrecks and dropped gear are removed automatically (each delay can be changed or turned off). Also fixes invisible soldiers in huge battles. Atlas fix and cleanup logic by [dr-meynard](https://github.com/dr-meynard).
* **In-Battle Spawn Menu (`F10` / `Alt+S`):** Native *SEND MORE MEN* UI style (`Silkscreen`, sharp brass-olive panels), completely hidden when closed.
* **Spawn Directly Under Cursor:** Enable `PLACE: ON` (default) and left-click anywhere on the battlefield to spawn squads right where you point.
* **All Armies & Units:** Pick any side (auto-switches to that side's army first), filter any unit in the game, choose count (`1 / 5 / 10 / 25 / 50 / 100`), formation (`LINE / COL / SQ / SCT`), or hit `RALLY & HEAL SIDE`.
* **Fallback Spawn at Camera (`B`):** Spawn right at the center of the camera anytime.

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

## Controls
* **`F10`** or **`Alt+S`** — Open / close the Spawn Menu in battle
* **`LMB` on ground** (when `PLACE: ON`) — Spawn selected squad under cursor
* **`B`** — Spawn selected squad at camera center

## Updating & Uninstalling
* **Updating:** Close the game and rerun the auto-installer to download and install the latest published release.
* **Uninstall / Restore Vanilla:** Run **`uninstall_mod.bat`** (or in Steam: *Properties → Installed Files → Verify integrity of game files*).
* **Compatibility error after a game update:** Rerun the auto-installer. If the error persists, report it with the game build and installer output.
