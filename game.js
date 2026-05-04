const canvas = document.querySelector("#gameCanvas");
const ctx = canvas.getContext("2d");
const scoreEl = document.querySelector("#score");
const timeEl = document.querySelector("#timeLeft");
const comboEl = document.querySelector("#combo");
const bestScoreEl = document.querySelector("#bestScore");
const missionText = document.querySelector("#missionText");
const overlay = document.querySelector("#overlay");
const overlayTitle = document.querySelector("#overlayTitle");
const overlayText = document.querySelector("#overlayText");
const startButton = document.querySelector("#startButton");
const soundToggle = document.querySelector("#soundToggle");

const CONFIG = {
  duration: 45,
  spawnEvery: 620,
  maxTargets: 10,
  targetLife: 2200,
};

const targetTypes = [
  { kind: "fish", label: "물고기", points: 20, chance: 0.68, radius: 34, colors: ["#38bdf8", "#e0f7ff"] },
  { kind: "eel", label: "장어", points: 55, chance: 0.22, radius: 42, colors: ["#216e50", "#b4f0c4"] },
  { kind: "gold", label: "황금물고기", points: 120, chance: 0.1, radius: 38, colors: ["#ffc83d", "#fff3a8"] },
];

let state = createInitialState();
let animationId = null;
let lastFrame = performance.now();
let audioContext = null;
let soundEnabled = true;

function createInitialState() {
  return {
    playing: false,
    score: 0,
    best: Number(localStorage.getItem("tamjinBestScore") || 0),
    timeLeft: CONFIG.duration,
    combo: 1,
    caughtGold: 0,
    targets: [],
    splashes: [],
    lastSpawn: 0,
    lastCatch: 0,
    startedAt: 0,
    waveOffset: 0,
  };
}

function fitCanvas() {
  const rect = canvas.getBoundingClientRect();
  const scale = window.devicePixelRatio || 1;
  canvas.width = Math.max(800, Math.floor(rect.width * scale));
  canvas.height = Math.max(430, Math.floor(rect.height * scale));
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
}

function randomTargetType() {
  const roll = Math.random();
  let cursor = 0;
  for (const type of targetTypes) {
    cursor += type.chance;
    if (roll <= cursor) return type;
  }
  return targetTypes[0];
}

function spawnTarget(now) {
  if (state.targets.length >= CONFIG.maxTargets) return;

  const type = randomTargetType();
  const rect = canvas.getBoundingClientRect();
  const margin = type.radius + 22;
  const yMin = rect.height * 0.22;
  const yMax = rect.height * 0.88;

  state.targets.push({
    ...type,
    id: crypto.randomUUID(),
    x: margin + Math.random() * (rect.width - margin * 2),
    y: yMin + Math.random() * (yMax - yMin),
    vx: (Math.random() - 0.5) * 0.9,
    vy: (Math.random() - 0.5) * 0.35,
    born: now,
    wobble: Math.random() * Math.PI * 2,
    direction: Math.random() > 0.5 ? 1 : -1,
  });
}

function startGame() {
  state = {
    ...createInitialState(),
    best: state.best,
    playing: true,
    startedAt: performance.now(),
    lastSpawn: performance.now(),
  };

  overlay.classList.add("is-hidden");
  updateHud();
}

function endGame() {
  state.playing = false;
  if (state.score > state.best) {
    state.best = state.score;
    localStorage.setItem("tamjinBestScore", String(state.best));
  }

  overlayTitle.textContent = state.caughtGold >= 3 ? "황금물고기 미션 성공!" : "탐진강 도전 완료!";
  overlayText.textContent = `최종 점수 ${state.score}점. 황금물고기 ${state.caughtGold}마리를 잡았어요.`;
  startButton.textContent = "다시 도전";
  overlay.classList.remove("is-hidden");
  updateHud();
}

function updateHud() {
  scoreEl.textContent = state.score.toLocaleString("ko-KR");
  timeEl.textContent = Math.max(0, Math.ceil(state.timeLeft));
  comboEl.textContent = `x${state.combo}`;
  bestScoreEl.textContent = state.best.toLocaleString("ko-KR");
  missionText.textContent = state.caughtGold >= 3 ? "미션 성공! 더 높은 점수 도전" : `황금물고기 ${Math.max(0, 3 - state.caughtGold)}마리 더 잡기`;
}

function drawBackground(width, height, delta) {
  state.waveOffset += delta * 0.0012;

  const sky = ctx.createLinearGradient(0, 0, 0, height);
  sky.addColorStop(0, "#b8edff");
  sky.addColorStop(0.42, "#61c8e8");
  sky.addColorStop(1, "#0a9fd1");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, height);

  drawRiverbank(width, height, true);
  drawRiverbank(width, height, false);
  drawWaterLines(width, height);
}

