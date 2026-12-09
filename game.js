(() => {
  'use strict';

  const COLS = 10;
  const ROWS = 20;

  // Modern 3D studio palette (high contrast, eye-friendly on OLED dark mode)
  const PALETTE = {
    I: { main: '#22d3ee', light: '#a5f3fc', dark: '#0e7490', deep: '#083344', glow: 'rgba(34, 211, 238, 0.35)' },
    O: { main: '#facc15', light: '#fef08a', dark: '#a16207', deep: '#422006', glow: 'rgba(250, 204, 21, 0.35)' },
    T: { main: '#c084fc', light: '#e9d5ff', dark: '#7e22ce', deep: '#3b0764', glow: 'rgba(192, 132, 252, 0.35)' },
    S: { main: '#34d399', light: '#a7f3d0', dark: '#047857', deep: '#022c22', glow: 'rgba(52, 211, 153, 0.35)' },
    Z: { main: '#fb7185', light: '#fecdd3', dark: '#be123c', deep: '#4c0519', glow: 'rgba(251, 113, 133, 0.35)' },
    J: { main: '#60a5fa', light: '#bfdbfe', dark: '#1d4ed8', deep: '#172554', glow: 'rgba(96, 165, 250, 0.35)' },
    L: { main: '#fb923c', light: '#fed7aa', dark: '#c2410c', deep: '#431407', glow: 'rgba(251, 146, 60, 0.35)' },
  };

  const SHAPES = {
    I: [
      [0, 0, 0, 0],
      [1, 1, 1, 1],
      [0, 0, 0, 0],
      [0, 0, 0, 0],
    ],
    O: [
      [1, 1],
      [1, 1],
    ],
    T: [
      [0, 1, 0],
      [1, 1, 1],
      [0, 0, 0],
    ],
    S: [
      [0, 1, 1],
      [1, 1, 0],
      [0, 0, 0],
    ],
    Z: [
      [1, 1, 0],
      [0, 1, 1],
      [0, 0, 0],
    ],
    J: [
      [1, 0, 0],
      [1, 1, 1],
      [0, 0, 0],
    ],
    L: [
      [0, 0, 1],
      [1, 1, 1],
      [0, 0, 0],
    ],
  };

  const TYPES = Object.keys(SHAPES);

  // HTML5 Media Audio (works even in iOS Silent Mode!) + Web Audio Synth
  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.enabled = localStorage.getItem('tetris3d_sound') !== '0';
      this.mediaUnlocked = false;

      this.media = {
        score: this.createMediaAudio('./sounds/score.mp3'),
        gameover: this.createMediaAudio('./sounds/gameover.mp3'),
      };
    }

    createMediaAudio(src) {
      const a = new Audio(src);
      a.preload = 'auto';
      a.playsInline = true;
      a.setAttribute('playsinline', '');
      a.volume = 1.0;
      return a;
    }

    unlock() {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) this.ctx = new AudioCtx();
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      if (!this.mediaUnlocked) {
        this.mediaUnlocked = true;
        Object.values(this.media).forEach((a) => {
          try {
            a.muted = true;
            const p = a.play();
            if (p && typeof p.then === 'function') {
              p.then(() => {
                a.pause();
                a.currentTime = 0;
                a.muted = false;
              }).catch(() => {
                a.muted = false;
              });
            } else {
              a.pause();
              a.currentTime = 0;
              a.muted = false;
            }
          } catch (_) {
            a.muted = false;
          }
        });
      }
    }

    playMedia(key) {
      if (!this.enabled) return false;
      const a = this.media[key];
      if (!a) return false;
      try {
        a.muted = false;
        a.pause();
        a.currentTime = 0;
        const p = a.play();
        if (p && typeof p.catch === 'function') {
          p.catch(() => {});
        }
        return true;
      } catch (_) {
        return false;
      }
    }

    playTone(freq, duration, type = 'sine', volume = 0.08, endFreq = null) {
      if (!this.enabled) return;
      this.unlock();
      if (!this.ctx) return;

      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (endFreq) {
        osc.frequency.exponentialRampToValueAtTime(endFreq, now + duration);
      }
      gain.gain.setValueAtTime(volume, now);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + duration);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + duration);
    }

    move() { this.playTone(260, 0.035, 'triangle', 0.045, 300); }
    rotate() { this.playTone(420, 0.055, 'sine', 0.06, 580); }
    drop() { this.playTone(170, 0.09, 'triangle', 0.1, 75); }
    hold() { this.playTone(340, 0.06, 'sine', 0.05, 480); }
    clear(count) {
      if (!this.playMedia('score')) {
        const notes = count >= 4 ? [523, 659, 784, 1046] : [440, 554, 659];
        notes.forEach((f, idx) => {
          setTimeout(() => this.playTone(f, 0.12, 'triangle', 0.085), idx * 55);
        });
      }
    }
    gameOver() {
      if (!this.playMedia('gameover')) {
        [330, 277, 220, 165].forEach((f, idx) => {
          setTimeout(() => this.playTone(f, 0.16, 'sawtooth', 0.05), idx * 90);
        });
      }
    }
  }

  const sfx = new SoundEngine();

  // Haptic feedback (iOS 17.4+/18+ Taptic switch + Android vibrate)
  const iosHapticLabel = document.getElementById('ios-haptic-label');
  function triggerHaptic(ms = 12) {
    try {
      if (navigator.vibrate) {
        navigator.vibrate(ms);
      } else if (iosHapticLabel) {
        iosHapticLabel.click();
      }
    } catch (_) {}
  }

  // DOM Elements
  const canvas = document.getElementById('game-canvas');
  const ctx = canvas.getContext('2d');
  const nextCanvas = document.getElementById('next-canvas');
  const nextCtx = nextCanvas.getContext('2d');
  const holdCanvas = document.getElementById('hold-canvas');
  const holdCtx = holdCanvas.getContext('2d');

  const scoreEl = document.getElementById('score-val');
  const bestEl = document.getElementById('best-val');
  const levelEl = document.getElementById('level-val');
  const linesEl = document.getElementById('lines-val');
  const overlayEl = document.getElementById('overlay');
  const overlayTitle = document.getElementById('overlay-title');
  const overlaySub = document.getElementById('overlay-sub');
  const overlayScoreRow = document.getElementById('overlay-score-row');
  const finalScoreEl = document.getElementById('final-score');
  const finalBestEl = document.getElementById('final-best');
  const btnStartMain = document.getElementById('btn-start-main');
  const comboToast = document.getElementById('combo-toast');

  const btnSound = document.getElementById('btn-sound');
  const iconSoundOn = document.getElementById('icon-sound-on');
  const iconSoundOff = document.getElementById('icon-sound-off');
  const btnPause = document.getElementById('btn-pause');
  const iconPause = document.getElementById('icon-pause');
  const iconPlay = document.getElementById('icon-play');
  const btnRestart = document.getElementById('btn-restart');
  const holdTap = document.getElementById('hold-tap');
  const boardTouchArea = document.getElementById('board-touch-area');

  // Game State
  let board = Array.from({ length: ROWS }, () => Array(COLS).fill(null));
  let bag = [];
  let current = null;
  let nextType = null;
  let holdType = null;
  let canHold = true;

  let score = 0;
  let bestScore = parseInt(localStorage.getItem('tetris3d_best') || '0', 10) || 0;
  let lines = 0;
  let level = 1;

  let state = 'ready'; // ready | playing | paused | gameover
  let lastTime = 0;
  let dropCounter = 0;
  let cellSize = 24;
  let particles = [];
  let clearFlashRows = [];
  let clearFlashTimer = 0;
  let toastTimer = null;

  bestEl.textContent = bestScore.toLocaleString('vi-VN');
  updateSoundIcon();

  function updateSoundIcon() {
    iconSoundOn.classList.toggle('hidden', !sfx.enabled);
    iconSoundOff.classList.toggle('hidden', sfx.enabled);
  }

  function updatePauseIcon() {
    const paused = state === 'paused';
    iconPause.classList.toggle('hidden', paused);
    iconPlay.classList.toggle('hidden', !paused);
  }

  function resizeCanvas() {
    const stage = boardTouchArea.parentElement;
    const stageRect = stage.getBoundingClientRect();
    const availW = Math.max(160, stageRect.width - 4);
    const availH = Math.max(320, stageRect.height - 4);

    // Explicitly compute exact 10x20 pixel dimensions (fixes iOS Safari flex + aspect-ratio 0px bug)
    const exactCell = Math.floor(Math.min(availW / COLS, availH / ROWS));
    if (exactCell < 10) return;

    const boardW = exactCell * COLS;
    const boardH = exactCell * ROWS;

    boardTouchArea.style.width = boardW + 'px';
    boardTouchArea.style.height = boardH + 'px';

    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    canvas.width = Math.round(boardW * dpr);
    canvas.height = Math.round(boardH * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    cellSize = exactCell;

    setupMiniCanvas(nextCanvas, nextCtx, dpr);
    setupMiniCanvas(holdCanvas, holdCtx, dpr);
    drawPreview(nextCtx, nextType);
    drawPreview(holdCtx, holdType, !canHold);
  }

  function setupMiniCanvas(c, context, dpr) {
    c.width = Math.round(60 * dpr);
    c.height = Math.round(40 * dpr);
    context.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  window.addEventListener('resize', resizeCanvas);
  window.addEventListener('orientationchange', () => setTimeout(resizeCanvas, 150));
  if (typeof ResizeObserver !== 'undefined') {
    new ResizeObserver(() => resizeCanvas()).observe(boardTouchArea.parentElement);
  }
  resizeCanvas();
  requestAnimationFrame(resizeCanvas);

  function createEmptyBoard() {
    return Array.from({ length: ROWS }, () => Array(COLS).fill(null));
  }

  function nextFromBag() {
    if (bag.length === 0) {
      bag = [...TYPES];
      for (let i = bag.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [bag[i], bag[j]] = [bag[j], bag[i]];
      }
    }
    return bag.pop();
  }

  function cloneMatrix(m) {
    return m.map(row => [...row]);
  }

  function spawnPiece(type) {
    const matrix = cloneMatrix(SHAPES[type]);
    const x = Math.floor((COLS - matrix[0].length) / 2);
    const y = type === 'I' ? -1 : 0;
    return { type, matrix, x, y };
  }

  function collide(piece, offsetX = 0, offsetY = 0, testMatrix = piece.matrix) {
    for (let r = 0; r < testMatrix.length; r++) {
      for (let c = 0; c < testMatrix[r].length; c++) {
        if (!testMatrix[r][c]) continue;
        const nx = piece.x + c + offsetX;
        const ny = piece.y + r + offsetY;
        if (nx < 0 || nx >= COLS || ny >= ROWS) return true;
        if (ny >= 0 && board[ny][nx]) return true;
      }
    }
    return false;
  }

  function rotateMatrixCW(matrix) {
    const n = matrix.length;
    const res = Array.from({ length: n }, () => Array(n).fill(0));
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        res[c][n - 1 - r] = matrix[r][c];
      }
    }
    return res;
  }

  function tryRotate() {
    if (state !== 'playing' || !current) return;
    if (current.type === 'O') return;
    const rotated = rotateMatrixCW(current.matrix);
    // SRS-inspired wall kicks
    const kicks = [0, -1, 1, -2, 2];
    for (const dx of kicks) {
      if (!collide(current, dx, 0, rotated)) {
        current.matrix = rotated;
        current.x += dx;
        sfx.rotate();
        return;
      }
    }
    if (!collide(current, 0, -1, rotated)) {
      current.matrix = rotated;
      current.y -= 1;
      sfx.rotate();
    }
  }

  function tryMove(dx, dy) {
    if (state !== 'playing' || !current) return false;
    if (!collide(current, dx, dy)) {
      current.x += dx;
      current.y += dy;
      if (dx !== 0) sfx.move();
      return true;
    }
    return false;
  }

  function getGhostY() {
    let gy = current.y;
    while (!collide(current, 0, gy - current.y + 1)) {
      gy++;
    }
    return gy;
  }

  function hardDrop() {
    if (state !== 'playing' || !current) return;
    let dropped = 0;
    while (!collide(current, 0, 1)) {
      current.y++;
      dropped++;
    }
    score += dropped * 2;
    sfx.drop();
    lockPiece();
  }

  function holdPiece() {
    if (state !== 'playing' || !current || !canHold) return;
    const activeType = current.type;
    if (holdType) {
      current = spawnPiece(holdType);
    } else {
      current = spawnPiece(nextType);
      nextType = nextFromBag();
    }
    holdType = activeType;
    canHold = false;
    dropCounter = 0;
    sfx.hold();
    drawPreview(nextCtx, nextType);
    drawPreview(holdCtx, holdType, true);
  }

  function lockPiece() {
    for (let r = 0; r < current.matrix.length; r++) {
      for (let c = 0; c < current.matrix[r].length; c++) {
        if (!current.matrix[r][c]) continue;
        const by = current.y + r;
        const bx = current.x + c;
        if (by < 0) {
          triggerGameOver();
          return;
        }
        board[by][bx] = current.type;
      }
    }

    clearCompletedLines();
    canHold = true;
    current = spawnPiece(nextType);
    nextType = nextFromBag();
    dropCounter = 0;

    if (collide(current, 0, 0)) {
      triggerGameOver();
      return;
    }

    updateHUD();
    drawPreview(nextCtx, nextType);
    drawPreview(holdCtx, holdType, false);
  }

  function clearCompletedLines() {
    const fullRows = [];
    for (let r = 0; r < ROWS; r++) {
      if (board[r].every(cell => cell !== null)) {
        fullRows.push(r);
      }
    }
    if (fullRows.length === 0) return;

    // Spawn 3D particles for cleared rows
    for (const r of fullRows) {
      for (let c = 0; c < COLS; c++) {
        const type = board[r][c];
        const col = PALETTE[type] || PALETTE.I;
        for (let i = 0; i < 3; i++) {
          particles.push({
            x: (c + 0.5) * cellSize,
            y: (r + 0.5) * cellSize,
            vx: (Math.random() - 0.5) * 4.5,
            vy: (Math.random() - 0.8) * 4.5,
            size: Math.random() * 4 + 3,
            color: i === 0 ? col.light : col.main,
            life: 1,
          });
        }
      }
    }

    clearFlashRows = fullRows;
    clearFlashTimer = 140;

    for (let i = fullRows.length - 1; i >= 0; i--) {
      board.splice(fullRows[i], 1);
    }
    while (board.length < ROWS) {
      board.unshift(Array(COLS).fill(null));
    }

    const count = fullRows.length;
    const pointsTable = [0, 100, 300, 500, 800];
    score += (pointsTable[count] || 800) * level;
    lines += count;
    level = Math.floor(lines / 10) + 1;

    sfx.clear(count);
    const labels = ['', 'SINGLE', 'DOUBLE', 'TRIPLE', 'TETRIS!'];
    if (count >= 2) showToast(labels[count] || 'TETRIS!');
  }

  function showToast(text) {
    comboToast.textContent = text;
    comboToast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => comboToast.classList.remove('show'), 750);
  }

  function updateHUD() {
    if (score > bestScore) {
      bestScore = score;
      localStorage.setItem('tetris3d_best', String(bestScore));
    }
    scoreEl.textContent = score.toLocaleString('vi-VN');
    bestEl.textContent = bestScore.toLocaleString('vi-VN');
    levelEl.textContent = String(level);
    linesEl.textContent = String(lines);
  }

  function startNewGame() {
    resizeCanvas();
    sfx.unlock();
    board = createEmptyBoard();
    bag = [];
    particles = [];
    score = 0;
    lines = 0;
    level = 1;
    holdType = null;
    canHold = true;

    current = spawnPiece(nextFromBag());
    nextType = nextFromBag();
    state = 'playing';
    dropCounter = 0;
    lastTime = performance.now();

    overlayEl.classList.add('hidden');
    updateHUD();
    updatePauseIcon();
    drawPreview(nextCtx, nextType);
    drawPreview(holdCtx, holdType, false);
  }

  function togglePause() {
    if (state === 'playing') {
      state = 'paused';
      overlayTitle.textContent = 'TẠM DỪNG';
      overlaySub.textContent = 'Nhấn tiếp tục để chơi tiếp ván đang dở';
      overlayScoreRow.classList.add('hidden');
      btnStartMain.textContent = 'TIẾP TỤC';
      overlayEl.classList.remove('hidden');
      updatePauseIcon();
    } else if (state === 'paused') {
      state = 'playing';
      lastTime = performance.now();
      overlayEl.classList.add('hidden');
      updatePauseIcon();
    }
  }

  function triggerGameOver() {
    state = 'gameover';
    updateHUD();
    sfx.gameOver();
    overlayTitle.textContent = 'KẾT THÚC';
    overlaySub.textContent = 'Chạm nút bên dưới để làm ván mới';
    finalScoreEl.textContent = score.toLocaleString('vi-VN');
    finalBestEl.textContent = bestScore.toLocaleString('vi-VN');
    overlayScoreRow.classList.remove('hidden');
    btnStartMain.textContent = 'CHƠI LẠI';
    overlayEl.classList.remove('hidden');
    updatePauseIcon();
  }

  // 3D Modern Beveled Block Renderer
  function draw3DBlock(context, px, py, size, type, alpha = 1) {
    const p = PALETTE[type];
    if (!p) return;
    const pad = Math.max(1, size * 0.045);
    const x = px + pad;
    const y = py + pad;
    const s = size - pad * 2;
    const bevel = Math.max(3, s * 0.22);

    context.save();
    context.globalAlpha = alpha;

    // Subtle drop shadow
    context.fillStyle = 'rgba(0, 0, 0, 0.38)';
    context.fillRect(x + 1.5, y + 2, s, s);

    // Base fill
    context.fillStyle = p.main;
    context.fillRect(x, y, s, s);

    // Top 3D facet (bright)
    context.fillStyle = p.light;
    context.beginPath();
    context.moveTo(x, y);
    context.lineTo(x + s, y);
    context.lineTo(x + s - bevel, y + bevel);
    context.lineTo(x + bevel, y + bevel);
    context.closePath();
    context.fill();

    // Left 3D facet (medium-bright)
    context.fillStyle = 'rgba(255, 255, 255, 0.22)';
    context.beginPath();
    context.moveTo(x, y);
    context.lineTo(x + bevel, y + bevel);
    context.lineTo(x + bevel, y + s - bevel);
    context.lineTo(x, y + s);
    context.closePath();
    context.fill();

    // Right 3D facet (shaded)
    context.fillStyle = p.dark;
    context.beginPath();
    context.moveTo(x + s, y);
    context.lineTo(x + s, y + s);
    context.lineTo(x + s - bevel, y + s - bevel);
    context.lineTo(x + s - bevel, y + bevel);
    context.closePath();
    context.fill();

    // Bottom 3D facet (deepest shadow)
    context.fillStyle = p.deep;
    context.beginPath();
    context.moveTo(x, y + s);
    context.lineTo(x + bevel, y + s - bevel);
    context.lineTo(x + s - bevel, y + s - bevel);
    context.lineTo(x + s, y + s);
    context.closePath();
    context.fill();

    // Inner elevated face with glossy gradient
    const innerSize = s - bevel * 2;
    if (innerSize > 2) {
      const grad = context.createLinearGradient(x + bevel, y + bevel, x + s - bevel, y + s - bevel);
      grad.addColorStop(0, p.light);
      grad.addColorStop(0.28, p.main);
      grad.addColorStop(1, p.dark);
      context.fillStyle = grad;
      context.fillRect(x + bevel, y + bevel, innerSize, innerSize);

      // Crisp specular highlight line
      context.fillStyle = 'rgba(255, 255, 255, 0.35)';
      context.fillRect(x + bevel, y + bevel, innerSize, Math.max(1, innerSize * 0.14));
    }

    context.restore();
  }

  function drawGhostBlock(context, px, py, size, type) {
    const p = PALETTE[type];
    const pad = Math.max(1.5, size * 0.08);
    const x = px + pad;
    const y = py + pad;
    const s = size - pad * 2;

    context.save();
    context.strokeStyle = p.main;
    context.globalAlpha = 0.35;
    context.lineWidth = 1.5;
    context.strokeRect(x, y, s, s);
    context.fillStyle = p.main;
    context.globalAlpha = 0.09;
    context.fillRect(x, y, s, s);
    context.restore();
  }

  function drawPreview(context, type, dimmed = false) {
    context.clearRect(0, 0, 60, 40);
    if (!type) return;
    const shape = SHAPES[type];

    // Calculate bounding box of non-zero cells
    let minR = 99, maxR = -1, minC = 99, maxC = -1;
    for (let r = 0; r < shape.length; r++) {
      for (let c = 0; c < shape[r].length; c++) {
        if (shape[r][c]) {
          minR = Math.min(minR, r);
          maxR = Math.max(maxR, r);
          minC = Math.min(minC, c);
          maxC = Math.max(maxC, c);
        }
      }
    }
    const bw = maxC - minC + 1;
    const bh = maxR - minR + 1;
    const block = Math.min(13, Math.floor(52 / bw), Math.floor(34 / bh));
    const offsetX = (60 - bw * block) / 2;
    const offsetY = (40 - bh * block) / 2;

    for (let r = minR; r <= maxR; r++) {
      for (let c = minC; c <= maxC; c++) {
        if (shape[r][c]) {
          draw3DBlock(
            context,
            offsetX + (c - minC) * block,
            offsetY + (r - minR) * block,
            block,
            type,
            dimmed ? 0.38 : 1
          );
        }
      }
    }
  }

  function render(dt) {
    const w = COLS * cellSize;
    const h = ROWS * cellSize;

    // Deep studio background
    ctx.fillStyle = '#0b0e16';
    ctx.fillRect(0, 0, w, h);

    // Subtle precision grid
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.035)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let c = 1; c < COLS; c++) {
      const gx = Math.round(c * cellSize) + 0.5;
      ctx.moveTo(gx, 0);
      ctx.lineTo(gx, h);
    }
    for (let r = 1; r < ROWS; r++) {
      const gy = Math.round(r * cellSize) + 0.5;
      ctx.moveTo(0, gy);
      ctx.lineTo(w, gy);
    }
    ctx.stroke();

    // Locked blocks
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        if (board[r][c]) {
          draw3DBlock(ctx, c * cellSize, r * cellSize, cellSize, board[r][c]);
        }
      }
    }

    // Active piece + Ghost piece
    if (current && (state === 'playing' || state === 'paused')) {
      const gy = getGhostY();
      for (let r = 0; r < current.matrix.length; r++) {
        for (let c = 0; c < current.matrix[r].length; c++) {
          if (!current.matrix[r][c]) continue;
          const bx = current.x + c;
          const ghostRow = gy + r;
          if (ghostRow >= 0) {
            drawGhostBlock(ctx, bx * cellSize, ghostRow * cellSize, cellSize, current.type);
          }
        }
      }

      for (let r = 0; r < current.matrix.length; r++) {
        for (let c = 0; c < current.matrix[r].length; c++) {
          if (!current.matrix[r][c]) continue;
          const bx = current.x + c;
          const by = current.y + r;
          if (by >= 0) {
            draw3DBlock(ctx, bx * cellSize, by * cellSize, cellSize, current.type);
          }
        }
      }
    }

    // Line clear flash
    if (clearFlashTimer > 0) {
      clearFlashTimer -= dt;
      const alpha = Math.max(0, clearFlashTimer / 140) * 0.45;
      ctx.fillStyle = `rgba(224, 242, 254, ${alpha})`;
      for (const r of clearFlashRows) {
        ctx.fillRect(0, r * cellSize, w, cellSize);
      }
    }

    // Particles
    for (let i = particles.length - 1; i >= 0; i--) {
      const pt = particles[i];
      pt.x += pt.vx;
      pt.y += pt.vy;
      pt.vy += 0.18;
      pt.life -= dt / 420;
      if (pt.life <= 0) {
        particles.splice(i, 1);
        continue;
      }
      ctx.save();
      ctx.globalAlpha = pt.life;
      ctx.fillStyle = pt.color;
      ctx.fillRect(pt.x, pt.y, pt.size, pt.size);
      ctx.restore();
    }
  }

  function getDropInterval() {
    return Math.max(90, 780 - (level - 1) * 65);
  }

  function loop(now) {
    const dt = Math.min(50, now - lastTime);
    lastTime = now;

    if (state === 'playing') {
      dropCounter += dt;
      if (dropCounter >= getDropInterval()) {
        if (!tryMove(0, 1)) {
          lockPiece();
        }
        dropCounter = 0;
      }
    }

    render(dt);
    requestAnimationFrame(loop);
  }

  requestAnimationFrame(loop);

  // Button Events
  btnStartMain.addEventListener('click', () => {
    if (state === 'paused') togglePause();
    else startNewGame();
  });

  btnPause.addEventListener('click', () => {
    if (state === 'playing' || state === 'paused') togglePause();
  });

  btnRestart.addEventListener('click', () => {
    startNewGame();
  });

  btnSound.addEventListener('click', () => {
    sfx.enabled = !sfx.enabled;
    localStorage.setItem('tetris3d_sound', sfx.enabled ? '1' : '0');
    updateSoundIcon();
    if (sfx.enabled) sfx.rotate();
  });

  holdTap.addEventListener('click', () => holdPiece());

  // Hold-to-repeat helper for D-Pad buttons
  function bindRepeatableButton(el, action, delay = 170, interval = 55) {
    let timeoutId = null;
    let intervalId = null;

    const start = (e) => {
      e.preventDefault();
      sfx.unlock();
      triggerHaptic(10);
      el.classList.add('pressed');
      action();
      clearTimeout(timeoutId);
      clearInterval(intervalId);
      timeoutId = setTimeout(() => {
        intervalId = setInterval(action, interval);
      }, delay);
    };

    const stop = () => {
      el.classList.remove('pressed');
      clearTimeout(timeoutId);
      clearInterval(intervalId);
    };

    el.addEventListener('pointerdown', start);
    el.addEventListener('pointerup', stop);
    el.addEventListener('pointercancel', stop);
    el.addEventListener('pointerleave', stop);
  }

  bindRepeatableButton(document.getElementById('ctrl-left'), () => tryMove(-1, 0));
  bindRepeatableButton(document.getElementById('ctrl-right'), () => tryMove(1, 0));
  bindRepeatableButton(document.getElementById('ctrl-down'), () => {
    if (tryMove(0, 1)) {
      score += 1;
      dropCounter = 0;
      updateHUD();
    }
  }, 100, 45);

  const btnRotate = document.getElementById('ctrl-rotate');
  btnRotate.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    sfx.unlock();
    triggerHaptic(14);
    btnRotate.classList.add('pressed');
    tryRotate();
  });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(ev =>
    btnRotate.addEventListener(ev, () => btnRotate.classList.remove('pressed'))
  );

  const btnDrop = document.getElementById('ctrl-drop');
  btnDrop.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    sfx.unlock();
    triggerHaptic(22);
    btnDrop.classList.add('pressed');
    hardDrop();
  });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(ev =>
    btnDrop.addEventListener(ev, () => btnDrop.classList.remove('pressed'))
  );

  // Direct Touch Gestures on Board (Swipe / Tap)
  let touchStartX = 0;
  let touchStartY = 0;
  let touchLastX = 0;
  let touchLastY = 0;
  let touchStartTime = 0;
  let touchMoved = false;

  boardTouchArea.addEventListener('touchstart', (e) => {
    if (state !== 'playing' || e.touches.length !== 1) return;
    sfx.unlock();
    const t = e.touches[0];
    touchStartX = touchLastX = t.clientX;
    touchStartY = touchLastY = t.clientY;
    touchStartTime = performance.now();
    touchMoved = false;
  }, { passive: true });

  boardTouchArea.addEventListener('touchmove', (e) => {
    if (state !== 'playing' || e.touches.length !== 1) return;
    e.preventDefault();
    const t = e.touches[0];
    const stepX = Math.max(22, cellSize * 0.9);
    const stepY = Math.max(22, cellSize * 0.85);

    const dx = t.clientX - touchLastX;
    if (Math.abs(dx) >= stepX) {
      const dir = dx > 0 ? 1 : -1;
      tryMove(dir, 0);
      touchLastX = t.clientX;
      touchMoved = true;
    }

    const dy = t.clientY - touchLastY;
    if (dy >= stepY) {
      if (tryMove(0, 1)) {
        score += 1;
        dropCounter = 0;
        updateHUD();
      }
      touchLastY = t.clientY;
      touchMoved = true;
    }
  }, { passive: false });

  boardTouchArea.addEventListener('touchend', (e) => {
    if (state !== 'playing') return;
    const t = e.changedTouches[0];
    const totalDx = t.clientX - touchStartX;
    const totalDy = t.clientY - touchStartY;
    const elapsed = performance.now() - touchStartTime;

    // Quick flick down -> Hard Drop
    if (totalDy > 65 && Math.abs(totalDy) > Math.abs(totalDx) * 1.4 && elapsed < 260) {
      hardDrop();
      return;
    }
    // Quick flick up -> Hold
    if (totalDy < -55 && Math.abs(totalDy) > Math.abs(totalDx) * 1.4 && elapsed < 280) {
      holdPiece();
      return;
    }
    // Tap -> Rotate
    if (!touchMoved && Math.abs(totalDx) < 12 && Math.abs(totalDy) < 12 && elapsed < 250) {
      tryRotate();
    }
  }, { passive: true });

  // Keyboard support (for desktop testing)
  window.addEventListener('keydown', (e) => {
    if (state !== 'playing') {
      if (e.code === 'Space' || e.code === 'Enter') {
        if (state === 'paused') togglePause();
        else startNewGame();
      }
      return;
    }
    switch (e.code) {
      case 'ArrowLeft': tryMove(-1, 0); break;
      case 'ArrowRight': tryMove(1, 0); break;
      case 'ArrowDown':
        if (tryMove(0, 1)) { score += 1; dropCounter = 0; updateHUD(); }
        break;
      case 'ArrowUp':
      case 'KeyX':
        tryRotate(); break;
      case 'Space':
        e.preventDefault();
        hardDrop(); break;
      case 'KeyC':
      case 'ShiftLeft':
        holdPiece(); break;
      case 'KeyP':
      case 'Escape':
        togglePause(); break;
    }
  });
})();
