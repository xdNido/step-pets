// Pixel pets widget, for the Scriptable app. The small script on your phone loads this file, so it can be improved without you doing anything.
const SITE = "https://xdnido.github.io/step-pets/", API = "https://jsckmldiovcrjkyzczrx.supabase.co/rest/v1/rpc/widget_pet", KEY = "sb_publishable_maagVnqV_016nniFnqCWww_S-Rbkzzr";
const fm = FileManager.local(), dir = fm.joinPath(fm.documentsDirectory(), "pixel-pets"); if (!fm.fileExists(dir)) fm.createDirectory(dir);
const KINDS = ["Fox","Bunny","Cat","Frog","Penguin","Owl","Hedgehog","Axolotl","Dragon","Deer"], STAGES = ["Baby","Kid","Teen","Adult","Legend"];
const fam = config.widgetFamily || "small";

// ----- the pet, from the server or from the last time it worked -----
const saved = fm.joinPath(dir, "pet.json"); let pet = null, bad = "";
try {
  const r = new Request(API); r.method = "POST"; r.timeoutInterval = 12; r.headers = { "apikey": KEY, "Content-Type": "application/json" }; r.body = JSON.stringify({ code: CODE });
  const got = JSON.parse(await r.loadString()); if (got && got.state && got.state.v !== 2) bad = "Open the game once first"; else if (got && got.state) { pet = got; fm.writeString(saved, JSON.stringify(got)); } else if (got === null) bad = "Copy the script again from the game";
} catch (e) { bad = "No connection"; }
if (!pet && bad === "No connection" && fm.fileExists(saved)) pet = JSON.parse(fm.readString(saved));

// ----- let the time since the last save go by, with the same rules as the game -----
const FAST = 10, need = l => l <= FAST ? 100 * l : 100 * FAST + 7200 * (l - FAST), levelOf = t => { let l = 0; while (t >= need(l + 1)) l++; return l; };
const formOf = l => l >= 10 ? 4 : l >= 5 ? 3 : l >= 3 ? 2 : l >= 1 ? 1 : 0;
function later(s, t) {
  s = Object.assign({ total: 0, warm: 0, full: 60, clean: 80, energy: 80, mood: 70, berries: 0, angry: 0, last: t, seen: t, berryAt: t, hat: "", place: "winter" }, s);
  const min = Math.max(0, Math.min(30 * 1440, (t - s.last) / 6e4)); if (!s.hatched) { s.warm += min * 60; return s; }
  const parts = Math.min(1500, Math.ceil(min)), h = parts ? min / parts / 60 : 0;
  for (let i = 0; i < parts; i++) { const f = levelOf(s.total) < FAST, speed = (s.clean >= 60 ? 1.5 : s.clean < 15 ? .5 : 1) * (s.angry ? .5 : 1);
    if (s.full > 0) s.total += 500 * h * speed; s.full = Math.max(0, s.full - h * (f ? 200 : 5)); s.clean = Math.max(0, s.clean - h * (f ? 100 : 4));
    if (s.asleep) { s.energy = Math.min(100, s.energy + h * 6000); if (s.energy >= 100) s.asleep = false; } else s.energy = Math.max(0, s.energy - h * (f ? 70 : 5)); }
  if (!s.angry && t - s.seen > (s.tucked ? 10 : 2) * 36e5) s.angry = 3;
  s.berries = Math.min(10, s.berries + Math.floor(Math.max(0, t - s.berryAt) / (levelOf(s.total) < FAST ? 3e5 : 72e5))); return s;
}
const s = pet ? later(pet.state, Date.now()) : null, level = s ? levelOf(s.total) : 0, look = Math.min(10, level);
const sleeping = s && s.asleep && !s.angry; const ready = s && !s.hatched && s.warm >= 300;
const alert = !s ? "" : !s.hatched ? (ready ? "Ready to hatch!" : "") : sleeping ? "" : s.angry ? "Angry!" : s.full <= 0 ? "So hungry!" : s.full < 25 ? "Hungry" : s.clean < 15 ? "Filthy!" : s.energy < 20 ? "Tired" : s.clean < 40 ? "Needs a bath" : "";
const name = !s ? "Pixel pets" : s.hatched ? (s.name || KINDS[pet.species]) : "Mystery egg", sub = !s ? bad : s.hatched ? `${STAGES[formOf(level)]} ${KINDS[pet.species].toLowerCase()}, level ${level}` : ready ? "Open the game" : "Keep it warm";

