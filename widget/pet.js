// Pixel pets widget, for the Scriptable app. The small script on your phone loads this file, so it can be improved without you doing anything.
const SITE = "https://xdnido.github.io/step-pets/", API = "https://jsckmldiovcrjkyzczrx.supabase.co/rest/v1/rpc/widget_pet", KEY = "sb_publishable_maagVnqV_016nniFnqCWww_S-Rbkzzr";
const fm = FileManager.local(), dir = fm.joinPath(fm.documentsDirectory(), "pixel-pets"); if (!fm.fileExists(dir)) fm.createDirectory(dir);
const KINDS = ["Fox","Bunny","Cat","Frog","Penguin","Owl","Hedgehog","Axolotl","Dragon","Deer","Mammoth","Turtle","Red panda","Moon moth","Jellyfish","Phoenix","Star horse","Bat","Capybara","Sky serpent","Eclipse wolf","Abyss manta","Magma bull","Thunder ram","Sun scarab","Winter swan"], STAGES = ["Baby","Kid","Teen","Adult","Legend"];
const fam = config.widgetFamily || "small";
// How far the last run came, sent along with the next one (never the name or the code). It shows where a blank widget stopped.
const V = "w9", stageFile = fm.joinPath(dir, `stage-${config.runsInWidget ? "widget" : "app"}.txt`); let before = "first"; try { if (fm.fileExists(stageFile)) before = fm.readString(stageFile); } catch (e) {}
const stage = t => { try { fm.writeString(stageFile, `${V} ${fam} ${t}`); } catch (e) {} }; stage("started");

// ----- the pet, from the server or from the last time it worked -----
const saved = fm.joinPath(dir, "pet.json"); let pet = null, bad = "";
try {
  const r = new Request(API); r.method = "POST"; r.timeoutInterval = 12; r.headers = { "apikey": KEY, "x-client-info": `pet-${V}/${fam} last: ${before}`.replace(/[^\x20-\x7e]/g, "?").slice(0, 160), "Content-Type": "application/json" }; r.body = JSON.stringify({ code: CODE });
  const got = JSON.parse(await r.loadString()); if (got && got.state && got.state.v !== 2) bad = "Open the game once first"; else if (got && got.state) { pet = got; fm.writeString(saved, JSON.stringify(got)); } else if (got === null) bad = "Copy the script again from the game";
} catch (e) { bad = "No connection"; }
if (!pet && bad === "No connection" && fm.fileExists(saved)) pet = JSON.parse(fm.readString(saved));

