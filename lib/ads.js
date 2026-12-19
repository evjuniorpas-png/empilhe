/**
 * ANÚNCIOS (AdMob) — Empilha! Torre Infinita
 *  - Premiado: "Continuar +10 s" ao perder (uma vez por partida).
 *  - Intersticial: SÓ entre partidas, no mínimo 4 minutos entre um e outro.
 *  - Sem banner, sem anúncio de abertura, nada durante a partida.
 * Perfil preview (eas.json) usa anúncios de TESTE; production usa os reais.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

export const USE_TEST_IDS = __DEV__ || process.env.EXPO_PUBLIC_ADS_TEST === '1';

const TEST_IDS = {
  interstitial: 'ca-app-pub-3940256099942544/1033173712',
  rewarded: 'ca-app-pub-3940256099942544/5224354917',
};

// IDs reais dos blocos (AdMob → app "Empilha! Torre Infinita").
export const REAL_IDS = {
  interstitial: 'ca-app-pub-1964430230651082/6137587687', // Intersticial entre partidas
  rewarded: 'ca-app-pub-1964430230651082/3391170693', // Premiado continuar
};
// App ID (app.json): ca-app-pub-1964430230651082~2882060920

const IDS = USE_TEST_IDS ? TEST_IDS : REAL_IDS;

export const AD_CONFIG = {
  interstitial: {
    minIntervalMs: 4 * 60 * 1000, // 4 minutos no mínimo
    minGamesBefore: 2, // nunca depois da 1ª partida
  },
  rewarded: {
    loadTimeoutMs: 8000,
    grantOnFailure: true, // sem internet / sem anúncio: o jogador continua mesmo assim
  },
};

let GMA = null;
try {
  // eslint-disable-next-line global-require
  GMA = require('react-native-google-mobile-ads');
} catch (e) {
  GMA = null;
}

const KEY = 'empilha:ads';
const rt = {
  ready: false,
  nonPersonalized: true,
  privacyRequired: false,
  inter: null,
  interLoaded: false,
  rewarded: null,
  rewardedLoaded: false,
  showing: false,
};
let st = { lastInterstitialAt: 0, gamesFinished: 0 };

async function save() {
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify(st));
  } catch (e) {
    /* ignora */
  }
}

const reqOpts = () => ({ requestNonPersonalizedAdsOnly: rt.nonPersonalized });

export async function initAds() {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (raw) st = { ...st, ...JSON.parse(raw) };
  } catch (e) {
    /* começa do zero */
  }
  if (!GMA) return;
  let canRequest = true;
  try {
    await GMA.AdsConsent.requestInfoUpdate();
    const info = await GMA.AdsConsent.loadAndShowConsentFormIfRequired();
    canRequest = !!info.canRequestAds;
    rt.privacyRequired = info.privacyOptionsRequirementStatus === 'REQUIRED';
    try {
      const ch = await GMA.AdsConsent.getUserChoices();
      rt.nonPersonalized = !ch.selectPersonalisedAds;
    } catch (e) {
      rt.nonPersonalized = true;
    }
  } catch (e) {
    rt.nonPersonalized = true;
  }
  if (!canRequest) return;
  try {
    await GMA.default().setRequestConfiguration({ maxAdContentRating: GMA.MaxAdContentRating.PG });
    await GMA.default().initialize();
    rt.ready = true;
  } catch (e) {
    rt.ready = false;
  }
  loadInterstitial();
  loadRewarded();
}

export function privacyOptionsRequired() {
  return rt.privacyRequired;
}

export async function showPrivacyOptions() {
  if (!GMA) return;
  try {
    await GMA.AdsConsent.showPrivacyOptionsForm();
    const ch = await GMA.AdsConsent.getUserChoices();
    rt.nonPersonalized = !ch.selectPersonalisedAds;
  } catch (e) {
    /* ignora */
  }
}

