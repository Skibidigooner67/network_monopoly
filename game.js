(() => {
"use strict";

const $ = id => document.getElementById(id);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const fmt = (str, o) => str.replace(/\{(\w+)\}/g, (_, k) => o[k]);
const REDUCED = matchMedia("(prefers-reduced-motion: reduce)").matches;
const T = ms => REDUCED ? 10 : ms;          // 動畫時間（開啟「減少動態效果」時幾乎瞬間完成）
const R = (ms, reducedMs = 250) => REDUCED ? reducedMs : ms; // 提示停頓時間（減少動態模式下同步縮短）
const COLORS = ["#c66050", "#528eae", "#59865b", "#be8b36", "#9071b1"];
const SLOTS = [[.2,.57],[.5,.57],[.8,.57],[.35,.78],[.65,.78]];
const LAYOUT = Object.freeze([...BOARD_LAYOUT]);
const LAP = LAYOUT.length;                // 繞完一圈的步數：回到起點（= 終點）就獲勝

// 20 格回字型座標（6x6 外圍，順時針）：[列, 行]
const COORDS = [];
for (let c = 0; c < 6; c++) COORDS.push([0, c]);
for (let r = 1; r < 6; r++) COORDS.push([r, 5]);
for (let c = 4; c >= 0; c--) COORDS.push([5, c]);
for (let r = 4; r >= 1; r--) COORDS.push([r, 0]);

// 題庫抽題：Fisher-Yates 均勻洗牌後依序抽，抽完再洗，避免短時間重複
const makeBag = list => {
  let bag = [];
  return () => {
    if (!bag.length) {
      bag = [...list];
      for (let i = bag.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [bag[i], bag[j]] = [bag[j], bag[i]];
      }
    }
    return bag.pop();
  };
};
const nextMCQ = makeBag(MCQ_list), nextTOF = makeBag(TOF_list);

// 重新觸發單次 CSS 動畫並自動清理重疊計時器，避免殘留與競態
const classTimers = new WeakMap();
function restartClass(el, cls, ms) {
  if (!el) return;
  let map = classTimers.get(el);
  if (map && map.has(cls)) { clearTimeout(map.get(cls)); map.delete(cls); }
  el.classList.remove(cls);
  void el.offsetWidth;
  el.classList.add(cls);
  if (ms) {
    if (!map) { map = new Map(); classTimers.set(el, map); }
    map.set(cls, setTimeout(() => { el.classList.remove(cls); map.delete(cls); }, ms));
  }
}

let players = [], tiles = [], cur = 0, rot = 0, picked = 0, turnNumber = 0, gameEnded = false;
let phase = "INTRO", activeTurnId = 0;
const TILE_ICONS = { 1: "choice", 2: "check", 3: "spark" };
const svgIcon = name => `<svg class="icon" aria-hidden="true"><use href="#i-${name}"/></svg>`;
const MAX_FX_NODES = 48;
function spawnFxNode(el, removeMs, layerId = "fxLayer") {
  const layer = $(layerId) || document.body;
  while (layer.childElementCount >= MAX_FX_NODES) layer.firstElementChild.remove();
  layer.append(el);
  setTimeout(() => { if (el.parentNode) el.remove(); }, removeMs);
}

// 計分只記錄答題表現，並快取 DOM 參照避免每步重複查詢與重排
let lastCurrentTileIdx = -1;
function buildScoreboard() {
  const board = $("scoreboard");
  board.style.setProperty("--player-count", players.length);
  board.innerHTML = players.map(p => `
    <article class="player-score" id="score-${p.i}" style="--player-color:${COLORS[p.i]};--player-tint:${COLORS[p.i]}12">
      <div class="score-top"><img class="score-avatar" src="${CHARACTER_IMAGES[p.i]}" alt="">
        <div class="score-name">玩家 ${p.i + 1}</div>
        <div class="score-correct"><strong class="correct-count">0</strong><small>題</small></div>
      </div>
      <div class="progress-track" role="progressbar" aria-label="玩家 ${p.i + 1} 環遊進度" aria-valuemin="0" aria-valuemax="${LAP}" aria-valuenow="0"><div class="progress-fill"></div></div>
      <div class="score-bottom"><span class="score-status"></span><span class="score-progress">0 / ${LAP}</span></div>
    </article>`).join("");
  board.querySelectorAll("img").forEach(img => { img.onerror = () => { img.hidden = true; }; });
  players.forEach(p => {
    const card = $("score-" + p.i);
    if (!card) return;
    p.scoreRefs = {
      card,
      count: card.querySelector(".correct-count"),
      fill: card.querySelector(".progress-fill"),
      track: card.querySelector(".progress-track"),
      progress: card.querySelector(".score-progress"),
      status: card.querySelector(".score-status")
    };
  });
  renderScores();
}

function renderScores() {
  players.forEach(p => {
    const r = p.scoreRefs; if (!r) return;
    const progress = Math.min(p.pos, LAP);
    r.card.classList.toggle("is-active", p.i === cur);
    r.count.textContent = p.correct;
    r.fill.style.width = progress / LAP * 100 + "%";
    r.track.setAttribute("aria-valuenow", progress);
    r.progress.textContent = `${progress} / ${LAP}`;
    const effects = [
      [p.slow, CARDS.slow.name],
      [p.skip, CARDS.flat.name],
      [p.hint, CARDS.boost.name],
      [p.immune, CARDS.immune.name],
      [p.doubleReady, "雙倍待用"],
      [p.doubleActive ? 1 : 0, "本回合 ×2"],
      [p.doubleRest ? 1 : 0, "下回合休息"]
    ].filter(([cnt]) => cnt > 0).map(([cnt, name]) => cnt > 1 ? `${name} ×${cnt}` : name);
    r.card.classList.toggle("has-effect", effects.length > 0);
    const status = effects.join(" · ") || (p.pos >= LAP ? "已抵達" : p.i === cur ? "回合中" : "等待中");
    if (r.status.textContent !== status) {
      r.status.textContent = status;
      r.status.title = status;
    }
  });
  const nextTileIdx = players[cur] ? players[cur].pos % LAP : -1;
  if (nextTileIdx !== lastCurrentTileIdx) {
    if (lastCurrentTileIdx >= 0 && tiles[lastCurrentTileIdx]) tiles[lastCurrentTileIdx].classList.remove("current-tile");
    if (nextTileIdx >= 0 && tiles[nextTileIdx]) tiles[nextTileIdx].classList.add("current-tile");
    lastCurrentTileIdx = nextTileIdx;
  }
}

// 規則說明直接讀取既有 data，與實際卡牌效果同步。
$("rulesSeconds").textContent = ANSWER_SECONDS;
$("rulesTiles").innerHTML = Object.entries(TILE_EFFECTS).map(([type, fx]) =>
  `<div class="rule-tile">${svgIcon(TILE_ICONS[type])}<b>${fx.name}</b><span>${fx.desc}</span></div>`).join("");
$("rulesCards").innerHTML = Object.values(CARDS).map(c =>
  `<div class="rule-card"><b>${c.name}</b><span>${c.desc}</span></div>`).join("");
$("helpBtn").addEventListener("click", () => { if (!$("rulesDialog").open) $("rulesDialog").showModal(); });
$("closeRulesBtn").addEventListener("click", () => $("rulesDialog").close());
$("rulesDialog").addEventListener("click", e => {
  if (e.target !== $("rulesDialog")) return;
  const r = e.target.getBoundingClientRect();
  if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) e.target.close();
});
$("fullscreenBtn").hidden = !document.fullscreenEnabled;
$("fullscreenBtn").addEventListener("click", async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch { $("fullscreenBtn").title = "可使用瀏覽器選單開啟全螢幕"; }
});
document.addEventListener("fullscreenchange", () => {
  const label = document.fullscreenElement ? "離開全螢幕" : "進入全螢幕";
  $("fullscreenBtn").title = label; $("fullscreenBtn").setAttribute("aria-label", label);
});

// 人數選擇
for (let i = 1; i <= 5; i++) {
  const b = document.createElement("button");
  b.textContent = i;
  b.setAttribute("aria-label", `${i} 位玩家`); b.setAttribute("aria-pressed", "false");
  b.addEventListener("click", e => {
    if (!e.isTrusted || phase !== "SETUP") return;
    picked = i;
    [...$("countBtns").children].forEach(x => { x.classList.toggle("on", x === b); x.setAttribute("aria-pressed", String(x === b)); });
    $("selectionHint").textContent = `${i} 位冒險家，準備好就出發！`;
    $("confirmBtn").disabled = false;
  });
  $("countBtns").append(b);
}
$("confirmBtn").addEventListener("click", e => {
  if (!e.isTrusted || phase !== "SETUP") return;
  startGame(picked);
});
$("againBtn").addEventListener("click", () => location.reload());

// 轉盤數字
[1, 2, 3].forEach((n, i) => {
  const s = document.createElement("span"), a = i * 120 + 60;
  s.textContent = n;
  s.style.transform = `rotate(${a}deg) translateY(-1.56em) rotate(${-a}deg)`;
  $("wheel").append(s);
});

