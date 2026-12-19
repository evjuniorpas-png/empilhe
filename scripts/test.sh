#!/bin/sh
cp lib/game.js scripts/.game.mjs && node scripts/test-game.mjs; r=$?; rm -f scripts/.game.mjs; exit $r
