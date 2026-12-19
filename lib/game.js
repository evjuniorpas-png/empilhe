/**
 * Lógica pura do Empilha! Torre Infinita (sem React, testável em Node).
 * Unidades: pixels lógicos da tela. Tempo: segundos.
 */

export const RULES = {
  startTime: 20, // cronômetro inicial (s)
  perfectBonus: 3, // +3 s por encaixe perfeito
  continueBonus: 10, // +10 s ao continuar com anúncio premiado
  maxTime: 60, // teto do cronômetro
  blockHeightRatio: 0.06, // altura do bloco em relação à largura da tela
  startWidthRatio: 0.62, // largura inicial em relação à largura da tela
  perfectTolRatio: 0.014, // tolerância do encaixe perfeito
  baseSpeedRatio: 0.55, // larguras de tela por segundo no início
  speedStep: 0.022, // +2,2% de velocidade por bloco
  maxSpeedRatio: 1.55,
  comboGrowAfter: 3, // a partir de 3 perfeitos seguidos, o bloco volta a crescer
  comboGrowRatio: 0.03,
};

export function createGame(screenW) {
  const startW = Math.round(screenW * RULES.startWidthRatio);
  const base = { x: Math.round((screenW - startW) / 2), w: startW };
  const g = {
    screenW,
    blockH: Math.max(18, Math.round(screenW * RULES.blockHeightRatio)),
    stack: [base],
    moving: null,
    dir: 1,
    timeLeft: RULES.startTime,
    score: 0,
    combo: 0,
    perfects: 0,
    over: false,
    overReason: null, // 'miss' | 'time'
    continued: false,
    debris: [],
  };
  spawn(g);
  return g;
}

export function speedFor(g) {
  const s = RULES.baseSpeedRatio * (1 + RULES.speedStep * g.score);
  return Math.min(s, RULES.maxSpeedRatio) * g.screenW;
}

/** Novo bloco móvel, com a largura do topo, entrando por um dos lados. */
export function spawn(g) {
  const top = g.stack[g.stack.length - 1];
  const fromLeft = g.score % 2 === 0;
  g.dir = fromLeft ? 1 : -1;
  g.moving = { x: fromLeft ? -top.w * 0.25 : g.screenW - top.w * 0.75, w: top.w };
}

/** Avança a simulação em dt segundos. Retorna eventos ocorridos. */
export function step(g, dt) {
  const events = [];
  if (g.over) return events;
  dt = Math.min(dt, 0.05);
  // bloco móvel vai e volta
  const m = g.moving;
  if (m) {
    m.x += g.dir * speedFor(g) * dt;
    const minX = -m.w * 0.25;
    const maxX = g.screenW - m.w * 0.75;
    if (m.x > maxX) {
      m.x = maxX;
      g.dir = -1;
    } else if (m.x < minX) {
      m.x = minX;
      g.dir = 1;
    }
  }
  // cronômetro
  g.timeLeft = Math.max(0, g.timeLeft - dt);
  if (g.timeLeft <= 0) {
    g.over = true;
    g.overReason = 'time';
    events.push('time');
  }
  // pedaços caindo
  g.debris.forEach((d) => {
    d.vy += 2200 * dt;
    d.dy += d.vy * dt;
  });
  g.debris = g.debris.filter((d) => d.dy < 2000);
  return events;
}

/** Toque: solta o bloco. Retorna { result: 'perfect' | 'cut' | 'miss', bonus } */
export function drop(g) {
  if (g.over || !g.moving) return { result: 'none', bonus: 0 };
  const top = g.stack[g.stack.length - 1];
  const m = g.moving;
  const tol = Math.max(3, g.screenW * RULES.perfectTolRatio);
  const level = g.stack.length; // índice que o bloco ocuparia

  if (Math.abs(m.x - top.x) <= tol) {
    let w = top.w;
    let x = top.x;
    g.combo += 1;
    g.perfects += 1;
    const maxW = Math.round(g.screenW * RULES.startWidthRatio);
    if (g.combo >= RULES.comboGrowAfter && w < maxW) {
      const grow = Math.min(maxW - w, g.screenW * RULES.comboGrowRatio);
      w += grow;
      x -= grow / 2;
    }
    g.stack.push({ x, w, perfect: true });
    g.score += 1;
    const before = g.timeLeft;
    g.timeLeft = Math.min(RULES.maxTime, g.timeLeft + RULES.perfectBonus);
    spawn(g);
    return { result: 'perfect', bonus: g.timeLeft - before, combo: g.combo };
  }

  const left = Math.max(m.x, top.x);
  const right = Math.min(m.x + m.w, top.x + top.w);
  const overlap = right - left;
  if (overlap <= 0) {
    g.debris.push({ x: m.x, w: m.w, level, dy: 0, vy: 0 });
    g.moving = null;
    g.over = true;
    g.overReason = 'miss';
    g.combo = 0;
    return { result: 'miss', bonus: 0 };
  }

  // corta o que passou da borda
  const cutX = m.x < top.x ? m.x : right;
  const cutW = m.w - overlap;
  if (cutW > 0.5) g.debris.push({ x: cutX, w: cutW, level, dy: 0, vy: 0 });
  g.stack.push({ x: left, w: overlap });
  g.score += 1;
  g.combo = 0;
  spawn(g);
  return { result: 'cut', bonus: 0, cut: cutW };
}

/** Continuar com anúncio premiado (uma vez por partida): +10 s e volta a jogar. */
export function continueGame(g) {
  if (!g.over || g.continued) return false;
  g.continued = true;
  g.over = false;
  g.overReason = null;
  g.timeLeft = Math.min(RULES.maxTime, g.timeLeft + RULES.continueBonus);
  if (!g.moving) spawn(g);
  return true;
}