function startGame(count) {
  if (phase !== "SETUP" || !Number.isInteger(count) || count < 1 || count > 5 || players.length) return;
  phase = "STARTING";
  $("confirmBtn").disabled = true;
  $("confirmBtn").blur();
  $("setup").hidden = true; $("board").hidden = false;
  tiles = LAYOUT.map((type, i) => {
    const d = document.createElement("div"), [r, c] = COORDS[i];
    const label = i === 0 ? LABELS.start : TILE_EFFECTS[type].name;
    d.className = "tile t" + type + (i === 0 ? " start edge" : "");
    d.style.gridArea = `${r + 1} / ${c + 1}`;
    // 邊緣與角落格子的縮放基準稍微向內偏移，放大時不會被螢幕邊框裁切
    const ox = c === 0 ? "25%" : c === 5 ? "75%" : "50%";
    const oy = r === 0 ? "25%" : r === 5 ? "75%" : "50%";
    d.style.transformOrigin = `${ox} ${oy}`;
    const note = i === 0 ? "繞一圈獲勝" : type === 3 ? "抽技能卡" : `答對 +${TILE_EFFECTS[type].correctSteps} 步`;
    d.innerHTML = `<div class="tile-header"><b>${String(i + 1).padStart(2, "0")}</b><span>${label}</span></div><span class="tile-note">${note}</span><span class="tile-icon">${svgIcon(i === 0 ? "flag" : TILE_ICONS[type])}</span>`;
    d.setAttribute("aria-label", `第 ${i + 1} 格，${label}，${note}`);
    $("board").append(d);
    return d;
  });
  players = Array.from({ length: count }, (_, i) => {
    const el = document.createElement("div");
    el.className = "token"; el.style.background = COLORS[i]; el.textContent = i + 1;
    el.style.setProperty("--player-color", COLORS[i]); el.setAttribute("aria-label", `玩家 ${i + 1} 棋子`);
    el.style.transitionDuration = T(MOVE_MS) + "ms";
    const img = new Image();
    img.onload = () => el.classList.add("has-img");   // 圖檔載入成功：由圖檔決定外觀
    img.onerror = () => img.remove();                  // 找不到圖檔時，改顯示彩色編號圓點
    img.src = CHARACTER_IMAGES[i]; img.alt = "";
    el.append(img); $("board").append(el);
    const number = document.createElement("span"); number.className = "token-number"; number.textContent = i + 1; el.append(number);
    const badges = document.createElement("div"); badges.className = "badges"; el.append(badges);
    const p = { pos: 0, el, i, badges, slow: 0, skip: 0, hint: 0, immune: 0, correct: 0, answered: 0,
      doubleReady: 0, doubleActive: false, doubleRest: false,
      stats: {
        flatHits: 0, flatBlocked: 0, slowHits: 0, slowDealt: 0,
        boostUsed: 0, doubleUsed: 0, doubleDeclined: 0,
        timeouts: 0, wrongCount: 0,
        rollSum: 0, rollCount: 0, rollOnes: 0, rollThrees: 0
      }
    }; place(p); return p;
  });
  buildScoreboard();
  startTurn();
  $("spinBtn").focus({ preventScroll: true });
}

function place(p) {
  const tile = tiles[p.pos % LAP], [sx, sy] = SLOTS[p.i];
  // 從實際棋格位置計算，支援滿版間距、邊框與視窗縮放。
  const half = Math.max(p.el.offsetWidth, p.el.offsetHeight) / 2 + 2;
  p.el.style.left = tile.offsetLeft + Math.max(half, Math.min(tile.offsetWidth - half, tile.offsetWidth * sx)) + "px";
  p.el.style.top = tile.offsetTop + Math.max(half, Math.min(tile.offsetHeight - half, tile.offsetHeight * sy)) + "px";
}
let resizeRaf = 0;
window.addEventListener("resize", () => {
  if (resizeRaf) return;
  resizeRaf = requestAnimationFrame(() => {
    resizeRaf = 0;
    if (!players.length) return;
    const prevDurs = players.map(p => {
      const prev = p.el.style.transitionDuration;
      p.el.style.transitionDuration = "0ms";
      place(p);
      return prev;
    });
    // 強制重排一次使 0ms 瞬移生效，再恢復移動動畫時間
    void $("board").offsetWidth;
    players.forEach((p, idx) => { p.el.style.transitionDuration = prevDurs[idx]; });
  });
});

// 踩到格子時的按鈕式放大特效（使用計時器表防止重疊閃爍）
const tilePulseTimers = new WeakMap();
function pulseTile(idx, isLanding = false) {
  const tile = tiles[idx];
  if (!tile) return;
  if (tilePulseTimers.has(tile)) clearTimeout(tilePulseTimers.get(tile));
  tile.classList.remove("stepped", "landed");
  void tile.offsetWidth;
  tile.classList.add("stepped");
  if (isLanding) tile.classList.add("landed");
  tilePulseTimers.set(tile, setTimeout(() => {
    tile.classList.remove("stepped", "landed");
    tilePulseTimers.delete(tile);
  }, isLanding ? 540 : 440));
}

// 棋子落地微塵特效
function spawnStepDust(p) {
  if (REDUCED || !p || !p.el) return;
  const r = p.el.getBoundingClientRect();
  const cx = r.left + r.width / 2, cy = r.bottom - r.height * 0.12;
  for (let i = 0; i < 4; i++) {
    const d = document.createElement("span");
    const ang = Math.PI * (0.15 + 0.7 * (i / 3)) + (Math.random() - 0.5) * 0.25;
    const dist = 16 + Math.random() * 14;
    d.className = "step-dust";
    d.style.left = cx + "px"; d.style.top = cy + "px";
    d.style.setProperty("--dx", Math.cos(ang) * dist * (i < 2 ? -1 : 1) + "px");
    d.style.setProperty("--dy", (-4 - Math.random() * 8) + "px");
    spawnFxNode(d, 440);
  }
}

// ---- 卡牌生效專屬橫幅動畫（每張卡在實際發動效果時同步呈現） ----
const CARD_FX_META = {
  slow:    { icon: "❄",  kicker: "SLOW EFFECT",   color: "#369bb8" },
  flat:    { icon: "💥", kicker: "FLAT TIRE",     color: "#d4533f" },
  boost:   { icon: "⚡", kicker: "SPEED BOOST",   color: "#d19218" },
  immune:  { icon: "🛡", kicker: "SHIELD ACTIVE", color: "#299966" },
  blocked: { icon: "🛡", kicker: "SHIELD BLOCK!", color: "#299966" },
  double:  { icon: "×2", kicker: "DOUBLE DASH!",  color: "#cc8414" },
  rest:    { icon: "Zz", kicker: "COOLDOWN REST", color: "#5d788f" }
};
let bannerTimer = null;

function showCardActivateBanner(fxKey, title, desc, target, topMode = false) {
  const banner = $("cardFxBanner");
  const meta = CARD_FX_META[fxKey] || CARD_FX_META.boost;
  if (target) {
    const sc = $("score-" + target.i);
    if (sc) {
      sc.style.setProperty("--fx-accent", meta.color);
      restartClass(sc, "score-fx-pop", 780);
    }
  }
  if (!banner) return;
  if (bannerTimer) { clearTimeout(bannerTimer); bannerTimer = null; }
  $("cfxIcon").textContent = meta.icon;
  $("cfxKicker").textContent = meta.kicker;
  $("cfxTitle").textContent = title;
  $("cfxDesc").textContent = desc;
  banner.className = "";
  banner.hidden = false;
  void banner.offsetWidth;
  banner.className = "fx-" + fxKey + (topMode ? " top-mode" : "");
  bannerTimer = setTimeout(() => { banner.hidden = true; banner.className = ""; bannerTimer = null; }, REDUCED ? 1500 : 3050);
}