// ---------------- Intersticial ----------------
let interRetry = 0;
function loadInterstitial() {
  if (!GMA || !rt.ready || !IDS.interstitial) return;
  try {
    const ad = GMA.InterstitialAd.createForAdRequest(IDS.interstitial, reqOpts());
    rt.inter = ad;
    rt.interLoaded = false;
    ad.addAdEventListener(GMA.AdEventType.LOADED, () => {
      rt.interLoaded = true;
      interRetry = 0;
    });
    ad.addAdEventListener(GMA.AdEventType.ERROR, () => {
      rt.interLoaded = false;
      interRetry = Math.min(interRetry + 1, 5);
      setTimeout(loadInterstitial, 20000 * interRetry);
    });
    ad.addAdEventListener(GMA.AdEventType.CLOSED, () => {
      rt.showing = false;
      loadInterstitial();
    });
    ad.load();
  } catch (e) {
    rt.inter = null;
  }
}

/** Chame quando uma partida termina de vez (o jogador não continuou). */
export function onGameFinished() {
  st.gamesFinished += 1;
  save();
}

export function canShowInterstitial(now = Date.now()) {
  if (st.gamesFinished < AD_CONFIG.interstitial.minGamesBefore) return false;
  return now - (st.lastInterstitialAt || 0) >= AD_CONFIG.interstitial.minIntervalMs;
}

/**
 * Entre partidas (ao tocar "Jogar de novo"/"Jogar"). Resolve quando o anúncio
 * fechar, ou na hora se não houver anúncio para mostrar.
 */
export function maybeShowInterstitialBetweenGames() {
  return new Promise((resolve) => {
    if (!GMA || !rt.ready || rt.showing || !rt.inter || !rt.interLoaded || !canShowInterstitial()) {
      resolve(false);
      return;
    }
    const ad = rt.inter;
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      resolve(true);
    };
    try {
      ad.addAdEventListener(GMA.AdEventType.CLOSED, finish);
      ad.addAdEventListener(GMA.AdEventType.ERROR, finish);
      rt.showing = true;
      st.lastInterstitialAt = Date.now();
      save();
      ad.show().catch(() => {
        rt.showing = false;
        finish();
      });
    } catch (e) {
      rt.showing = false;
      finish();
    }
  });
}

// ---------------- Premiado ----------------
function loadRewarded() {
  if (!GMA || !rt.ready || !IDS.rewarded) return;
  try {
    const ad = GMA.RewardedAd.createForAdRequest(IDS.rewarded, reqOpts());
    rt.rewarded = ad;
    rt.rewardedLoaded = false;
    ad.addAdEventListener(GMA.RewardedAdEventType.LOADED, () => {
      rt.rewardedLoaded = true;
    });
    ad.addAdEventListener(GMA.AdEventType.ERROR, () => {
      rt.rewardedLoaded = false;
      setTimeout(loadRewarded, 30000);
    });
    ad.load();
  } catch (e) {
    rt.rewarded = null;
  }
}

/**
 * Mostra o premiado. Resolve true se o jogador ganhou a recompensa
 * (ou se o anúncio não está disponível e grantOnFailure = true).
 */
export function showRewardedForContinue() {
  return new Promise((resolve) => {
    if (!GMA || !rt.ready || !rt.rewarded) {
      resolve(AD_CONFIG.rewarded.grantOnFailure);
      return;
    }
    const ad = rt.rewarded;
    let earned = false;
    let done = false;
    const finish = (val) => {
      if (done) return;
      done = true;
      rt.showing = false;
      rt.rewarded = null;
      loadRewarded();
      resolve(val);
    };
    const show = () => {
      try {
        ad.addAdEventListener(GMA.RewardedAdEventType.EARNED_REWARD, () => {
          earned = true;
        });
        ad.addAdEventListener(GMA.AdEventType.CLOSED, () => finish(earned));
        rt.showing = true;
        ad.show().catch(() => finish(AD_CONFIG.rewarded.grantOnFailure));
      } catch (e) {
        finish(AD_CONFIG.rewarded.grantOnFailure);
      }
    };
    if (rt.rewardedLoaded) {
      show();
      return;
    }
    // ainda carregando: espera um pouco
    const timer = setTimeout(() => finish(AD_CONFIG.rewarded.grantOnFailure), AD_CONFIG.rewarded.loadTimeoutMs);
    const unsub = ad.addAdEventListener(GMA.RewardedAdEventType.LOADED, () => {
      clearTimeout(timer);
      if (typeof unsub === 'function') unsub();
      if (!done) show();
    });
    ad.addAdEventListener(GMA.AdEventType.ERROR, () => {
      clearTimeout(timer);
      finish(AD_CONFIG.rewarded.grantOnFailure);
    });
  });
}
