# Empilha! Torre Infinita

Jogo de empilhar blocos (Expo SDK 54, React Native 0.81, targetSdk 36, minSdk 24).

- Um toque solta o bloco; o que passa da borda é cortado.
- Cronômetro: começa em 20 s, +3 s por encaixe perfeito (teto 60 s).
- Premiado: "Continuar +10 s" ao perder (1x por partida).
- Intersticial: só entre partidas, no mínimo 4 min entre eles, nunca antes da 3ª partida.

Ajustes: regras em `lib/game.js` (RULES), anúncios em `lib/ads.js` (IDs e AD_CONFIG).
Testes: `npm test`. Artes: `python3 scripts/make_art.py`.

Builds no expo.dev: `preview` = APK com anúncios de teste; `production` = AAB com anúncios reais.