// ---- 技能卡專屬特效（含免疫擋下爆胎、雙倍衝刺與衝刺後休息） ----
function playCardFX(key, target, blocked = false, silent = false) {
  const fxKey = blocked ? "blocked" : key;
  if (!silent) {
    if (blocked) SFX.shield();
    else if (key === "slow") SFX.cardSlow();
    else if (key === "flat") SFX.cardFlat();
    else if (key === "boost") SFX.cardBoost();
    else if (key === "immune") SFX.cardImmune();
    else if (key === "double") SFX.cardDouble();
    else if (key === "rest") SFX.cardRest();
  }
  if (!target || !target.el) return;

  // 棋子專屬動作
  if (blocked) restartClass(target.el, "blocked", 720);
  else restartClass(target.el, "fx-" + key, 860);

  if (REDUCED) return;
  const r = target.el.getBoundingClientRect();
  const cx = r.left + r.width / 2, cy = r.top + r.height / 2;

  // 衝擊光環
  const ring = document.createElement("span");
  ring.className = "fx-ring fx-" + fxKey;
  ring.style.left = cx + "px"; ring.style.top = cy + "px";
  spawnFxNode(ring, 680);

  // 免疫護盾專屬防護罩氣泡
  if (key === "immune" || blocked) {
    const dome = document.createElement("span");
    dome.className = "fx-shield-dome";
    dome.style.left = cx + "px"; dome.style.top = cy + "px";
    spawnFxNode(dome, 840);
  }

  // 各技能卡專屬粒子方向與數量
  const count = key === "double" ? 12 : key === "boost" ? 10 : key === "rest" ? 4 : 8;
  for (let i = 0; i < count; i++) {
    const pt = document.createElement("span");
    pt.className = "fx-p fx-" + fxKey;
    pt.style.left = cx + "px"; pt.style.top = cy + "px";
    let dx, dy, r0 = 0, r1 = 180;
    if (key === "rest") {
      // 衝刺後休息：向上緩慢飄出的 Zz 符號
      pt.textContent = i % 2 === 0 ? "Z" : "z";
      dx = (i - 1.5) * 18 + (Math.random() - 0.5) * 10;
      dy = -42 - i * 14;
      pt.style.animationDelay = (i * 95) + "ms";
    } else if (key === "boost" || key === "double") {
      // 加速卡 / 雙倍衝刺：向上衝刺的金色速度光束
      dx = (Math.random() - 0.5) * (key === "double" ? 104 : 76);
      dy = -48 - Math.random() * (key === "double" ? 72 : 54);
      r0 = 0; r1 = 0;
    } else if (key === "slow") {
      // 減速卡：四周冰晶擴散並微微下沉
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.3;
      const dist = 36 + Math.random() * 28;
      dx = Math.cos(ang) * dist;
      dy = Math.sin(ang) * dist + 14;
      r0 = 45; r1 = 225;
    } else if (key === "flat" && !blocked) {
      // 爆胎卡：橫向噴出的洩氣煙霧與警示火花
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      const dist = 42 + Math.random() * 34;
      dx = Math.cos(ang) * dist;
      dy = Math.sin(ang) * dist * 0.7;
    } else {
      // 免疫卡 / 護盾擋下：圓周折射星點
      const ang = (Math.PI * 2 * i) / count;
      const dist = 48 + Math.random() * 26;
      dx = Math.cos(ang) * dist;
      dy = Math.sin(ang) * dist;
    }
    pt.style.setProperty("--dx", dx.toFixed(1) + "px");
    pt.style.setProperty("--dy", dy.toFixed(1) + "px");
    pt.style.setProperty("--r0", r0 + "deg");
    pt.style.setProperty("--r1", r1 + "deg");
    spawnFxNode(pt, key === "rest" ? 1300 : 740);
  }
}

async function startTurn() {
  if (gameEnded || (phase !== "STARTING" && phase !== "TURN_END")) return;
  const myTurnId = ++activeTurnId;
  phase = "TURN_INIT";
  turnNumber++;
  $("roundBadge").textContent = `第 ${Math.ceil(turnNumber / players.length)} 輪`;
  renderScores();
  players.forEach((p, i) => p.el.classList.toggle("active", i === cur));
  $("turn").textContent = `輪到玩家 ${cur + 1}`; $("turn").style.color = COLORS[cur];
  const p = players[cur];
  $("spinBtn").disabled = true;
  // 強制休息與爆胎先處理；尚未使用的雙倍卡保留至下一個可行動回合。
  if (p.skip > 0 || p.doubleRest) {
    phase = "SKIPPING";
    return skipTurn(p, myTurnId);
  }
  const choosing = p.doubleReady > 0;
  if (choosing) {
    phase = "CHOOSING_DOUBLE";
    await chooseDouble(p, myTurnId);
    if (gameEnded || myTurnId !== activeTurnId) return;
  }
  phase = "READY";
  $("msg").textContent = p.doubleActive ? CARD_TEXT.doubleUsed : choosing ? CARD_TEXT.doubleDeclined : "請點擊轉動轉盤";
  $("spinBtn").hidden = false;
  $("spinBtn").disabled = false;
  if (choosing) $("spinBtn").focus({ preventScroll: true });
}

function nextPlayer(expectedTurnId) {
  if (gameEnded || expectedTurnId !== activeTurnId) return;
  phase = "TURN_END";
  cur = (cur + 1) % players.length;
  startTurn();
}

function chooseDouble(p, myTurnId) {
  return new Promise(resolve => {
    const useBtn = $("useDoubleBtn"), declineBtn = $("declineDoubleBtn");
    $("center").classList.add("choosing-double"); $("doubleChoice").hidden = false; $("spinBtn").hidden = true;
    useBtn.disabled = false; declineBtn.disabled = false;
    $("msg").textContent = "你持有雙倍衝刺卡，請在轉盤前決定。";
    let decided = false;
    const onUse = e => { if (e.isTrusted) decide(true); };
    const onDecline = e => { if (e.isTrusted) decide(false); };
    const decide = use => {
      if (decided || gameEnded || phase !== "CHOOSING_DOUBLE" || myTurnId !== activeTurnId) return;
      decided = true;
      useBtn.disabled = true; declineBtn.disabled = true;
      useBtn.removeEventListener("click", onUse);
      declineBtn.removeEventListener("click", onDecline);
      p.doubleReady = Math.max(0, p.doubleReady - 1); p.doubleActive = use;
      if (use) p.stats.doubleUsed++; else p.stats.doubleDeclined++;
      $("doubleChoice").hidden = true; $("center").classList.remove("choosing-double"); $("spinBtn").hidden = false;
      $("msg").textContent = use ? CARD_TEXT.doubleUsed : CARD_TEXT.doubleDeclined;
      if (use) {
        playCardFX("double", p);
        showCardActivateBanner("double", "雙倍衝刺卡生效！", `玩家 ${p.i + 1} 本回合轉盤與答題額外步數皆 ×2！`, p);
      }
      updateBadges(p, use ? "double" : null);
      resolve();
    };
    useBtn.addEventListener("click", onUse);
    declineBtn.addEventListener("click", onDecline);
    declineBtn.focus({ preventScroll: true });
  });
}

async function skipTurn(p, myTurnId) {
  const resting = p.doubleRest, flatCount = p.skip;
  const remainFlat = Math.max(0, flatCount - 1);
  $("spinBtn").disabled = true;
  if (resting) {
    playCardFX("rest", p, false);
    if (flatCount > 0) playCardFX("flat", p, false, true);
    const extra = flatCount > 0 ? (remainFlat > 0 ? `（同時解除 1 次爆胎，剩餘 ${remainFlat} 次）` : "（爆胎也一併解除）") : "";
    showCardActivateBanner("rest", "衝刺後休息生效", `玩家 ${p.i + 1} 本回合休息一次${extra}`, p);
  } else if (flatCount > 0) {
    playCardFX("flat", p, false);
    const extra = remainFlat > 0 ? `（剩餘 ${remainFlat} 次爆胎）` : "";
    showCardActivateBanner("flat", "爆胎卡生效！", `玩家 ${p.i + 1} 輪胎爆了，本回合跳過無法前進${extra}`, p);
  } else {
    SFX.wrong();
  }
  $("msg").textContent = fmt(resting ? CARD_TEXT.doubleRest : CARD_TEXT.skipped, { n: p.i + 1 }) +
    (resting && flatCount > 0 ? (remainFlat > 0 ? `；並解除 1 次爆胎（剩 ${remainFlat} 次）` : "；爆胎也一併解除")
     : !resting && remainFlat > 0 ? `（尚餘 ${remainFlat} 次爆胎）` : "");
  await sleep(R(Math.max(CARD_ANIM.skipMs, 3000), 600));
  if (gameEnded || myTurnId !== activeTurnId) return;
  if (flatCount > 0) p.skip = remainFlat;
  p.doubleRest = false;
  updateBadges(p);
  nextPlayer(myTurnId);
}

// 被卡牌影響的玩家，棋子旁會顯示狀態圖示與疊加層數
function updateBadges(p, popKey) {
  p.badges.innerHTML = "";
  [
    ["slow", p.slow],
    ["flat", p.skip],
    ["boost", p.hint],
    ["immune", p.immune],
    ["double", p.doubleReady + (p.doubleActive ? 1 : 0)],
    ["rest", p.doubleRest ? 1 : 0]
  ].forEach(([k, count]) => {
    if (count <= 0) return;
    const b = document.createElement("span");
    b.className = "badge " + k + (k === popKey ? " pop" : "");
    if (count > 1) b.dataset.count = String(count);
    const baseTitle = k === "rest" ? "雙倍衝刺後，下個自己的回合休息"
      : k === "double" ? (p.doubleActive ? "雙倍衝刺生效中" : "雙倍衝刺卡待用")
      : CARDS[k].name;
    b.title = count > 1 ? `${baseTitle} ×${count}` : baseTitle;
    p.badges.append(b);
  });
  renderScores();
}

