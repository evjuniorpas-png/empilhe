import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions, Linking } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';
import { createGame, step, drop, continueGame } from './lib/game';
import {
  initAds,
  onGameFinished,
  maybeShowInterstitialBetweenGames,
  showRewardedForContinue,
  privacyOptionsRequired,
  showPrivacyOptions,
} from './lib/ads';

const PRIVACY_URL = 'https://evjuniorpas-png.github.io/empilhe/privacy.html';
const STORE_KEY = 'empilha:save';

const hsl = (h, s, l) => `hsl(${((h % 360) + 360) % 360}, ${s}%, ${l}%)`;
const blockColor = (i) => hsl(195 + i * 9, 72, 58);
const blockTop = (i) => hsl(195 + i * 9, 80, 72);
const bgTop = (score) => hsl(225 + score * 4, 55, 18);

function Game() {
  const { width: W, height: H } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const g = useRef(null);
  const cam = useRef(0);
  const [, setFrame] = useState(0);
  const [phase, setPhase] = useState('menu'); // menu | ready | play | over
  const [best, setBest] = useState(0);
  const [vibrate, setVibrate] = useState(true);
  const [toast, setToast] = useState(null); // { text, key }
  const [busy, setBusy] = useState(false);
  const raf = useRef(null);
  const last = useRef(0);

  useEffect(() => {
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(STORE_KEY);
        if (raw) {
          const s = JSON.parse(raw);
          setBest(s.best || 0);
          if (typeof s.vibrate === 'boolean') setVibrate(s.vibrate);
        }
      } catch (e) {
        /* ignora */
      }
    })();
    initAds().catch(() => {});
  }, []);

  const persist = useCallback((b, v) => {
    AsyncStorage.setItem(STORE_KEY, JSON.stringify({ best: b, vibrate: v })).catch(() => {});
  }, []);

  const buzz = useCallback(
    (kind) => {
      if (!vibrate) return;
      try {
        if (kind === 'perfect') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        else if (kind === 'lose') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        else Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      } catch (e) {
        /* ignora */
      }
    },
    [vibrate],
  );

  const finishRound = useCallback(() => {
    const game = g.current;
    setPhase('over');
    buzz('lose');
    if (game && game.score > best) {
      setBest(game.score);
      persist(game.score, vibrate);
    }
  }, [best, buzz, persist, vibrate]);

  // loop principal
  useEffect(() => {
    if (phase !== 'play') return undefined;
    last.current = 0;
    const loop = (t) => {
      const game = g.current;
      if (!game) return;
      const dt = last.current ? (t - last.current) / 1000 : 0;
      last.current = t;
      const ev = step(game, dt);
      if (ev.includes('time')) {
        finishRound();
        return;
      }
      setFrame((f) => (f + 1) % 1000000);
      raf.current = requestAnimationFrame(loop);
    };
    raf.current = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf.current);
  }, [phase, finishRound]);

  // após o "over", deixa os pedaços terminarem de cair
  useEffect(() => {
    if (phase !== 'over') return undefined;
    let id;
    let prev = 0;
    const fall = (t) => {
      const game = g.current;
      if (!game || game.debris.length === 0) return;
      const dt = prev ? Math.min((t - prev) / 1000, 0.05) : 0;
      prev = t;
      game.debris.forEach((d) => {
        d.vy += 2200 * dt;
        d.dy += d.vy * dt;
      });
      game.debris = game.debris.filter((d) => d.dy < 2000);
      setFrame((f) => (f + 1) % 1000000);
      id = requestAnimationFrame(fall);
    };
    id = requestAnimationFrame(fall);
    return () => cancelAnimationFrame(id);
  }, [phase]);

  const newGame = useCallback(() => {
    g.current = createGame(W);
    cam.current = 0;
    setToast(null);
    setPhase('ready');
  }, [W]);

  const startFromMenu = useCallback(async () => {
    if (busy) return;
    setBusy(true);
    await maybeShowInterstitialBetweenGames(); // só entre partidas, mín. 4 min
    setBusy(false);
    newGame();
  }, [busy, newGame]);

  const playAgain = useCallback(async () => {
    if (busy) return;
    setBusy(true);
    onGameFinished();
    await maybeShowInterstitialBetweenGames();
    setBusy(false);
    newGame();
  }, [busy, newGame]);

  const toMenu = useCallback(() => {
    onGameFinished();
    setPhase('menu');
  }, []);

  const doContinue = useCallback(async () => {
    if (busy) return;
    setBusy(true);
    const ok = await showRewardedForContinue();
    setBusy(false);
    if (ok && g.current && continueGame(g.current)) {
      setToast({ text: '+10 s', key: Date.now() });
      setPhase('ready');
    }
  }, [busy]);

  const onTap = useCallback(() => {
    if (phase === 'ready') {
      setPhase('play');
      return;
    }
    if (phase !== 'play') return;
    const game = g.current;
    const r = drop(game);
    if (r.result === 'perfect') {
      buzz('perfect');
      setToast({ text: r.combo > 1 ? `PERFEITO x${r.combo}  +3 s` : 'PERFEITO!  +3 s', key: Date.now() });
    } else if (r.result === 'cut') {
      buzz('cut');
    } else if (r.result === 'miss') {
      finishRound();
    }
  }, [phase, buzz, finishRound]);

  // ---------- desenho ----------
  const game = g.current;
  const bh = game ? game.blockH : Math.round(W * 0.06);
  const anchor = H * 0.4;
  const groundY = H * 0.8;
  const minCam = (groundY - anchor) / bh;
  if (game) {
    const target = Math.max(game.stack.length, minCam);
    cam.current += (target - cam.current) * 0.15;
    if (Math.abs(target - cam.current) < 0.01) cam.current = target;
  }
  const yOf = (i) => anchor + (cam.current - i) * bh;
  const score = game ? game.score : 0;
  const timeLeft = game ? game.timeLeft : 20;
  const lowTime = timeLeft <= 5;

  const blocks = [];
  if (game && phase !== 'menu') {
    const n = game.stack.length;
    const visibleBelow = Math.ceil(H / bh) + 2;
    for (let i = Math.max(0, n - visibleBelow); i < n; i++) {
      const b = game.stack[i];
      const y = yOf(i);
      if (y > H) continue;
      blocks.push(
        <View key={`b${i}`} style={[styles.block, { left: b.x, top: y, width: b.w, height: bh, backgroundColor: blockColor(i) }]}>
          <View style={[styles.blockTop, { backgroundColor: blockTop(i) }]} />
        </View>,
      );
    }
    // base (pedestal)
    const baseY = yOf(0) + bh;
    if (baseY < H) {
      const b0 = game.stack[0];
      blocks.unshift(
        <View key="ped" style={[styles.pedestal, { left: b0.x, top: baseY, width: b0.w, height: H - baseY }]} />,
      );
    }
    game.debris.forEach((d, k) => {
      blocks.push(
        <View
          key={`d${k}`}
          style={[
            styles.block,
            { left: d.x, top: yOf(d.level) + d.dy, width: d.w, height: bh, backgroundColor: blockColor(d.level), opacity: Math.max(0.2, 1 - d.dy / 900) },
          ]}
        />,
      );
    });
    if (game.moving && phase !== 'over') {
      const m = game.moving;
      const i = game.stack.length;
      blocks.push(
        <View key="moving" style={[styles.block, { left: m.x, top: yOf(i), width: m.w, height: bh, backgroundColor: blockColor(i) }]}>
          <View style={[styles.blockTop, { backgroundColor: blockTop(i) }]} />
        </View>,
      );
    }
  }

  return (
    <View style={[styles.root, { backgroundColor: bgTop(score) }]}>
      <StatusBar style="light" />
      <View style={[styles.glow, { backgroundColor: hsl(200 + score * 4, 60, 30), top: H * 0.45 }]} />

      <Pressable style={StyleSheet.absoluteFill} onPressIn={onTap} disabled={phase === 'menu' || phase === 'over'}>
        {blocks}
      </Pressable>

      {phase !== 'menu' && (
        <View pointerEvents="none" style={[styles.hud, { top: insets.top + 12 }]}>
          <Text style={styles.score}>{score}</Text>
          <View style={[styles.timerPill, lowTime && styles.timerLow]}>
            <Text style={styles.timerText}>⏱ {timeLeft.toFixed(1)} s</Text>
          </View>
          <View style={styles.timerBar}>
            <View style={[styles.timerFill, { width: `${Math.min(100, (timeLeft / 20) * 100)}%`, backgroundColor: lowTime ? '#FF4D4D' : '#FFD54A' }]} />
          </View>
          {toast && phase === 'play' ? <Text key={toast.key} style={styles.toast}>{toast.text}</Text> : null}
        </View>
      )}

      {phase === 'ready' && (
        <View pointerEvents="none" style={styles.readyBox}>
          <Text style={styles.readyText}>{toast && toast.text === '+10 s' ? '+10 s! Toque para continuar' : 'Toque para começar'}</Text>
          <Text style={styles.readyHint}>Cada toque solta um bloco. Encaixe perfeito = +3 s</Text>
        </View>
      )}

      {phase === 'menu' && (
        <View style={[styles.menu, { paddingTop: insets.top + 40, paddingBottom: insets.bottom + 24 }]}>
          <View style={{ alignItems: 'center' }}>
            <View style={styles.logoStack}>
              {[0.5, 0.62, 0.74, 0.86].map((f, i) => (
                <View key={i} style={{ width: 150 * f, height: 26, marginTop: 4, borderRadius: 5, backgroundColor: blockColor(8 - i * 2) }} />
              ))}
            </View>
            <Text style={styles.title}>Empilha!</Text>
            <Text style={styles.subtitle}>TORRE INFINITA</Text>
            <Text style={styles.best}>Recorde: {best}</Text>
          </View>
          <View style={{ alignItems: 'center', width: '100%' }}>
            <Pressable style={({ pressed }) => [styles.btn, styles.btnMain, pressed && styles.pressed]} onPress={startFromMenu}>
              <Text style={styles.btnMainText}>JOGAR</Text>
            </Pressable>
            <Pressable
              style={({ pressed }) => [styles.btn, styles.btnGhost, pressed && styles.pressed]}
              onPress={() => {
                const v = !vibrate;
                setVibrate(v);
                persist(best, v);
              }}
            >
              <Text style={styles.btnGhostText}>Vibração: {vibrate ? 'ligada' : 'desligada'}</Text>
            </Pressable>
            <View style={{ flexDirection: 'row', gap: 18, marginTop: 10 }}>
              <Text style={styles.link} onPress={() => Linking.openURL(PRIVACY_URL)}>
                Privacidade
              </Text>
              {privacyOptionsRequired() ? (
                <Text style={styles.link} onPress={() => showPrivacyOptions()}>
                  Opções de anúncios
                </Text>
              ) : null}
            </View>
          </View>
        </View>
      )}

      {phase === 'over' && game && (
        <View style={styles.overWrap}>
          <View style={styles.card}>
            <Text style={styles.overTitle}>{game.overReason === 'time' ? 'Tempo esgotado!' : 'Caiu!'}</Text>
            <Text style={styles.overScore}>{game.score}</Text>
            <Text style={styles.overSub}>{game.score >= best && game.score > 0 ? 'Novo recorde!' : `Recorde: ${best}`}</Text>
            {!game.continued && (
              <Pressable style={({ pressed }) => [styles.btn, styles.btnReward, pressed && styles.pressed]} onPress={doContinue} disabled={busy}>
                <Text style={styles.btnMainText}>▶ CONTINUAR +10 s</Text>
                <Text style={styles.btnSmall}>assistir a um anúncio</Text>
              </Pressable>
            )}
            <Pressable style={({ pressed }) => [styles.btn, styles.btnMain, pressed && styles.pressed]} onPress={playAgain} disabled={busy}>
              <Text style={styles.btnMainText}>JOGAR DE NOVO</Text>
            </Pressable>
            <Pressable style={({ pressed }) => [styles.btn, styles.btnGhostDark, pressed && styles.pressed]} onPress={toMenu} disabled={busy}>
              <Text style={styles.btnGhostText}>Menu</Text>
            </Pressable>
          </View>
        </View>
      )}
    </View>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <Game />
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, overflow: 'hidden' },
  glow: { position: 'absolute', left: -100, right: -100, height: 900, borderRadius: 450, opacity: 0.45 },
  block: { position: 'absolute', borderRadius: 4, overflow: 'hidden' },
  blockTop: { position: 'absolute', left: 0, right: 0, top: 0, height: '28%' },
  pedestal: { position: 'absolute', backgroundColor: 'rgba(0,0,0,0.35)' },
  hud: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  score: { color: '#fff', fontSize: 64, fontWeight: '900', textShadowColor: 'rgba(0,0,0,0.3)', textShadowRadius: 8 },
  timerPill: { marginTop: 2, paddingHorizontal: 16, paddingVertical: 6, borderRadius: 20, backgroundColor: 'rgba(0,0,0,0.3)' },
  timerLow: { backgroundColor: '#D7263D' },
  timerText: { color: '#fff', fontSize: 20, fontWeight: '800', fontVariant: ['tabular-nums'] },
  timerBar: { marginTop: 8, width: '60%', height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.2)', overflow: 'hidden' },
  timerFill: { height: '100%', borderRadius: 3 },
  toast: { marginTop: 14, color: '#FFE066', fontSize: 22, fontWeight: '900', letterSpacing: 1 },
  readyBox: { position: 'absolute', left: 24, right: 24, top: '52%', alignItems: 'center' },
  readyText: { color: '#fff', fontSize: 24, fontWeight: '800', textAlign: 'center' },
  readyHint: { color: 'rgba(255,255,255,0.75)', fontSize: 15, marginTop: 8, textAlign: 'center' },
  menu: { ...StyleSheet.absoluteFillObject, justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 28 },
  logoStack: { alignItems: 'center', marginBottom: 18 },
  title: { color: '#fff', fontSize: 58, fontWeight: '900', letterSpacing: 1 },
  subtitle: { color: '#FFD54A', fontSize: 20, fontWeight: '800', letterSpacing: 6, marginTop: -4 },
  best: { color: 'rgba(255,255,255,0.85)', fontSize: 18, marginTop: 18, fontWeight: '600' },
  btn: { width: '100%', maxWidth: 340, borderRadius: 16, paddingVertical: 16, alignItems: 'center', marginTop: 12 },
  btnMain: { backgroundColor: '#FFD54A' },
  btnMainText: { color: '#1B1B3A', fontSize: 20, fontWeight: '900', letterSpacing: 1 },
  btnReward: { backgroundColor: '#4ADE80' },
  btnSmall: { color: '#1B1B3A', fontSize: 12, marginTop: 2, fontWeight: '600' },
  btnGhost: { borderWidth: 2, borderColor: 'rgba(255,255,255,0.4)' },
  btnGhostDark: { borderWidth: 2, borderColor: 'rgba(255,255,255,0.25)' },
  btnGhostText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  link: { color: 'rgba(255,255,255,0.7)', fontSize: 14, textDecorationLine: 'underline' },
  pressed: { opacity: 0.75, transform: [{ scale: 0.98 }] },
  overWrap: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(8,10,30,0.6)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  card: { width: '100%', maxWidth: 380, backgroundColor: '#23234A', borderRadius: 24, padding: 22, alignItems: 'center' },
  overTitle: { color: '#fff', fontSize: 26, fontWeight: '900' },
  overScore: { color: '#FFD54A', fontSize: 72, fontWeight: '900', marginVertical: 2 },
  overSub: { color: 'rgba(255,255,255,0.8)', fontSize: 16, marginBottom: 8 },
});