function drawRiverbank(width, height, left) {
  ctx.save();
  ctx.fillStyle = left ? "#176b4f" : "#2f8c59";
  ctx.beginPath();
  if (left) {
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(width * 0.08, height * 0.18, width * 0.02, height * 0.58, width * 0.13, height);
    ctx.lineTo(0, height);
  } else {
    ctx.moveTo(width, 0);
    ctx.bezierCurveTo(width * 0.88, height * 0.15, width * 0.96, height * 0.58, width * 0.82, height);
    ctx.lineTo(width, height);
  }
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = left ? "#7ac957" : "#b6d957";
  for (let i = 0; i < 26; i += 1) {
    const spread = (Math.sin(i * 12.9898) * 43758.5453) % 1;
    const normalized = Math.abs(spread);
    const x = left ? normalized * width * 0.12 : width - normalized * width * 0.14;
    const y = (i / 25) * height;
    ctx.beginPath();
    ctx.ellipse(x, y, 10 + (i % 5), 5 + (i % 4), i, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawWaterLines(width, height) {
  ctx.save();
  ctx.lineWidth = 2;
  for (let i = 0; i < 12; i += 1) {
    const y = height * 0.24 + i * (height * 0.055);
    ctx.strokeStyle = i % 3 === 0 ? "rgba(238,251,255,0.55)" : "rgba(255,255,255,0.28)";
    ctx.beginPath();
    for (let x = width * 0.08; x <= width * 0.92; x += 18) {
      const wave = Math.sin(x * 0.014 + state.waveOffset * 3 + i) * 6;
      if (x === width * 0.08) ctx.moveTo(x, y + wave);
      else ctx.lineTo(x, y + wave);
    }
    ctx.stroke();
  }
  ctx.restore();
}

function drawTarget(target, now) {
  const age = now - target.born;
  const pulse = 1 + Math.sin(age * 0.009 + target.wobble) * 0.06;
  const fade = Math.min(1, (CONFIG.targetLife - age) / 450);
  const radius = target.radius * pulse;

  ctx.save();
  ctx.globalAlpha = Math.max(0.2, fade);
  ctx.translate(target.x, target.y);
  ctx.scale(target.direction, 1);

  if (target.kind === "eel") {
    drawEel(radius, target.colors);
  } else {
    drawFish(radius, target.colors, target.kind === "gold");
  }

  ctx.restore();
}

function drawFish(radius, colors, isGold) {
  const gradient = ctx.createLinearGradient(-radius, -radius, radius, radius);
  gradient.addColorStop(0, colors[1]);
  gradient.addColorStop(1, colors[0]);

  ctx.fillStyle = "rgba(0, 73, 95, 0.16)";
  ctx.beginPath();
  ctx.ellipse(5, radius * 0.74, radius * 0.9, radius * 0.22, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.ellipse(0, 0, radius * 1.1, radius * 0.68, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(-radius * 1.02, 0);
  ctx.lineTo(-radius * 1.7, -radius * 0.54);
  ctx.lineTo(-radius * 1.52, 0);
  ctx.lineTo(-radius * 1.7, radius * 0.54);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = "#063847";
  ctx.beginPath();
  ctx.arc(radius * 0.48, -radius * 0.16, radius * 0.11, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = isGold ? "rgba(255,255,255,0.9)" : "rgba(255,255,255,0.58)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(radius * 0.18, 0, radius * 0.45, -0.8, 0.8);
  ctx.stroke();

  if (isGold) {
    ctx.fillStyle = "rgba(255,255,255,0.86)";
    ctx.beginPath();
    ctx.arc(radius * 0.16, -radius * 0.56, radius * 0.12, 0, Math.PI * 2);
    ctx.arc(radius * 0.46, -radius * 0.46, radius * 0.07, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawEel(radius, colors) {
  ctx.lineCap = "round";
  ctx.lineWidth = radius * 0.48;
  ctx.strokeStyle = colors[0];
  ctx.beginPath();
  ctx.moveTo(-radius * 1.25, 0);
  ctx.bezierCurveTo(-radius * 0.55, -radius * 0.48, radius * 0.28, radius * 0.48, radius * 1.25, -radius * 0.04);
  ctx.stroke();

  ctx.lineWidth = radius * 0.18;
  ctx.strokeStyle = colors[1];
  ctx.beginPath();
  ctx.moveTo(-radius * 0.9, radius * 0.08);
  ctx.bezierCurveTo(-radius * 0.25, -radius * 0.18, radius * 0.34, radius * 0.24, radius * 0.96, radius * 0.02);
  ctx.stroke();

  ctx.fillStyle = "#063847";
  ctx.beginPath();
  ctx.arc(radius * 1.1, -radius * 0.12, radius * 0.08, 0, Math.PI * 2);
  ctx.fill();
}

function drawSplashes(now) {
  state.splashes = state.splashes.filter((splash) => now - splash.born < 620);
  for (const splash of state.splashes) {
    const age = now - splash.born;
    const progress = age / 620;
    ctx.save();
    ctx.globalAlpha = 1 - progress;
    ctx.strokeStyle = splash.color;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(splash.x, splash.y, 12 + progress * 34, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = splash.color;
    ctx.font = "800 18px Segoe UI, Arial";
    ctx.textAlign = "center";
    ctx.fillText(`+${splash.points}`, splash.x, splash.y - 18 - progress * 18);
    ctx.restore();
  }
}

function updateTargets(delta, now) {
  const rect = canvas.getBoundingClientRect();
  state.targets = state.targets.filter((target) => now - target.born < CONFIG.targetLife);

  for (const target of state.targets) {
    target.x += target.vx * delta * target.direction;
    target.y += Math.sin(now * 0.004 + target.wobble) * target.vy * delta;

    if (target.x < target.radius || target.x > rect.width - target.radius) {
      target.direction *= -1;
      target.x = Math.min(Math.max(target.x, target.radius), rect.width - target.radius);
    }
  }
}

function frame(now) {
  const delta = Math.min(34, now - lastFrame);
  lastFrame = now;

  const rect = canvas.getBoundingClientRect();
  drawBackground(rect.width, rect.height, delta);

  if (state.playing) {
    state.timeLeft = CONFIG.duration - (now - state.startedAt) / 1000;
    if (now - state.lastSpawn > CONFIG.spawnEvery) {
      spawnTarget(now);
      if (Math.random() > 0.55) spawnTarget(now);
      state.lastSpawn = now;
    }

    if (now - state.lastCatch > 1700) {
      state.combo = 1;
    }

    updateTargets(delta, now);
    if (state.timeLeft <= 0) {
      endGame();
    }
  }

  for (const target of state.targets) drawTarget(target, now);
  drawSplashes(now);
  updateHud();

  animationId = requestAnimationFrame(frame);
}

function canvasPoint(event) {
  const rect = canvas.getBoundingClientRect();
  const touch = event.changedTouches?.[0];
  const clientX = touch ? touch.clientX : event.clientX;
  const clientY = touch ? touch.clientY : event.clientY;
  return {
    x: clientX - rect.left,
    y: clientY - rect.top,
  };
}

function handleCatch(event) {
  if (!state.playing) return;
  const point = canvasPoint(event);
  const now = performance.now();

  for (let i = state.targets.length - 1; i >= 0; i -= 1) {
    const target = state.targets[i];
    const distance = Math.hypot(point.x - target.x, point.y - target.y);
    if (distance <= target.radius * 1.25) {
      const quickCatch = now - state.lastCatch < 900;
      state.combo = quickCatch ? Math.min(5, state.combo + 1) : 1;
      state.lastCatch = now;
      const earned = target.points * state.combo;
      state.score += earned;
      if (target.kind === "gold") state.caughtGold += 1;
      state.splashes.push({
        x: target.x,
        y: target.y,
        points: earned,
        color: target.kind === "gold" ? "#ffc83d" : "#eefbff",
        born: now,
      });
      state.targets.splice(i, 1);
      playPop(target.kind);
      updateHud();
      break;
    }
  }
}

function playPop(kind) {
  if (!soundEnabled) return;
  audioContext ||= new AudioContext();
  const oscillator = audioContext.createOscillator();
  const gain = audioContext.createGain();
  const frequencies = { fish: 520, eel: 360, gold: 760 };
  oscillator.frequency.value = frequencies[kind] || 520;
  oscillator.type = "sine";
  gain.gain.setValueAtTime(0.08, audioContext.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, audioContext.currentTime + 0.11);
  oscillator.connect(gain).connect(audioContext.destination);
  oscillator.start();
  oscillator.stop(audioContext.currentTime + 0.12);
}

startButton.addEventListener("click", startGame);
canvas.addEventListener("click", handleCatch);
canvas.addEventListener("touchstart", handleCatch, { passive: true });
soundToggle.addEventListener("click", () => {
  soundEnabled = !soundEnabled;
  soundToggle.setAttribute("aria-pressed", String(soundEnabled));
});
window.addEventListener("resize", fitCanvas);

fitCanvas();
updateHud();
animationId = requestAnimationFrame(frame);