$("spinBtn").addEventListener("click", async e => {
  const spinBtn = $("spinBtn");
  if (!e.isTrusted || gameEnded || phase !== "READY" || !players.length) {
    // 即使有人從開發者工具移除 disabled 屬性，狀態機仍會立即擋下並重新鎖定
    if (phase !== "READY") spinBtn.disabled = true;
    return;
  }
  const myTurnId = activeTurnId;
  phase = "SPINNING";
  spinBtn.disabled = true;
  spinBtn.blur();
  if (!REDUCED) SFX.spin();                                   // 轉盤棘輪聲（減少動態模式不空等 2 秒）
  const p = players[cur];
  const r = 1 + Math.floor(Math.random() * 3);
  p.stats.rollSum += r; p.stats.rollCount++;
  if (r === 1) p.stats.rollOnes++;
  if (r === 3) p.stats.rollThrees++;
  const target = 360 - ((r - 1) * 120 + 60);
  rot += (REDUCED ? 0 : 360 * 4) + (((target - rot) % 360) + 360) % 360;
  const wheelEl = $("wheel");
  wheelEl.style.transform = `rotate(${rot}deg)`;
  await sleep(REDUCED ? 60 : 2100);
  rot = ((rot % 360) + 360) % 360;
  wheelEl.style.transition = "none";
  wheelEl.style.transform = `rotate(${rot}deg)`;
  void wheelEl.offsetWidth;
  wheelEl.style.transition = "";
  SFX.spinDone();                                             // 轉盤停止、步數確定音效
  let steps = r;
  let extraWait = 500;
  if (p.slow > 0) {                                           // 減速卡：每層步數 -1（最少 0 步）
    const slowStacks = p.slow;
    steps = Math.max(0, r - slowStacks); p.slow = 0; updateBadges(p);
    playCardFX("slow", p, false);                             // 減速卡發動特效與音效
    const slowDesc = slowStacks > 1
      ? `玩家 ${p.i + 1} 轉到 ${r} 步，受到 ${slowStacks} 層減速（-${slowStacks}）改為前進 ${steps} 步`
      : `玩家 ${p.i + 1} 轉到 ${r} 步，受到減速改為前進 ${steps} 步`;
    showCardActivateBanner("slow", "減速卡生效！", slowDesc, p);
    $("msg").textContent = fmt(CARD_TEXT.slowed, { r, steps }) + (slowStacks > 1 ? `（${slowStacks} 層減速）` : "");
    extraWait = 1750;
  } else $("msg").textContent = `轉到 ${r}，前進 ${r} 步`;
  if (p.doubleActive) {
    $("msg").textContent += `；雙倍衝刺 ×2，實際前進 ${steps * 2} 步`;
    if (steps > 0) {
      playCardFX("double", p, false, extraWait > 500);
      if (extraWait <= 500) {
        showCardActivateBanner("double", "雙倍衝刺 ×2！", `玩家 ${p.i + 1} 轉盤 ${steps} 步加倍為前進 ${steps * 2} 步！`, p);
        extraWait = 1450;
      }
    }
  }
  restartClass($("msg"), "pop", 380);
  await sleep(T(extraWait));
  if (gameEnded || myTurnId !== activeTurnId) return;
  phase = "MOVING";
  await takeTurn(steps, myTurnId);
});

async function move(p, n) {
  const stepMs = T(MOVE_MS);
  const landMs = Math.round(stepMs * 0.72);
  p.el.style.transitionDuration = stepMs + "ms";
  p.el.style.setProperty("--hop-ms", stepMs + "ms");

  for (let k = 0; k < n && p.pos < LAP; k++) {
    const [fr, fc] = COORDS[p.pos % LAP];
    p.pos++;
    const toIdx = p.pos % LAP;
    const [tr, tc] = COORDS[toIdx];
    const dx = tc - fc;
    const lean = dx > 0 ? 10 : dx < 0 ? -10 : (k % 2 === 0 ? 6 : -6);
    p.el.style.setProperty("--lean", lean + "deg");

    place(p);
    renderScores();
    restartClass(p.el, "hopping");
    SFX.step();                                               // 棋子起跳音效

    await sleep(landMs);
    pulseTile(toIdx, k === n - 1 || p.pos >= LAP);            // 腳落地瞬間格子彈性放大
    spawnStepDust(p);
    await sleep(stepMs - landMs);
    p.el.classList.remove("hopping");
  }
}

async function takeTurn(steps, myTurnId) {
  if (gameEnded || myTurnId !== activeTurnId) return;
  const p = players[cur], hinted = p.hint > 0;                // 加速卡：這回合的題目直接提示解答
  const multiplier = p.doubleActive ? 2 : 1;
  const finish = () => {
    if (gameEnded || myTurnId !== activeTurnId) return;
    // 代價在使用回合結束後排定，僅跳過持有者下一個自己的回合。
    if (p.doubleActive) { p.doubleActive = false; p.doubleRest = true; }
    updateBadges(p); nextPlayer(myTurnId);
  };
  await move(p, steps * multiplier);
  if (gameEnded || myTurnId !== activeTurnId) return;
  if (p.pos >= LAP) return win();
  if (steps === 0) { await sleep(R(1000, 250)); return finish(); }   // 被減速到 0 步：沒有移動，也不觸發格子
  const type = LAYOUT[p.pos], fx = TILE_EFFECTS[type];
  if (type === 3) {
    phase = "CARD";
    $("msg").textContent = fx.text; await sleep(R(1200, 250));
    if (gameEnded || myTurnId !== activeTurnId) return;
    const key = fx.pool?.length ? fx.pool[Math.floor(Math.random() * fx.pool.length)] : fx.card;
    if (key) await giveCard(key, p);                         // 幸運格：從技能卡池抽一張
  } else {
    phase = "ASKING";
    if (hinted) {
      p.stats.boostUsed++;
      playCardFX("boost", p, false);                          // 加速卡提示解答時觸發專屬特效與橫幅
      showCardActivateBanner("boost", "加速卡生效！", `已為玩家 ${p.i + 1} 標示本題正確答案`, p, true);
    }
    const result = await ask(type, hinted), ok = result === true;   // null = 時間到
    if (gameEnded || myTurnId !== activeTurnId) return;
    // 在抽獎勵卡前消耗 1 層加速卡，保留多餘疊加層數且避免剛抽到的新卡被誤清
    if (hinted) { p.hint = Math.max(0, p.hint - 1); updateBadges(p); }
    p.answered++; if (ok) p.correct++; else { p.stats.wrongCount++; if (result === null) p.stats.timeouts++; } renderScores();
    $("msg").textContent = quizFeedback(type, result);
    await sleep(R(1000, 250));
    if (gameEnded || myTurnId !== activeTurnId) return;
    $("qbox").hidden = true; $("center").classList.remove("asking");
    if (ok && Math.random() < CARD_DROP.chance) {             // 答對：機率獲得獎勵卡
      phase = "CARD";
      await giveCard(CARD_DROP.pool[Math.floor(Math.random() * CARD_DROP.pool.length)], p);
      if (gameEnded || myTurnId !== activeTurnId) return;
    }
    phase = "MOVING";
    const bonusSteps = (ok ? fx.correctSteps : fx.wrongSteps) * multiplier;
    if (ok && p.doubleActive && bonusSteps > 0) {
      playCardFX("double", p, false);
      showCardActivateBanner("double", "雙倍答題衝刺！", `答對獎勵加倍，玩家 ${p.i + 1} 額外前進 ${bonusSteps} 步！`, p);
      await sleep(T(1400));
      if (gameEnded || myTurnId !== activeTurnId) return;
    }
    await move(p, bonusSteps);
    if (gameEnded || myTurnId !== activeTurnId) return;
    if (p.pos >= LAP) return win();
  }
  finish();
}

function quizFeedback(type, result) {
  if (result === null) return QUIZ_TEXT.timeout;
  const fx = TILE_EFFECTS[type];
  return result ? players[cur]?.doubleActive ? `答對了！雙倍衝刺，額外前進 ${fx.correctSteps * 2} 步` : fx.correctText : fx.wrongText;
}