stage("got pet " + (pet ? "yes" : bad));
// ----- let the time since the last save go by, with the same rules as the game -----
const FAST = 10, STEPS = [100, 100, 100, 100, 100, 200, 250, 300, 350, 400], need = l => STEPS.slice(0, l).reduce((a, b) => a + b, 0) + Math.max(0, l - 10) * 500, levelOf = t => { let l = 0; while (t >= need(l + 1)) l++; return l; };
const formOf = l => l >= 10 ? 4 : l >= 5 ? 3 : l >= 3 ? 2 : l >= 1 ? 1 : 0;
let basket = 10, ripen = 0;                                  // more pets: more berries, and more room for them
function later(s, t) {
  s = Object.assign({ total: 0, warm: 0, full: 60, clean: 80, energy: 80, mood: 70, berries: 0, angry: 0, last: t, seen: t, berryAt: t, hat: "", place: "winter" }, s);
  if (s.curve !== 2 && s.total > 500) { const old = l => l <= 10 ? 100 * l : 1000 + 300 * (l - 10); let l = 5; while (s.total >= old(l + 1)) l++; s.total = need(l) + (s.total - old(l)) / (old(l + 1) - old(l)) * (need(l + 1) - need(l)); }   // saved before levels 6 and up took longer
  const min = Math.max(0, Math.min(30 * 1440, (t - s.last) / 6e4)); if (!s.hatched) { s.warm += min * 60; return s; }
  const parts = Math.min(1500, Math.ceil(min)), h = parts ? min / parts / 60 : 0;
  for (let i = 0; i < parts; i++) { const f = levelOf(s.total) < FAST;
    s.full = Math.max(0, s.full - h * (f ? 200 : 5)); s.clean = Math.max(0, s.clean - h * (f ? 100 : 4));
    if (s.asleep) { s.energy = Math.min(100, s.energy + h * 6000); if (s.energy >= 100) s.asleep = false; } else s.energy = Math.max(0, s.energy - h * (f ? 70 : 5)); }
  if (!s.angry && t - s.seen > (s.tucked ? 10 : 2) * 36e5) s.angry = 3;
  s.berries = Math.min(basket, s.berries + Math.floor(Math.max(0, t - s.berryAt) / (ripen || (levelOf(s.total) < FAST ? 3e5 : 72e5)))); return s;
}
const needs = q => !q ? "" : !q.hatched ? (q.warm >= 300 ? "Ready to hatch!" : "") : q.asleep && !q.angry ? "" : q.angry ? "Angry!" : q.full <= 0 ? "So hungry!" : q.full < 25 ? "Hungry" : q.clean < 15 ? "Filthy!" : q.energy < 20 ? "Tired" : q.clean < 40 ? "Needs a bath" : "";
// with several pets, the widget shows the one that needs you most, or else the one you played with last
let s = null, more = "";
if (pet) {
  const rest = Array.isArray(pet.others) ? pet.others.filter(o => o && o.state && KINDS[o.species]) : [], here = [pet, ...rest].filter(o => o.state.hatched);
  basket = 10 + 5 * rest.length; if (rest.length) ripen = (!here.length || here.some(o => (o.state.total || 0) < need(FAST)) ? 3e5 : 72e5) / Math.max(1, here.length);
  const now = Date.now(), all = [{ species: pet.species, s: later(pet.state, now) }]; for (const o of rest) all.push({ species: o.species, s: Object.assign(later(Object.assign({}, o.state, { curve: 2 }), now), { place: all[0].s.place, berries: all[0].s.berries }) });
  const rank = q => ["Angry!", "So hungry!", "Filthy!", "Hungry", "Tired", "Needs a bath", "Ready to hatch!"].indexOf(needs(q)) >>> 0, best = all.reduce((a, b) => rank(b.s) < rank(a.s) ? b : a), also = all.filter(q => q !== best && needs(q.s)).length;
  s = best.s; pet = Object.assign({}, pet, { species: best.species }); if (also) more = ` (+${also} more)`;
}
const level = s ? levelOf(s.total) : 0, look = Math.min(10, level);
const sleeping = s && s.asleep && !s.angry; const ready = s && !s.hatched && s.warm >= 300;
const alert = needs(s) ? needs(s) + more : "";
const name = !s ? "Pixel pets" : s.hatched ? (s.name || KINDS[pet.species]) : "Mystery egg", sub = !s ? bad : s.hatched ? `${STAGES[formOf(level)]} ${KINDS[pet.species].toLowerCase()}, level ${level}` : ready ? "Open the game" : "Keep it warm";

// ----- pictures are kept on the phone -----
async function picture(k) { const f = fm.joinPath(dir, k + ".png"); if (fm.fileExists(f)) { const i = fm.readImage(f); if (i) return i; } const i = await new Request(SITE + "widget/" + k + ".png?v=1").loadImage(); fm.writeImage(f, i); return i; }
async function heads() { const f = fm.joinPath(dir, "heads6.json"); if (fm.fileExists(f)) return JSON.parse(fm.readString(f)); const t = await new Request(SITE + "widget/heads6.json?v=1").loadString(); JSON.parse(t); fm.writeString(f, t); return JSON.parse(t); }
const canvas = (a, b) => { const d = new DrawContext(); d.size = new Size(a, b); d.respectScreenScale = false; d.opaque = false; return d; };