// ----- pictures are kept on the phone -----
async function picture(k) { const f = fm.joinPath(dir, k + ".png"); if (fm.fileExists(f)) { const i = fm.readImage(f); if (i) return i; } const i = await new Request(SITE + "widget/" + k + ".png?v=1").loadImage(); fm.writeImage(f, i); return i; }
async function heads() { const f = fm.joinPath(dir, "heads.json"); if (fm.fileExists(f)) return JSON.parse(fm.readString(f)); const t = await new Request(SITE + "widget/heads.json?v=1").loadString(); JSON.parse(t); fm.writeString(f, t); return JSON.parse(t); }

const w = new ListWidget(); w.url = SITE; w.refreshAfterDate = new Date(Date.now() + 10 * 6e4);
if (fam.startsWith("accessory")) {                          // Lock Screen: words only
  if (fam === "accessoryCircular") { const a = w.addText(alert ? "!" : String(level)); a.font = Font.boldRoundedSystemFont(26); a.centerAlignText(); const b = w.addText(alert ? "Pet" : "Level"); b.font = Font.mediumRoundedSystemFont(11); b.centerAlignText(); }
  else { const a = w.addText(name); a.font = Font.boldRoundedSystemFont(15); a.lineLimit = 1; if (fam !== "accessoryInline") { const b = w.addText(alert || sub); b.font = Font.mediumRoundedSystemFont(13); b.lineLimit = 1; b.minimumScaleFactor = .7; if (s && s.hatched) { const c = w.addText(`Food ${Math.round(s.full)}   Clean ${Math.round(s.clean)}`); c.font = Font.mediumRoundedSystemFont(12); c.lineLimit = 1; c.minimumScaleFactor = .7; } } }
} else {
  const size = fam === "small" ? "small" : fam === "medium" ? "medium" : "large", [W, H] = { small: [480, 480], medium: [1020, 480], large: [1020, 1068] }[size];
  const d = new DrawContext(); d.size = new Size(W, H); d.respectScreenScale = false; d.opaque = true;
  const col = (h, a) => new Color(h, a === undefined ? 1 : a), pill = (x, y, a, b, r, c) => { const p = new Path(); p.addRoundedRect(new Rect(x, y, a, b), r, r); d.addPath(p); d.setFillColor(c); d.fillPath(); };
  const text = (t, x, y, a, z, c, bold, al) => { d.setFont(bold ? Font.boldRoundedSystemFont(z) : Font.semiboldRoundedSystemFont(z)); d.setTextColor(c); al === "c" ? d.setTextAlignedCenter() : al === "r" ? d.setTextAlignedRight() : d.setTextAlignedLeft(); d.drawTextInRect(t, new Rect(x, y, a, z * 1.35)); };
  const fitted = (t, z, room) => Math.min(z, Math.floor(room / Math.max(1, t.length * .64)));
  d.setFillColor(col("#14103f")); d.fillRect(new Rect(0, 0, W, H));
  const Z = size === "large" ? 2 : 1, PX0 = size === "small" ? 240 : size === "medium" ? 270 : 510, GY = 3 * { small: 122, medium: 126, large: 226 }[size];
  try {
    const place = s && s.asleep ? "bed" : s ? s.place : "winter"; d.drawImageInRect(await picture(`bg-${place}-${size}`), new Rect(0, 0, W, H));
    if (s && !s.hatched || !s) d.drawImageInRect(await picture("egg"), new Rect(PX0 - 100 * Z, GY - 142 * Z, 200 * Z, 147 * Z));
    else {
      const m = sleeping ? "sleep" : s.angry ? "angry" : s.full <= 0 ? "sleep" : s.mood >= 75 && !alert ? "happy" : "ok", k = `${pet.species}-${look}-${m}`, hatted = s.hat && pet.species === 3 && formOf(level) >= 2 ? "-hat" : "";
      const X = PX0 - 240 * Z, Y = GY - 420 * Z; d.drawImageInRect(await picture(k + hatted), new Rect(X, Y, 480 * Z, 444 * Z));
      if (s.hat) { const a = (await heads())[k]; d.drawImageInRect(await picture(`hat-${s.hat}-${Math.max(4, a[2])}`), new Rect(X + (a[0] - 30) * 3 * Z, Y + (a[1] + 2 - 40) * 3 * Z, 180 * Z, 168 * Z)); }
    }
  } catch (e) { text("Pictures are on their way", 30, H / 2 - 20, W - 60, 30, col("#ffffff"), true, "c"); }
  if (sleeping) { d.setFillColor(col("#0b0830", .5)); d.fillRect(new Rect(0, 0, W, H)); text("Z z z", PX0 + 40 * Z, GY - 230 * Z, 160 * Z, 44 * Z, col("#ffffff"), true); }
  const bars = s && s.hatched ? [["Food", s.full, "#ff6b86"], ["Clean", s.clean, "#6fd3ff"], ["Rest", s.energy, "#ffe066"]] : s ? [["Warmth", Math.min(100, s.warm / 3), "#ffb14d"]] : [], ink = col("#ffffff"), panel = col("#14103f", .92);
  const bar = (x, y, a, v, c) => { pill(x, y, a, 15, 7.5, col("#4d47ab")); if (v > 2) pill(x, y, Math.max(15, a * v / 100), 15, 7.5, col(v < 25 ? "#ff8a3d" : c)); };
  if (size === "medium") {
    pill(546, 36, 438, 408, 42, panel); text(name, 578, 58, 374, fitted(name, 52, 374), ink, true); text(sub, 578, 124, 374, fitted(sub, 33, 374), col("#d0c9fa"));
    if (alert) { pill(578, 176, 374, 62, 31, col("#d92f55")); text(alert, 588, 187, 354, fitted(alert, 34, 340), ink, true, "c"); }
    else if (s && s.hatched) text(sleeping ? "Sleeping tight" : `${s.berries} ${s.berries === 1 ? "berry" : "berries"} ready`, 578, 186, 374, 32, col("#ffe066"), true);
    bars.forEach(([n, v, c], i) => { const L = s.hatched ? 0 : 40; text(n, 578, 262 + i * 56, 110 + L, 32, ink); bar(690 + L, 277 + i * 56, 262 - L, v, c); });
  } else {
    const big = size === "large" ? 1.5 : 1; pill(24, 22, size === "large" ? 620 : 432, size === "large" ? 172 : 106, 34, col("#14103f", .8));
    text(name, 46, 30 * big, (size === "large" ? 580 : 388), fitted(name, 44 * big, 388 * big), ink, true);
    if (alert) text(alert, 46, 82 * big - 4, 388 * big, fitted(alert, 32 * big, 388 * big), col("#ff9db0"), true); else text(sub, 46, 82 * big - 4, 388 * big, fitted(sub, 30 * big, 388 * big), col("#d0c9fa"));
    if (bars.length) { const top = H - (size === "large" ? 150 : 98), wide = (W - 48 - 32) / bars.length; pill(24, top, W - 48, size === "large" ? 126 : 78, 30, panel); bars.forEach(([n, v, c], i) => { const x = 42 + i * wide; text(n, x, top + (size === "large" ? 18 : 6), wide - 20, size === "large" ? 42 : 30, ink); bar(x, top + (size === "large" ? 84 : 48), wide - 22, v, c); }); }
  }
  w.setPadding(0, 0, 0, 0); w.backgroundImage = d.getImage();
}
if (config.runsInWidget) Script.setWidget(w); else await w.presentSmall();
Script.complete();
// END OF PET WIDGET