function ask(type, hinted) {
  return new Promise(res => {
    const q = type === 1 ? nextMCQ() : nextTOF();
    const opts = type === 1 ? q.options : ["是", "非"];
    const ans = type === 1 ? q.answer : (q.answer ? 0 : 1);
    const box = $("qbox"), p = document.createElement("p");
    $("center").classList.add("asking"); box.hidden = false; box.innerHTML = "";
    const bonusStep = TILE_EFFECTS[type].correctSteps * (players[cur]?.doubleActive ? 2 : 1);
    const header = document.createElement("div"); header.className = "quiz-header";
    const kind = document.createElement("span"); kind.className = "quiz-kind";
    kind.innerHTML = `${svgIcon(TILE_ICONS[type])}玩家 ${cur + 1} · ${TILE_EFFECTS[type].name}（答對 +${bonusStep} 步${players[cur]?.doubleActive ? " ×2" : ""}）`;
    const timer = document.createElement("div"); timer.id = "timer";
    header.append(kind, timer); box.append(header);
    const track = document.createElement("div"); track.className = "timer-track";
    const fill = document.createElement("div"); fill.className = "timer-fill"; track.append(fill); box.append(track);
    p.textContent = q.q; box.append(p);
    let finished = false, left = ANSWER_SECONDS;
    const deadline = performance.now() + ANSWER_SECONDS * 1000;
    const showTimer = () => {
      timer.textContent = fmt(QUIZ_TEXT.timer, { s: left }); timer.classList.toggle("urgent", left <= 10);
      fill.style.width = left / ANSWER_SECONDS * 100 + "%"; fill.classList.toggle("urgent", left <= 10);
    };
    showTimer();
    const optWrap = document.createElement("div");
    optWrap.className = "quiz-options" + (type === 1 ? " is-mcq" : "");
    box.append(optWrap);
    const btns = opts.map((t, i) => {
      const b = document.createElement("button");
      b.className = "opt"; b.textContent = t;
      b.addEventListener("click", async e => {
        if (!e.isTrusted || finished || phase !== "ASKING") return;
        finished = true;
        b.blur();
        const expired = performance.now() >= deadline;
        const isRight = !expired && (i === ans);
        isRight ? SFX.correct() : SFX.wrong();                // 答對 / 答錯音效
        btns.forEach((x, j) => { x.disabled = true; if (j === ans) x.classList.add("right"); else if (x === b) x.classList.add("wrong"); });
        feedback.textContent = quizFeedback(type, expired ? null : isRight);
        await sleep(R(900, 300)); res(expired ? null : isRight);
      });
      optWrap.append(b); return b;
    });
    const feedback = document.createElement("div"); feedback.className = "quiz-feedback"; feedback.setAttribute("role", "status"); box.append(feedback);
    btns[0].focus({ preventScroll: true });
    if (hinted) {                                              // 加速卡：直接標示正確答案並於答題區顯示提示徽章
      btns[ans].classList.add("hint");
      const tag = document.createElement("span");
      tag.className = "quiz-hint-tag";
      tag.textContent = "⚡ 加速卡已標示正解";
      kind.append(tag);
    }
    (async () => {                                             // 精準倒數：避免固定 1000ms 飄移
      let lastSec = left;
      while (!finished) {
        const remainMs = deadline - performance.now();
        if (remainMs <= 0) break;
        await sleep(Math.min(200, remainMs));
        if (finished) return;
        const nextSec = Math.max(0, Math.ceil((deadline - performance.now()) / 1000));
        if (nextSec !== lastSec) {
          lastSec = left = nextSec;
          showTimer();
          if (left > 0 && left <= 10) SFX.tickUrgent();       // 最後 10 秒倒數警告音
        }
      }
      if (finished) return; finished = true;
      left = 0; showTimer();
      SFX.wrong();                                            // 超時答錯音
      btns.forEach((x, j) => { x.disabled = true; if (j === ans) x.classList.add("right"); });
      feedback.textContent = QUIZ_TEXT.timeout;
      await sleep(R(900, 300)); res(null);
    })();
  });
}

function win() {
  if (gameEnded) return;
  gameEnded = true;
  phase = "GAMEOVER";
  activeTurnId++;
  players[cur].doubleActive = false; updateBadges(players[cur]);
  if (bannerTimer) { clearTimeout(bannerTimer); bannerTimer = null; }
  if ($("cardFxBanner")) { $("cardFxBanner").hidden = true; $("cardFxBanner").className = ""; }
  players.forEach(p => p.el.classList.remove("active", "hopping"));
  $("turn").textContent = `玩家 ${cur + 1}`; $("turn").style.color = COLORS[cur];
  $("msg").textContent = LABELS.win;
  $("spinBtn").disabled = true; $("spinBtn").hidden = true; $("againBtn").hidden = false;
  $("doubleChoice").hidden = true; $("qbox").hidden = true; $("cardLayer").hidden = true;
  renderScores();
  showGameOver(cur);
}

// ---- 抽卡：彈出 → 翻牌 → 選擇玩家 → 飛向該玩家 → 觸發技能卡專屬特效 ----
async function giveCard(key, owner) {
  const c = CARDS[key], layer = $("cardLayer"), stage = $("cardStage"), card = $("card");
  const targets = c.targeting === "self" ? [owner] : players.filter(t => c.allowSelf || t !== owner);
  // 顯示抽卡層前先瞬間隱藏並清空卡片文字，避免翻牌前透出或淡出殘影
  const info = $("cardInfo");
  info.style.transition = "none";
  info.classList.remove("show");
  $("targetBtns").innerHTML = "";
  $("cardName").textContent = "";
  $("cardDesc").textContent = "";
  $("cardPrompt").textContent = "";
  $("cardTitle").textContent = fmt(CARD_TEXT.get, { n: owner.i + 1, category: c.category });

  layer.className = ""; layer.hidden = false;
  // 先歸零過渡時間重置牌面，避免第 2 次抽卡時出現上一張牌倒翻的殘影
  card.style.transitionDuration = "0ms";
  card.className = "k-" + key;
  void card.offsetWidth;
  card.style.transitionDuration = T(CARD_ANIM.flipMs) + "ms";
  info.style.transition = "";

  const pop = stage.animate([
    { transform: "scale(.15) rotate(-18deg)", opacity: 0 },
    { transform: "scale(1.08) rotate(3deg)", opacity: 1, offset: .7 },
    { transform: "scale(1) rotate(0)", opacity: 1 }], { duration: T(CARD_ANIM.popMs), easing: "ease-out" });
  await pop.finished.catch(() => {}); pop.cancel();
  await sleep(T(CARD_ANIM.holdMs));
  SFX.cardFlip();                                             // 翻開卡牌音效
  card.classList.add("flipped"); await sleep(T(CARD_ANIM.flipMs));
  // 翻牌完成後才填入並淡入卡名與說明，確保完全不劇透
  $("cardName").textContent = c.name; $("cardDesc").textContent = c.desc;
  info.classList.add("show"); await sleep(T(CARD_ANIM.holdMs) / 2);

  if (!targets.length) {                                       // 沒有可選的對象（例如只有 1 位玩家）
    $("cardPrompt").textContent = CARD_TEXT.noTarget; await sleep(R(1800, 450));
    layer.hidden = true; return;
  }
  const target = c.targeting === "choose" ? await pickTarget(targets, owner)
               : c.targeting === "random" ? await randomTarget(targets, owner)
               : (await sleep(T(CARD_ANIM.holdMs)), owner);

  const tk = target.el.getBoundingClientRect(), cr = stage.getBoundingClientRect();
  const dx = tk.left + tk.width / 2 - (cr.left + cr.width / 2), dy = tk.top + tk.height / 2 - (cr.top + cr.height / 2);
  layer.classList.add("flying");
  const fly = stage.animate([
    { transform: "translate(0,0) scale(1) rotate(0)", opacity: 1 },
    { transform: `translate(${dx}px,${dy}px) scale(${tk.width / cr.width}) rotate(540deg)`, opacity: .9 }],
    { duration: T(CARD_ANIM.flyMs), easing: "cubic-bezier(.5,0,.75,.4)", fill: "forwards" });
  await fly.finished.catch(() => {}); fly.cancel(); layer.hidden = true;

  let blocked = false;
  if (key === "slow") { target.slow++; target.stats.slowHits++; if (owner !== target) owner.stats.slowDealt++; }
  else if (key === "boost") target.hint++;
  else if (key === "immune") target.immune++;
  else if (key === "double") target.doubleReady++;
  else if (key === "flat") {
    if (target.immune > 0) { target.immune--; blocked = true; target.stats.flatBlocked++; }
    else { target.skip++; target.stats.flatHits++; }
  }   // 免疫擋下一次爆胎
  updateBadges(target, blocked ? null : key);
  playCardFX(key, target, blocked);                           // 播放各技能卡專屬視覺與音效
  if (blocked) {
    showCardActivateBanner("blocked", "免疫卡生效！", `玩家 ${target.i + 1} 展開防護罩，成功擋下爆胎卡！`, target);
  } else if (key === "immune") {
    const stackTxt = target.immune > 1 ? `（共 ${target.immune} 層護盾）` : "";
    showCardActivateBanner("immune", "免疫護盾已裝備！", `玩家 ${target.i + 1} 獲得防護罩，可擋下一次爆胎卡${stackTxt}`, target);
  } else if (key === "slow") {
    const stackTxt = target.slow > 1 ? `（共 ${target.slow} 層）` : "";
    showCardActivateBanner("slow", "減速卡已套用！", `玩家 ${target.i + 1} 下回合移動步數將 -${target.slow}${stackTxt}`, target);
  } else if (key === "flat") {
    const stackTxt = target.skip > 1 ? `（累計跳過 ${target.skip} 回合）` : "";
    showCardActivateBanner("flat", "爆胎卡命中！", `玩家 ${target.i + 1} 輪胎爆了，下回合將跳過${stackTxt}`, target);
  } else if (key === "boost") {
    const stackTxt = target.hint > 1 ? `（共 ${target.hint} 次）` : "";
    showCardActivateBanner("boost", "加速卡已裝備！", `玩家 ${target.i + 1} 下次答題將直接標示正解${stackTxt}`, target);
  } else if (key === "double") {
    const stackTxt = target.doubleReady > 1 ? `（持有 ${target.doubleReady} 張）` : "";
    showCardActivateBanner("double", "獲得雙倍衝刺卡！", `玩家 ${target.i + 1} 下回合開始時可啟動 ×2 衝刺${stackTxt}`, target);
  }
  const msgSuffix = !blocked && key === "slow" && target.slow > 1 ? `（目前累計 -${target.slow}）`
    : !blocked && key === "flat" && target.skip > 1 ? `（目前累計 ${target.skip} 回合）`
    : !blocked && key === "boost" && target.hint > 1 ? `（目前累計 ${target.hint} 次）`
    : !blocked && key === "immune" && target.immune > 1 ? `（目前累計 ${target.immune} 層）`
    : !blocked && key === "double" && target.doubleReady > 1 ? `（目前持有 ${target.doubleReady} 張）` : "";
  $("msg").textContent = fmt(blocked ? CARD_TEXT.blocked : c.appliedText, { n: target.i + 1 }) + msgSuffix;
  await sleep(R(2600, 450));
}