// Real text and real pictures lie on top of the background, so something always shows, also when iOS takes the background away.
let w = new ListWidget(); const white = new Color("#ffffff"), soft = new Color("#d0c9fa"), red = new Color("#ff9db0"), gold = new Color("#ffe066");
const line = (to, t, z, c, bold) => { const e = to.addText(t); e.font = bold ? Font.boldRoundedSystemFont(z) : Font.semiboldRoundedSystemFont(z); e.textColor = c; e.lineLimit = 1; e.minimumScaleFactor = .5; return e; };
const home = async () => {
  const size = fam === "small" ? "small" : fam === "medium" ? "medium" : "large", screen = Math.max(Device.screenSize().width, Device.screenSize().height);
  const S = screen >= 926 ? 170 : screen >= 896 ? 169 : screen >= 840 ? 158 : screen >= 780 ? 155 : screen >= 667 ? 148 : 141, k1 = S / 160;   // the short side of a widget, in points
  w.backgroundColor = new Color("#12123a"); w.setPadding(10, 12, 9, 12); let missing = "";
  try { w.backgroundImage = await picture(`bg3-${s && s.asleep ? "bed" : s ? s.place : "winter"}-${size}`); } catch (e) { missing = "Pictures are on their way"; }
  stage("background " + (missing ? "failed" : "ok")); let body = null, bw = 0, bh = 0;
  try {
    if (!s || !s.hatched) { body = await picture("egg3"); bw = 60; bh = 78; }
    else {
      const m = sleeping ? "sleep" : s.angry ? "angry" : s.full <= 0 ? "sleep" : s.mood >= 75 && !alert ? "happy" : "ok", k = `${pet.species === 6 ? "r" : "q"}${pet.species}-${look}-${m}`, a = (await heads())[k], up = s.hat ? 66 : 0;   // room above the head for a hat
      const x0 = a[3], y0 = Math.max(-up, a[4] - up), d = canvas(a[5] - x0, a[6] - y0); d.drawImageInRect(await picture(k + (s.hat && pet.species === 3 && formOf(level) >= 2 ? "-hat" : "")), new Rect(-x0, -y0, 480, 444));
      if (s.hat) d.drawImageInRect(await picture(`hat-${s.hat}-${Math.max(4, a[2])}`), new Rect((a[0] - 30) * 3 - x0, (a[1] + 2 - 40) * 3 - y0, 180, 168));
      body = d.getImage(); bw = (a[5] - x0) / 3; bh = (a[6] - y0) / 3;
    }
  } catch (e) { missing = "Pictures are on their way"; stage("pet picture " + e); }
  if (body) stage("pet picture ok");
  const show = (to, z, room, wide) => { if (!body) return; const q = Math.min(z, room / bh, wide / bw), e = to.addImage(body); e.imageSize = new Size(Math.round(bw * q), Math.round(bh * q)); return e; };
  const bars = s && s.hatched ? [["Food", s.full, "#ff6b86"], ["Clean", s.clean, "#6fd3ff"], ["Rest", s.energy, "#ffe066"]] : s ? [["Warmth", Math.min(100, s.warm / 3), "#ffb14d"]] : [];
  const bar = (v, c, a) => { const d = canvas(a * 3, 18); d.setFillColor(new Color("#ffffff", .28)); d.fillRect(new Rect(0, 0, a * 3, 18)); d.setFillColor(new Color(v < 25 ? "#ff8a3d" : c)); d.fillRect(new Rect(0, 0, Math.round(a * 3 * Math.max(3, v) / 100), 18)); return d.getImage(); };
  const third = missing || (sleeping ? "Sleeping tight" : s && s.hatched ? `${s.berries} ${s.berries === 1 ? "berry" : "berries"} ready` : "");
  if (size === "medium") {
    const full = S * 2.13; w.setPadding(0, 0, 0, 0); const row = w.addStack(), left = row.addStack(), right = row.addStack(); row.size = new Size(full, S);
    left.layoutVertically(); left.size = new Size(full * .52, S); left.addSpacer(); const mid = left.addStack(); mid.size = new Size(full * .52, 0); mid.addSpacer(); show(mid, k1, S * .74, full * .46); mid.addSpacer(); left.addSpacer(S * .19);
    right.layoutVertically(); right.size = new Size(full * .48, S); right.setPadding(12, 12, 12, 14); const wide = full * .48 - 26;
    line(right, name, 18, white, true); line(right, sub, 12, soft); right.addSpacer(3); line(right, alert || third || " ", 13, alert ? red : gold, true); right.addSpacer();
    bars.forEach(([n, v, c], i) => { if (i) right.addSpacer(5); const r = right.addStack(); r.centerAlignContent(); const t = r.addStack(); t.size = new Size(n.length > 5 ? 54 : 40, 15); line(t, n, 12, white); t.addSpacer(); const a = Math.round(wide - (n.length > 5 ? 54 : 40)); r.addImage(bar(v, c, a)).imageSize = new Size(a, 6); });
  } else {
    const L = size === "large", full = L ? S * 2.13 : S, tall = L ? S * 2.23 : S;
    line(w, name, L ? 24 : 15, white, true); line(w, alert || missing || sub, L ? 15 : 11, alert ? red : soft, !!alert); w.addSpacer();
    const mid = w.addStack(); mid.addSpacer(); show(mid, L ? k1 * 2 : k1, L ? S * 1.05 : S - 82, full - 24); mid.addSpacer(); w.addSpacer(L ? S * .48 : 4);
    if (bars.length) { const row = w.addStack(), gap = 8, a = Math.floor((full - 24 - gap * (bars.length - 1)) / bars.length); bars.forEach(([n, v, c], i) => { if (i) row.addSpacer(gap); const q = row.addStack(); q.layoutVertically(); line(q, n, L ? 14 : 10, white); q.addSpacer(2); q.addImage(bar(v, c, a)).imageSize = new Size(a, L ? 8 : 6); }); }
  }
};
const lock = () => {                                        // Lock Screen: words only
  if (fam === "accessoryCircular") { const a = w.addText(alert ? "!" : String(level)); a.font = Font.boldRoundedSystemFont(26); a.centerAlignText(); const b = w.addText(alert ? "Pet" : "Level"); b.font = Font.mediumRoundedSystemFont(11); b.centerAlignText(); return; }
  const a = w.addText(name); a.font = Font.boldRoundedSystemFont(15); a.lineLimit = 1; if (fam === "accessoryInline") return;
  const b = w.addText(alert || sub); b.font = Font.mediumRoundedSystemFont(13); b.lineLimit = 1; b.minimumScaleFactor = .7;
  if (s && s.hatched) { const c = w.addText(`Food ${Math.round(s.full)}   Clean ${Math.round(s.clean)}`); c.font = Font.mediumRoundedSystemFont(12); c.lineLimit = 1; c.minimumScaleFactor = .7; }
};
try { fam.startsWith("accessory") ? lock() : await home(); }
catch (e) { stage("error " + e); w = new ListWidget(); w.backgroundColor = new Color("#12123a"); line(w, name, 15, white, true); line(w, sub, 11, soft); const t = w.addText("Problem: " + e); t.font = Font.systemFont(10); t.textColor = red; }
let failed = ""; try { failed = fm.readString(stageFile).includes("error") ? "with error" : ""; } catch (e) {}
w.url = SITE; w.refreshAfterDate = new Date(Date.now() + 10 * 6e4);
if (config.runsInWidget) Script.setWidget(w); else await w.presentSmall();
stage("finished " + (w.backgroundImage ? "bg " : "nobg ") + failed); Script.complete();
// END OF PET WIDGET
