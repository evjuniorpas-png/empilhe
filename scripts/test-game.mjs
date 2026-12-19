// node scripts/test-game.mjs
import assert from 'node:assert/strict';
import { createGame, drop, step, continueGame, RULES } from './.game.mjs';

let n = 0;
const t = (name, fn) => { fn(); n++; console.log('ok -', name); };

t('começa com 20 s e bloco móvel', () => {
  const g = createGame(400);
  assert.equal(g.timeLeft, 20);
  assert.ok(g.moving);
  assert.equal(g.stack.length, 1);
});

t('encaixe perfeito dá +3 s e mantém largura', () => {
  const g = createGame(400);
  g.moving.x = g.stack[0].x + 1;
  const w = g.stack[0].w;
  const r = drop(g);
  assert.equal(r.result, 'perfect');
  assert.equal(g.timeLeft, 23);
  assert.equal(g.stack[1].w, w);
  assert.equal(g.score, 1);
});

t('corte afina a torre e gera pedaço caindo', () => {
  const g = createGame(400);
  const top = g.stack[0];
  g.moving.x = top.x + 40;
  const r = drop(g);
  assert.equal(r.result, 'cut');
  assert.equal(Math.round(g.stack[1].w), Math.round(top.w - 40));
  assert.equal(g.debris.length, 1);
  assert.equal(g.timeLeft, 20);
  assert.equal(g.combo, 0);
});

t('corte pela esquerda', () => {
  const g = createGame(400);
  const top = g.stack[0];
  g.moving.x = top.x - 30;
  drop(g);
  assert.equal(g.stack[1].x, top.x);
  assert.equal(Math.round(g.stack[1].w), Math.round(top.w - 30));
});

t('errar totalmente termina a partida', () => {
  const g = createGame(400);
  g.moving.x = g.stack[0].x + g.stack[0].w + 5;
  assert.equal(drop(g).result, 'miss');
  assert.ok(g.over);
  assert.equal(g.overReason, 'miss');
});

t('tempo acaba → fim por tempo', () => {
  const g = createGame(400);
  for (let i = 0; i < 1000 && !g.over; i++) step(g, 0.05);
  assert.ok(g.over);
  assert.equal(g.overReason, 'time');
});

t('continuar dá +10 s, só uma vez', () => {
  const g = createGame(400);
  for (let i = 0; i < 1000 && !g.over; i++) step(g, 0.05);
  assert.ok(continueGame(g));
  assert.equal(g.timeLeft, 10);
  assert.ok(!g.over);
  for (let i = 0; i < 1000 && !g.over; i++) step(g, 0.05);
  assert.ok(!continueGame(g));
});

t('continuar após errar recria bloco', () => {
  const g = createGame(400);
  g.moving.x = 9999;
  drop(g);
  assert.ok(continueGame(g));
  assert.ok(g.moving);
  assert.equal(g.moving.w, g.stack[g.stack.length - 1].w);
});

t('cronômetro tem teto', () => {
  const g = createGame(400);
  for (let i = 0; i < 30; i++) { g.moving.x = g.stack[g.stack.length - 1].x; drop(g); }
  assert.ok(g.timeLeft <= RULES.maxTime);
});

t('combo de perfeitos faz o bloco crescer até o máximo', () => {
  const g = createGame(400);
  g.moving.x = g.stack[0].x + 60; drop(g); // afina
  const thin = g.stack[1].w;
  for (let i = 0; i < 5; i++) { g.moving.x = g.stack[g.stack.length - 1].x; drop(g); }
  assert.ok(g.stack[g.stack.length - 1].w > thin);
  assert.ok(g.stack[g.stack.length - 1].w <= Math.round(400 * RULES.startWidthRatio) + 0.001);
});

t('bloco móvel quica entre os limites', () => {
  const g = createGame(400);
  for (let i = 0; i < 200; i++) {
    step(g, 0.02); g.timeLeft = 20;
    assert.ok(g.moving.x >= -g.moving.w * 0.25 - 0.001 && g.moving.x <= 400 - g.moving.w * 0.75 + 0.001);
  }
});
console.log(`${n} testes passaram`);