function targetBtn(t, owner) {
  const b = document.createElement("button"), img = new Image();
  b.className = "main target";
  img.src = CHARACTER_IMAGES[t.i]; img.alt = ""; img.onerror = () => img.remove();
  b.append(img, document.createTextNode(fmt(t === owner ? CARD_TEXT.self : CARD_TEXT.player, { n: t.i + 1 })));
  return b;
}

function pickTarget(targets, owner) {
  return new Promise(res => {
    const box = $("targetBtns"); box.innerHTML = "";
    $("cardPrompt").textContent = CARD_TEXT.pick;
    let chosen = false;
    const btns = targets.map(t => {
      const b = targetBtn(t, owner);
      b.addEventListener("click", e => {
        if (!e.isTrusted || chosen || phase !== "CARD") return;
        chosen = true;
        b.blur();
        btns.forEach(x => { x.disabled = true; });
        res(t);
      });
      box.append(b);
      return b;
    });
  });
}

// 隨機選擇：亮框在玩家之間輪流跳動，越跳越慢，最後停在被選中的玩家
async function randomTarget(targets, owner) {
  const box = $("targetBtns"); box.innerHTML = "";
  $("cardPrompt").textContent = CARD_TEXT.randomPick;
  const btns = targets.map(t => { const b = targetBtn(t, owner); b.classList.add("auto"); box.append(b); return b; });
  const n = targets.length, final = Math.floor(Math.random() * n), total = n * 3 + final + 1;
  for (let k = 0; k < total; k++) {
    SFX.blip();                                               // 隨機抽人跳動音
    btns.forEach((b, j) => b.classList.toggle("lit", j === k % n));
    await sleep(T(70 + 220 * (k / total) ** 2));
  }
  await sleep(T(800));
  return targets[final];
}

// ---- 全域按鈕互動音效（Hover / Click）與點擊粒子特效 ----
function spawnClickFX(x, y) {
  if (REDUCED) return;
  const ring = document.createElement("span");
  ring.className = "click-ring";
  ring.style.left = x + "px"; ring.style.top = y + "px";
  spawnFxNode(ring, 450, "clickFxLayer");
  for (let i = 0; i < 6; i++) {
    const sp = document.createElement("span");
    const ang = (Math.PI * 2 * i) / 6 + (Math.random() - .5) * .4;
    const dist = 28 + Math.random() * 22;
    sp.className = "click-spark";
    sp.style.left = x + "px"; sp.style.top = y + "px";
    sp.style.setProperty("--dx", Math.cos(ang) * dist + "px");
    sp.style.setProperty("--dy", Math.sin(ang) * dist + "px");
    spawnFxNode(sp, 480, "clickFxLayer");
  }
}

let lastHoverBtn = null;
const isBtnBlocked = btn =>
  !btn || btn.disabled || btn.classList.contains("auto") ||
  (btn.id === "spinBtn" && phase !== "READY") ||
  (btn.id === "confirmBtn" && phase !== "SETUP");

document.addEventListener("pointerover", e => {
  const btn = e.target && e.target.closest ? e.target.closest("button") : null;
  if (isBtnBlocked(btn)) { lastHoverBtn = null; return; }
  if (btn !== lastHoverBtn) { lastHoverBtn = btn; SFX.hover(); }
});
document.addEventListener("pointerout", e => {
  if (lastHoverBtn && !lastHoverBtn.contains(e.relatedTarget)) lastHoverBtn = null;
});
document.addEventListener("pointerdown", e => {
  const btn = e.target && e.target.closest ? e.target.closest("button") : null;
  if (isBtnBlocked(btn)) return;
  SFX.click();
  const r = btn.getBoundingClientRect();
  spawnClickFX(e.clientX || (r.left + r.width / 2), e.clientY || (r.top + r.height / 2));
});
// 阻擋長按 Enter / Space 觸發鍵盤連點
document.addEventListener("keydown", e => {
  if (e.repeat && (e.key === "Enter" || e.key === " ")) {
    const btn = e.target && e.target.closest ? e.target.closest("button") : null;
    if (btn) e.preventDefault();
  }
}, true);

// ---- 背景音樂靜音鍵綁定（同步選人數頁與棋盤頁兩顆靜音鍵） ----
const bgmBtns = [$("bgmBtn"), $("setupBgmBtn")].filter(Boolean);
let introDone = false;

function startBgmAfterIntro() {
  if (typeof BGM === "undefined") return;
  if (!BGM.isMuted()) BGM.start();
  const unlockBgm = e => {
    if (!introDone) return;
    if (e.target && e.target.closest && e.target.closest("#bgmBtn, #setupBgmBtn")) return;
    if (!BGM.isMuted()) BGM.start();
    document.removeEventListener("pointerdown", unlockBgm, true);
    document.removeEventListener("keydown", unlockBgm, true);
  };
  document.addEventListener("pointerdown", unlockBgm, true);
  document.addEventListener("keydown", unlockBgm, true);
}

if (bgmBtns.length && typeof BGM !== "undefined") {
  const syncBgmBtns = () => {
    const m = BGM.isMuted();
    bgmBtns.forEach(btn => {
      btn.textContent = m ? "🔇" : "🔊";
      btn.title = m ? "開啟背景音樂" : "關閉背景音樂";
      btn.classList.toggle("muted", m);
      btn.setAttribute("aria-pressed", String(m));
    });
  };
  bgmBtns.forEach(btn => { btn.addEventListener("click", () => { BGM.toggleMute(); syncBgmBtns(); }); });
  syncBgmBtns();
}

// ---- 開場過場動畫：過場期間以 inert 鎖定底層鍵盤焦點，結束後才解鎖與啟動 BGM ----
(async function playIntro() {
  const layer = $("introLayer"), title = $("introTitle"), setup = $("setup");
  if (!layer || !title) {
    if (setup) setup.inert = false;
    phase = "SETUP";
    introDone = true;
    startBgmAfterIntro();
    return;
  }
  if (document.fonts && document.fonts.ready) {
    await Promise.race([document.fonts.ready, sleep(600)]);
  }
  title.classList.add("show");
  await sleep(REDUCED ? 600 : 2550);          // 0.55s 彈出 + 2.0s 停頓
  layer.classList.add("out");
  await sleep(REDUCED ? 50 : 420);            // 快速放大並淡出
  layer.hidden = true;
  if (setup) setup.inert = false;
  phase = "SETUP";
  introDone = true;
  startBgmAfterIntro();                       // 過場結束後才啟動背景音樂
})();

// ---- 遊戲結束動畫：Kahoot 風格頒獎台 + 搞笑與嘲諷稱號 + 壓軸禮炮 ----
if ($("overAgainBtn")) $("overAgainBtn").addEventListener("click", () => location.reload());

function assignPlayerTitles(ranked) {
  const map = new Map();
  const pick = (p, name, stat, sub, tone) => {
    map.set(p.i, { name, stat, sub, tone });
  };
  const accOf = p => p.answered > 0 ? Math.round((p.correct / p.answered) * 100) : null;
  const avgRollOf = p => p.stats.rollCount > 0 ? (p.stats.rollSum / p.stats.rollCount).toFixed(1) : "0.0";
  const rankOf = p => ranked.findIndex(x => x.i === p.i) + 1;
  const unassigned = () => ranked.filter(p => !map.has(p.i));

  // 1. 爆胎卡大胃王 vs F student：優先確保兩大招牌稱號都能依數據登場
  const flatCandidates = ranked.filter(p => p.stats.flatHits >= 1)
    .sort((a, b) => b.stats.flatHits - a.stats.flatHits || rankOf(b) - rankOf(a));
  const fCandidates = ranked.filter(p => p.answered >= 1 && p.stats.wrongCount >= 1)
    .sort((a, b) => (a.correct / a.answered) - (b.correct / b.answered) || b.stats.wrongCount - a.stats.wrongCount || rankOf(b) - rankOf(a));

  if (flatCandidates.length && (fCandidates.length !== 1 || flatCandidates[0].i !== fCandidates[0].i || flatCandidates[0].stats.flatHits >= 2)) {
    const p = flatCandidates[0];
    pick(p, "爆胎卡大胃王", `吃了 ${p.stats.flatHits} 次爆胎`, "車行永久VIP 🛞💀", "roast");
  }

  const fAvail = fCandidates.filter(p => !map.has(p.i));
  if (fAvail.length) {
    const p = fAvail[0];
    const acc = accOf(p);
    pick(p, "F student", `答對率 ${acc}%（${p.correct}/${p.answered} 題）`, "fahh😭🙏", "roast");
  }

  // 若剛才只有 1 人同時符合爆胎與 F student 且被 F student 拿走，嘗試把爆胎王給下一位有吃爆胎的人
  const flatAvail = flatCandidates.filter(p => !map.has(p.i));
  if (flatAvail.length && ![...map.values()].some(v => v.name === "爆胎卡大胃王")) {
    const p = flatAvail[0];
    pick(p, "爆胎卡大胃王", `吃了 ${p.stats.flatHits} 次爆胎`, "車行永久VIP 🛞💀", "roast");
  }

  // 2. 答題王（答對題數最多者）
  const quizKing = unassigned().filter(p => p.correct >= 1)
    .sort((a, b) => b.correct - a.correct || (b.correct / Math.max(1, b.answered)) - (a.correct / Math.max(1, a.answered)) || rankOf(a) - rankOf(b))[0];
  if (quizKing) {
    const acc = accOf(quizKing);
    pick(quizKing, "答題王", `答對 ${quizKing.correct} 題（答對率 ${acc}%）`, "資管系活字典 🧠✨", "honor");
  }

  // 3. 更多特色與嘲諷稱號（依實際對戰表現自動分配）
  const specialRules = [
    {
      filter: p => p.stats.timeouts >= 1,
      sort: (a, b) => b.stats.timeouts - a.stats.timeouts,
      make: p => ["時間管理大師？", `答題超時 ${p.stats.timeouts} 次`, "滑鼠沒電了嗎 ⏳🗿", "roast"]
    },
    {
      filter: p => p.stats.flatBlocked >= 1,
      sort: (a, b) => b.stats.flatBlocked - a.stats.flatBlocked,
      make: p => ["鋼鐵防彈衣", `擋下 ${p.stats.flatBlocked} 次爆胎`, "打不死的小強 🛡️😎", "honor"]
    },
    {
      filter: p => p.stats.slowHits >= 1,
      sort: (a, b) => b.stats.slowHits - a.stats.slowHits,
      make: p => ["移動路障", `吃了 ${p.stats.slowHits} 次減速卡`, "全員集火對象 ❄️🎯", "roast"]
    },
    {
      filter: p => p.stats.doubleUsed >= 1,
      sort: (a, b) => b.stats.doubleUsed - a.stats.doubleUsed,
      make: p => ["梭哈賭神", `啟動 ${p.stats.doubleUsed} 次雙倍衝刺`, "不是衝線就是罰站 🎰🔥", "chaotic"]
    },
    {
      filter: p => p.stats.slowDealt >= 1,
      sort: (a, b) => b.stats.slowDealt - a.stats.slowDealt,
      make: p => ["人間毒瘤", `丟出 ${p.stats.slowDealt} 張減速卡`, "友盡製造機 😈🧊", "chaotic"]
    },
    {
      filter: p => p.stats.boostUsed >= 1,
      sort: (a, b) => b.stats.boostUsed - a.stats.boostUsed,
      make: p => ["合法開掛仔", `開了 ${p.stats.boostUsed} 次解答提示`, "這不算作弊吧 ⚡👀", "chaotic"]
    },
    {
      filter: p => p.stats.doubleDeclined >= 1,
      sort: (a, b) => b.stats.doubleDeclined - a.stats.doubleDeclined,
      make: p => ["穩健小孬孬", `放棄 ${p.stats.doubleDeclined} 次雙倍卡`, "不敢賭怕爆掉 🫣💼", "roast"]
    },
    {
      filter: p => p.stats.rollOnes >= 2,
      sort: (a, b) => b.stats.rollOnes - a.stats.rollOnes || (a.stats.rollSum / Math.max(1, a.stats.rollCount)) - (b.stats.rollSum / Math.max(1, b.stats.rollCount)),
      make: p => ["非洲大酋長", `轉出 ${p.stats.rollOnes} 次 1 步（均 ${avgRollOf(p)}）`, "慢慢走看風景 🐢💨", "roast"]
    },
    {
      filter: p => p.stats.rollThrees >= 2,
      sort: (a, b) => b.stats.rollThrees - a.stats.rollThrees,
      make: p => ["天選歐洲人", `轉出 ${p.stats.rollThrees} 次 3 步（均 ${avgRollOf(p)}）`, "轉盤你家開的？ 🍀👑", "honor"]
    },
    {
      filter: p => p.answered === 0 && ranked.some(x => x.answered > 0),
      sort: (a, b) => rankOf(b) - rankOf(a),
      make: () => ["零答題摸魚王", "整場答題 0 題", "完美閃過所有考題 😎⛱️", "roast"]
    }
  ];

  for (const rule of specialRules) {
    const cands = unassigned().filter(rule.filter).sort(rule.sort);
    if (cands.length) {
      const [name, stat, sub, tone] = rule.make(cands[0]);
      pick(cands[0], name, stat, sub, tone);
    }
  }

  // 4. 剩餘玩家依名次給予趣味保底稱號
  for (const p of unassigned()) {
    const r = rankOf(p);
    const prog = Math.min(p.pos, LAP);
    if (r === 1) {
      pick(p, "網路大富翁", `率先衝線 · 答對 ${p.correct}/${p.answered} 題`, "全場唯一真神 👑🔥", "honor");
    } else if (r === 2 && ranked.length >= 2) {
      pick(p, "千年老二", `差 ${Math.max(1, LAP - prog)} 步就到終點`, "差一點就贏了 😭🥈", "roast");
    } else if (r === ranked.length && ranked.length >= 3) {
      pick(p, "重在參與獎", `環遊進度 ${prog} / ${LAP} 步`, "路過打醬油 🚶‍♂️💨", "roast");
    } else {
      pick(p, "佛系冒險家", `答對 ${p.correct}/${p.answered} 題 · ${prog}/${LAP} 步`, "開心玩最重要 🌿✨", "normal");
    }
  }
  return map;
}

function buildTitlePlaqueHTML(title) {
  return `<div class="title-plaque is-${title.tone}">
    <div class="title-badge-name">${title.name}</div>
    <div class="title-stat">${title.stat}</div>
    <div class="title-sub">${title.sub}</div>
  </div>`;
}

async function showGameOver(winnerIndex) {
  const layer = $("gameOverLayer"), statusEl = $("gameOverWinner");
  const stage = $("podiumStage"), runnersBox = $("podiumRunners");
  const skipBtn = $("skipPodiumBtn"), againBtn = $("overAgainBtn");
  if (!layer || !stage) return;

  // 依「冠軍優先 → 步數進度 → 答對題數 → 答對率」排序名次
  const ranked = [...players].sort((a, b) =>
    (b.i === winnerIndex) - (a.i === winnerIndex) ||
    b.pos - a.pos ||
    b.correct - a.correct ||
    (b.correct / Math.max(1, b.answered)) - (a.correct / Math.max(1, a.answered)) ||
    a.i - b.i
  );
  const titleMap = assignPlayerTitles(ranked);

  // 建立前三名頒獎台 DOM（畫面順序由 CSS order 排成：左 2 / 中 1 / 右 3）
  const top3 = ranked.slice(0, 3);
  stage.innerHTML = top3.map((p, idx) => {
    const rank = idx + 1;
    const t = titleMap.get(p.i);
    const prog = Math.min(p.pos, LAP);
    return `<div class="podium-slot rank-${rank}" data-rank="${rank}" style="--player-color:${COLORS[p.i]}">
      <div class="podium-player">
        ${rank === 1 ? '<span class="podium-crown" aria-hidden="true">👑</span>' : ""}
        <div class="podium-avatar-wrap"><img class="podium-avatar" src="${CHARACTER_IMAGES[p.i]}" alt="玩家 ${p.i + 1}"></div>
        <div class="podium-name">玩家 ${p.i + 1}</div>
        <div class="podium-meta">答對 ${p.correct}/${p.answered} 題 · ${prog}/${LAP} 步</div>
      </div>
      <div class="podium-pillar">
        <span class="podium-rank-badge">${rank}</span>
        ${buildTitlePlaqueHTML(t)}
      </div>
    </div>`;
  }).join("");

  // 建立第 4、5 名台下展示卡片
  const rest = ranked.slice(3);
  if (rest.length) {
    runnersBox.hidden = false;
    runnersBox.innerHTML = rest.map((p, idx) => {
      const rank = idx + 4;
      const t = titleMap.get(p.i);
      const prog = Math.min(p.pos, LAP);
      return `<div class="runner-card" data-rank="${rank}" style="--player-color:${COLORS[p.i]}">
        <div class="runner-left">
          <span class="runner-rank">#${rank}</span>
          <img class="runner-avatar" src="${CHARACTER_IMAGES[p.i]}" alt="玩家 ${p.i + 1}">
          <div class="runner-who">
            <strong>玩家 ${p.i + 1}</strong>
            <span>答對 ${p.correct}/${p.answered} · ${prog}/${LAP} 步</span>
          </div>
        </div>
        ${buildTitlePlaqueHTML(t)}
      </div>`;
    }).join("");
  } else {
    runnersBox.hidden = true;
    runnersBox.innerHTML = "";
  }

  layer.querySelectorAll("img").forEach(img => { img.onerror = () => { img.hidden = true; }; });
  layer.classList.remove("finale");
  statusEl.textContent = "準備揭曉最終排名與稱號…";
  againBtn.hidden = true;
  skipBtn.hidden = false;
  layer.hidden = false;

  // 支援玩家點擊「跳過動畫」直接進入全體展示 + 壓軸禮炮
  let skipped = false;
  const wait = ms => new Promise(resolve => {
    if (skipped || REDUCED) return resolve();
    const step = 40;
    let elapsed = 0;
    const id = setInterval(() => {
      elapsed += step;
      if (skipped || elapsed >= ms) { clearInterval(id); resolve(); }
    }, step);
  });
  skipBtn.addEventListener("click", () => { skipped = true; SFX.stopDrumroll(); }, { once: true });

  await wait(450);

  // 依序由最後一名揭曉至第 1 名（完整 Kahoot 倒數緊張節奏）
  for (let rank = ranked.length; rank >= 1; rank--) {
    if (skipped) break;
    const p = ranked[rank - 1];
    const t = titleMap.get(p.i);

    if (rank >= 4) {
      statusEl.textContent = `第 ${rank} 名登場：玩家 ${p.i + 1}！`;
      const card = runnersBox.querySelector(`.runner-card[data-rank="${rank}"]`);
      if (card) card.classList.add("is-revealed");
      if (t.tone === "roast") SFX.roast(); else SFX.podiumPop();
      await wait(1150);
    } else {
      const slot = stage.querySelector(`.podium-slot[data-rank="${rank}"]`);
      if (rank === 1) {
        statusEl.textContent = "🥁 冠軍即將揭曉…";
        if (!REDUCED) SFX.drumroll(1.05);
        await wait(1120);
        if (skipped) break;
      } else {
        statusEl.textContent = `揭曉第 ${rank} 名…`;
        await wait(320);
        if (skipped) break;
      }

      if (slot) slot.classList.add("is-revealed");
      SFX.podiumStep(rank);
      statusEl.textContent = rank === 1
        ? `👑 冠軍：玩家 ${p.i + 1}！`
        : `第 ${rank} 名：玩家 ${p.i + 1}！`;
      await wait(520);
      if (skipped) break;

      if (slot) slot.classList.add("title-shown");
      if (t.tone === "roast") SFX.roast(); else SFX.podiumPop();
      await wait(rank === 1 ? 850 : 1150);
    }
  }

  // 若按下跳過，瞬間顯示全部尚未揭曉的名次與稱號
  stage.querySelectorAll(".podium-slot").forEach(el => el.classList.add("is-revealed", "title-shown"));
  runnersBox.querySelectorAll(".runner-card").forEach(el => el.classList.add("is-revealed"));
  skipBtn.hidden = true;

  // 所有玩家與稱號皆展示完畢 → 施放壓軸禮炮 + 勝利號角 + 彩紙四濺！
  layer.classList.add("finale");
  statusEl.textContent = `🎉 恭喜 玩家 ${winnerIndex + 1} 勇奪《資訊網路大富翁》第一名！`;
  SFX.stopDrumroll();
  SFX.cannon();
  SFX.win();
  launchConfettiShow();
  againBtn.hidden = false;
  againBtn.focus({ preventScroll: true });
}

function launchConfettiShow() {
  const canvas = $("confettiCanvas");
  if (!canvas) return;
  const c2d = canvas.getContext("2d");
  const palette = ["#ffd866", "#ff6b6b", "#4ecdc4", "#54a0ff", "#ff9ff3", "#2ecc71", "#ffa502", "#ffffff"];
  let W = 0, H = 0, loopTimer = null;
  const resize = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    W = window.innerWidth; H = window.innerHeight;
    canvas.width = W * dpr; canvas.height = H * dpr;
    c2d.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  resize();
  window.addEventListener("resize", resize);

  const pieces = [], rings = [];

  const MAX_PIECES = 200;
  function fireCannon(x, y, baseAngle, spread, count, power) {
    rings.push({ x, y, r: 8, maxR: Math.min(W, H) * 0.22, alpha: 0.9 });
    const room = Math.max(0, MAX_PIECES - pieces.length);
    const n = Math.min(room, REDUCED ? Math.ceil(count * 0.3) : count);
    for (let i = 0; i < n; i++) {
      const ang = baseAngle + (Math.random() - 0.5) * spread;
      const spd = power * (0.45 + Math.random() * 0.75);
      const shape = Math.random();
      pieces.push({
        x, y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        w: shape < 0.7 ? (7 + Math.random() * 9) : (5 + Math.random() * 6),
        h: shape < 0.7 ? (12 + Math.random() * 14) : (5 + Math.random() * 6),
        isCircle: shape >= 0.7,
        color: palette[Math.floor(Math.random() * palette.length)],
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 0.28,
        tilt: Math.random() * Math.PI * 2,
        vTilt: 0.1 + Math.random() * 0.18,
        wobble: Math.random() * Math.PI * 2,
        alpha: 1
      });
    }
  }

  // 第一波：左右下角雙側禮炮齊發
  fireCannon(W * 0.08, H * 0.92, -Math.PI * 0.34, 0.75, 85, Math.max(W, H) * 0.017);
  fireCannon(W * 0.92, H * 0.92, -Math.PI * 0.66, 0.75, 85, Math.max(W, H) * 0.017);

  let burstsDone = false;
  let secondWaveTimer = null;

  // 第二波：0.45 秒後中央上方再爆一波
  secondWaveTimer = setTimeout(() => {
    secondWaveTimer = null;
    if ($("gameOverLayer").hidden) return;
    SFX.cannon();
    fireCannon(W * 0.5, H * 0.26, -Math.PI * 0.5, Math.PI * 2, 95, Math.max(W, H) * 0.013);
    if (REDUCED) burstsDone = true;
  }, 450);

  // 後續間歇慶祝禮炮（限 6 波，全部噴完且紙片落盡後自動停止動畫迴圈）
  let extraBursts = 0;
  if (!REDUCED) {
    loopTimer = setInterval(() => {
      if ($("gameOverLayer").hidden) { clearInterval(loopTimer); loopTimer = null; burstsDone = true; return; }
      extraBursts++;
      const leftSide = Math.random() < 0.5;
      fireCannon(
        leftSide ? W * 0.12 : W * 0.88,
        H * 0.88,
        leftSide ? -Math.PI * 0.35 : -Math.PI * 0.65,
        0.7, 40, Math.max(W, H) * 0.015
      );
      if (extraBursts >= 6) {
        clearInterval(loopTimer);
        loopTimer = null;
        burstsDone = true;
      }
    }, 2000);
  }

  function cleanup() {
    window.removeEventListener("resize", resize);
    if (secondWaveTimer) { clearTimeout(secondWaveTimer); secondWaveTimer = null; }
    if (loopTimer) { clearInterval(loopTimer); loopTimer = null; }
  }

  function frame() {
    if ($("gameOverLayer").hidden) { cleanup(); return; }
    c2d.clearRect(0, 0, W, H);

    for (let i = rings.length - 1; i >= 0; i--) {
      const g = rings[i];
      g.r += (g.maxR - g.r) * 0.18 + 3;
      g.alpha *= 0.86;
      if (g.alpha < 0.02) { rings.splice(i, 1); continue; }
      c2d.save();
      c2d.strokeStyle = `rgba(255, 224, 120, ${g.alpha})`;
      c2d.lineWidth = 6 * g.alpha;
      c2d.beginPath();
      c2d.arc(g.x, g.y, g.r, 0, Math.PI * 2);
      c2d.stroke();
      c2d.restore();
    }

    for (let i = pieces.length - 1; i >= 0; i--) {
      const p = pieces[i];
      p.vx *= 0.985;
      p.vy = p.vy * 0.985 + 0.34;
      p.wobble += 0.08;
      p.x += p.vx + Math.sin(p.wobble) * 0.9;
      p.y += p.vy;
      p.rot += p.vRot;
      p.tilt += p.vTilt;
      if (p.y > H + 40) { pieces.splice(i, 1); continue; }
      if (p.y > H * 0.82) p.alpha = Math.max(0, p.alpha - 0.025);

      c2d.save();
      c2d.globalAlpha = p.alpha;
      c2d.translate(p.x, p.y);
      c2d.rotate(p.rot);
      c2d.fillStyle = p.color;
      if (p.isCircle) {
        c2d.beginPath();
        c2d.arc(0, 0, p.w * 0.5, 0, Math.PI * 2);
        c2d.fill();
      } else {
        const flipScale = Math.cos(p.tilt);
        c2d.fillRect(-p.w / 2, (-p.h * flipScale) / 2, p.w, p.h * flipScale);
      }
      c2d.restore();
    }
    if (burstsDone && pieces.length === 0 && rings.length === 0) {
      cleanup();
      return;
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
})();
