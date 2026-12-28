/* ==========================================================================
   AuraCare — Main Application Engine (Global v2)
   Family, Senior & Pet Medication, Local Pharmacy Price & Health Wallet
   ========================================================================== */

(function () {
  'use strict';

  const EDITION = (window.AURACARE_EDITION || 'GLOBAL').toUpperCase();
  const STORAGE_KEY = 'auracare_global_state_v2';
  const LEGACY_KEYS = ['auracare_aus_state_v1', 'auracare_usa_state_v1'];
  const DATA = window.AURACARE_DATA;
  const I18N = window.AURACARE_I18N;

  let state = loadState();
  let currentView = 'today';
  let viewHistory = [];
  let medSearchQuery = '';

  function navigateView(nextView, isBack = false) {
    if (nextView && nextView !== currentView) {
      if (!isBack) {
        viewHistory.push(currentView);
        if (viewHistory.length > 20) viewHistory.shift();
        try { window.history.pushState({ auraView: nextView }, ''); } catch (_) {}
      }
      currentView = nextView;
      render();
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }
  let scannerDraft = null;
  let scannerPhotoDataUrl = '';
  let scannerRawTextCache = '';
  let healthChartType = 'bp';
  let firedAlarmsToday = new Set();
  let firedAlarmsDate = todayStr();

  // =========================================================================
  // STATE PERSISTENCE, LOCAL DATES & IMAGE COMPRESSION
  // =========================================================================
  function todayStr() {
    return DATA.localDateStr ? DATA.localDateStr(0) : new Date().toISOString().slice(0, 10);
  }

  function loadState() {
    try {
      const keysToCheck = [STORAGE_KEY, ...LEGACY_KEYS];
      for (const k of keysToCheck) {
        const raw = localStorage.getItem(k);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && parsed.profiles && parsed.medications && parsed.settings) {
            // Migrate legacy defaults smoothly
            if (!Array.isArray(parsed.settings.customPharmacies)) parsed.settings.customPharmacies = [];
            if (typeof parsed.settings.onboardingDone === 'undefined') parsed.settings.onboardingDone = true;
            if (k !== STORAGE_KEY) {
              try { localStorage.setItem(STORAGE_KEY, JSON.stringify(parsed)); } catch (_) {}
            }
            return parsed;
          }
        }
      }
    } catch (e) {
      console.warn('AuraCare state reset:', e);
    }
    return DATA.createStarterState(EDITION);
  }

  function saveState(skipCloud = false) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      if (!skipCloud) {
        window.AuraCareCloud?.schedulePush?.();
      }
    } catch (e) {
      toast('Storage limit reached. Try removing large photos.');
    }
  }

  function t(key) {
    return I18N.t(key, state.settings.lang);
  }

  function getRegion() {
    const base = DATA.REGIONS[state.settings.region] || DATA.REGIONS.GLOBAL;
    const s = state.settings;
    return {
      ...base,
      name: (s.customCountry || '').trim() || base.name,
      symbol: (s.customCurrency || '').trim() || base.symbol,
      emergency: (s.customEmergency || '').trim() || base.emergency,
      poison: (s.customPoison || '').trim() || base.poison,
      weightUnit: s.unitWeight || base.weightUnit || 'kg',
      glucoseUnit: s.unitGlucose || base.glucoseUnit || 'mmol/L',
      tempUnit: s.unitTemp || base.tempUnit || '°C'
    };
  }

  function getUnits() {
    const r = getRegion();
    return { weight: r.weightUnit, glucose: r.glucoseUnit, temp: r.tempUnit };
  }

  function getLocationQuery() {
    const city = (state.settings.city || '').trim();
    const reg = getRegion();
    if (city) return `${city}${reg.code !== 'GLOBAL' ? ', ' + reg.name : ''}`;
    return reg.code !== 'GLOBAL' ? reg.name : '';
  }

  function getLocalPharmacies(isPet = false) {
    const reg = getRegion();
    const baseList = isPet && reg.petPharmacies ? reg.petPharmacies : (reg.pharmacies || []);
    const customList = (state.settings.customPharmacies || []).filter((p) => p && p.name && p.searchUrl);
    const loc = getLocationQuery();
    const localSearchQuery = isPet
      ? `pet pharmacy price ${loc ? loc + ' ' : ''}`
      : `pharmacy price ${loc ? loc + ' ' : ''}`;
    const googleLocal = {
      name: loc ? `🔍 Search ${loc.split(',')[0]}` : '🔍 Google Local Price',
      searchUrl: `https://www.google.com/search?q=${encodeURIComponent(localSearchQuery).replace(/%20/g, '+')}+`
    };
    return [...customList, ...baseList, googleLocal];
  }

  function isCallablePhone(val) {
    const digits = String(val || '').replace(/[^\d+]/g, '');
    return digits.replace(/\+/g, '').length >= 3;
  }

  function formatMoney(val) {
    const num = Number(val) || 0;
    const reg = getRegion();
    if (reg.code === 'IR' || reg.code === 'JP') {
      return `${reg.symbol}${Math.round(num).toLocaleString()}`;
    }
    return `${reg.symbol}${num.toFixed(2)}`;
  }

  function uid(prefix) {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  }

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function compressImageFile(file, maxSide = 900, quality = 0.72) {
    return new Promise((resolve) => {
      try {
        const reader = new FileReader();
        reader.onload = () => {
          const img = new Image();
          img.onload = () => {
            try {
              const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
              const w = Math.max(1, Math.round(img.width * scale));
              const h = Math.max(1, Math.round(img.height * scale));
              const canvas = document.createElement('canvas');
              canvas.width = w;
              canvas.height = h;
              const ctx = canvas.getContext('2d');
              ctx.drawImage(img, 0, 0, w, h);
              resolve(canvas.toDataURL('image/jpeg', quality));
            } catch (_) {
              resolve(reader.result);
            }
          };
          img.onerror = () => resolve(reader.result);
          img.src = reader.result;
        };
        reader.onerror = () => resolve('');
        reader.readAsDataURL(file);
      } catch (_) {
        resolve('');
      }
    });
  }

  function getProfile(id) {
    return state.profiles.find((p) => p.id === id) || null;
  }

  function getFilteredMeds() {
    if (state.activeProfileId === 'all') return state.medications;
    return state.medications.filter((m) => m.profileId === state.activeProfileId);
  }

  function getFilteredVaccines() {
    if (state.activeProfileId === 'all') return state.vaccines;
    return state.vaccines.filter((v) => v.profileId === state.activeProfileId);
  }

  function getFilteredVitals() {
    if (state.activeProfileId === 'all') return state.vitals;
    return state.vitals.filter((v) => v.profileId === state.activeProfileId);
  }

  function calcDaysRemaining(med) {
    const stock = Math.max(0, Number(med.stock) || 0);
    const qty = Math.max(0.25, Number(med.qtyPerDose) || 1);
    const timesCount = Math.max(1, (med.times || ['08:00']).length);
    if (med.frequency === 'monthly') return Math.floor((stock / (qty * timesCount)) * 30);
    if (med.frequency === 'weekly') return Math.floor((stock / (qty * timesCount)) * 7);
    const dosesPerDay = timesCount * qty;
    return Math.floor(stock / dosesPerDay);
  }

  function isMedScheduledToday(med) {
    const now = new Date();
    const freq = med.frequency || 'daily';
    if (freq === 'monthly') {
      const dom = Number(med.dayOfMonth) || 15;
      return now.getDate() === dom;
    }
    if (freq === 'weekly') {
      const days = Array.isArray(med.days) && med.days.length ? med.days : [1];
      return days.includes(now.getDay());
    }
    if (Array.isArray(med.days) && med.days.length && med.days.length < 7) {
      return med.days.includes(now.getDay());
    }
    return true;
  }

  function calcStreakDays() {
    let streak = 0;
    const logs = state.doseLogs || {};
    const keys = Object.keys(logs);
    for (let offset = 0; offset < 60; offset++) {
      const d = DATA.localDateStr(-offset);
      const hasTaken = keys.some((k) => k.startsWith(d + '_') && logs[k]?.status === 'taken');
      if (hasTaken) streak++;
      else if (offset > 0) break;
    }
    return streak;
  }

  function daysUntil(dateStr) {
    if (!dateStr) return null;
    const target = new Date(dateStr + 'T00:00:00');
    const now = new Date();
    now.setHours(0, 0, 0, 0);
    return Math.round((target - now) / 86400000);
  }

  function normalizeIngredient(str) {
    return String(str || '').trim().toLowerCase();
  }

  function minutesSinceHHMM(timeStr) {
    const [hh, mm] = String(timeStr || '00:00').split(':').map((n) => parseInt(n, 10) || 0);
    const now = new Date();
    return (now.getHours() * 60 + now.getMinutes()) - (hh * 60 + mm);
  }

  // =========================================================================
  // SAFETY ENGINE: GENERIC GUARD, DRUG INTERACTIONS, PET TOXICITY & REVIEW TIP
  // =========================================================================
  function analyzeSafety(medsList, specificProfileId = null) {
    const alerts = [];
    const byProfile = {};
    medsList.forEach((m) => {
      if (!byProfile[m.profileId]) byProfile[m.profileId] = [];
      byProfile[m.profileId].push(m);
    });

    Object.entries(byProfile).forEach(([pid, pMeds]) => {
      if (specificProfileId && pid !== specificProfileId) return;
      const profile = getProfile(pid);
      if (!profile) return;

      // 1. Duplicate Active Ingredient (Generic Brand Confusion Guard)
      const ingMap = {};
      pMeds.forEach((m) => {
        const key = normalizeIngredient(m.activeIngredient);
        if (!key) return;
        if (!ingMap[key]) ingMap[key] = [];
        ingMap[key].push(m);
      });
      Object.entries(ingMap).forEach(([, list]) => {
        if (list.length > 1) {
          alerts.push({
            severity: 'danger',
            kind: 'duplicate',
            profileId: pid,
            title: `${t('duplicateGuardTitle')} (${profile.name})`,
            detail: `${list.map((x) => x.name).join(' + ')} share active ingredient "${list[0].activeIngredient}". Avoid accidental double-dosing.`
          });
        }
      });

      // 2. Pet Toxicity Check
      if (profile.type === 'pet') {
        const species = (profile.species || 'dog').toLowerCase();
        pMeds.forEach((m) => {
          const dbMatch = DATA.DRUG_DB.find(
            (d) => normalizeIngredient(d.active) === normalizeIngredient(m.activeIngredient)
          );
          if (dbMatch && dbMatch.petToxic && dbMatch.petToxic.includes(species)) {
            alerts.push({
              severity: 'danger',
              kind: 'pet_toxic',
              profileId: pid,
              title: `${t('petToxicTitle')} (${profile.name})`,
              detail: `${m.name} (${m.activeIngredient}) can be severely toxic to ${species}s. Contact your vet immediately.`
            });
          }
        });
      }

      // 3. Drug-Drug Interactions
      const activeSet = pMeds.map((m) => normalizeIngredient(m.activeIngredient));
      DATA.INTERACTIONS.forEach((ix) => {
        const a = normalizeIngredient(ix.pair[0]);
        const b = normalizeIngredient(ix.pair[1]);
        if (activeSet.includes(a) && activeSet.includes(b)) {
          const isFa = state.settings.lang === 'fa';
          alerts.push({
            severity: ix.severity === 'high' ? 'danger' : 'warn',
            kind: 'interaction',
            profileId: pid,
            title: `${isFa ? ix.titleFa : ix.title} (${profile.name})`,
            detail: isFa ? ix.detailFa : ix.detail
          });
        }
      });

      // 4. Polypharmacy Review Tip (Localized per country!)
      if (profile.type !== 'pet' && pMeds.length >= 5) {
        const reg = getRegion();
        alerts.push({
          severity: 'info',
          kind: 'hmr',
          profileId: pid,
          title: `${reg.reviewTipTitle || t('hmrTitle')} (${profile.name})`,
          detail: reg.reviewTipDesc || t('hmrDesc')
        });
      }
    });

    return alerts;
  }

  function checkCandidateSafety(candidate, profileId) {
    const existing = state.medications.filter((m) => m.profileId === profileId);
    const virtualMed = { ...candidate, id: '__candidate__', profileId };
    return analyzeSafety([...existing, virtualMed], profileId).filter((a) => a.kind !== 'hmr');
  }

  // =========================================================================
  // AUDIO CHIME, BROWSER NOTIFICATIONS & VOICE READ-ALOUD
  // =========================================================================
  function playGentleChime() {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const notes = [523.25, 659.25, 783.99];
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.001, ctx.currentTime + idx * 0.16);
        gain.gain.exponentialRampToValueAtTime(0.14, ctx.currentTime + idx * 0.16 + 0.04);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + idx * 0.16 + 0.45);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(ctx.currentTime + idx * 0.16);
        osc.stop(ctx.currentTime + idx * 0.16 + 0.48);
      });
    } catch (_) {}
  }

  function speakText(text) {
    if (!('speechSynthesis' in window)) {
      toast('Voice speech not supported in this browser.');
      return;
    }
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    const reg = getRegion();
    utter.lang = state.settings.lang === 'en' ? (reg.speechLocale || 'en-US') : (I18N.SPEECH_LOCALES[state.settings.lang] || 'en-US');
    utter.rate = state.settings.seniorMode ? 0.86 : 0.98;
    window.speechSynthesis.speak(utter);
    toast('🔊 ' + text.slice(0, 68) + (text.length > 68 ? '...' : ''));
  }

  async function requestNotificationPermission() {
    if (!('Notification' in window)) {
      toast('Browser notifications not supported here.');
      return;
    }
    const perm = await Notification.requestPermission();
    state.settings.notificationsEnabled = perm === 'granted';
    saveState();
    if (perm === 'granted') {
      playGentleChime();
      new Notification('AuraCare Alarms Enabled', {
        body: 'You will receive gentle reminders when doses are due.',
        icon: './icon.svg'
      });
      toast('Medication alarms enabled!');
    } else {
      toast('Notification permission was not granted.');
    }
    render();
  }

  function triggerTestAlarm() {
    playGentleChime();
    const doses = buildTodayDoses();
    const sample = doses.find((d) => !d.log) || doses[0] || null;
    const isFa = state.settings.lang === 'fa';
    let msg;
    if (sample) {
      msg = isFa
        ? `یادآور دارو: زمان مصرف ${sample.med.name} ${sample.med.dosage} برای ${sample.profile ? sample.profile.name : ''} است.`
        : `Medication Reminder: Time for ${sample.profile ? sample.profile.name + ' to take ' : ''}${sample.med.name} ${sample.med.dosage} (${sample.med.qtyPerDose} ${sample.med.unit}).`;
    } else {
      msg = isFa
        ? 'تست آلارم AuraCare با موفقیت انجام شد. یادآورهای دارو آماده هستند.'
        : 'AuraCare reminder test complete. Your medication alarms are ready.';
    }
    if ('Notification' in window && Notification.permission === 'granted') {
      new Notification('AuraCare Reminder', { body: msg, icon: './icon.svg' });
    }
    speakText(msg);
  }

  function speakTodaySummary() {
    const doses = buildTodayDoses().filter((d) => !d.log);
    const isFa = state.settings.lang === 'fa';
    if (!doses.length) {
      speakText(isFa ? 'عالیه! تمام داروهای امروز شما مصرف شده‌اند.' : 'Great job! All scheduled doses for today are complete.');
      return;
    }
    const summary = doses.slice(0, 5).map((d) => `${d.time} ${d.med.name} ${d.med.dosage}`).join('. ');
    speakText(isFa ? `داروهای باقی‌مانده امروز: ${summary}` : `Remaining doses today: ${summary}`);
  }

  function checkScheduledAlarms() {
    const today = todayStr();
    if (today !== firedAlarmsDate) {
      firedAlarmsToday.clear();
      firedAlarmsDate = today;
    }
    const now = new Date();
    const hhmm = now.toTimeString().slice(0, 5);
    state.medications.forEach((m) => {
      if (!isMedScheduledToday(m)) return;
      (m.times || []).forEach((time) => {
        const key = `${today}_${m.id}_${time}`;
        if (time === hhmm && !state.doseLogs[key] && !firedAlarmsToday.has(key)) {
          firedAlarmsToday.add(key);
          const profile = getProfile(m.profileId);
          const body = `${profile ? profile.name + ': ' : ''}${m.name} (${m.dosage}) — ${m.qtyPerDose} ${m.unit}`;
          playGentleChime();
          toast('⏰ ' + body);
          if (state.settings.seniorMode) speakText(body);
          if ('Notification' in window && Notification.permission === 'granted') {
            new Notification('AuraCare Dose Due', { body, icon: './icon.svg' });
          }
        }
      });
    });
  }

  // =========================================================================
  // GPS LOCATION AUTO-DETECT (OpenStreetMap Nominatim — Free, Zero API Key)
  // =========================================================================
  function detectUserLocation(onDone) {
    if (!('geolocation' in navigator)) {
      toast('Location services not available in this browser.');
      return;
    }
    toast('📍 Detecting your city & country...');
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const { latitude, longitude } = pos.coords;
          const res = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=json&lat=${encodeURIComponent(latitude)}&lon=${encodeURIComponent(longitude)}&zoom=10&addressdetails=1`,
            { headers: { Accept: 'application/json' } }
          );
          const data = await res.json();
          const addr = data?.address || {};
          const cc = String(addr.country_code || '').toUpperCase();
          const mappedCode = cc === 'GB' ? 'UK' : (DATA.REGIONS[cc] ? cc : 'GLOBAL');
          const city = addr.city || addr.town || addr.suburb || addr.state || '';

          state.settings.region = mappedCode;
          state.settings.city = city;
          if (mappedCode === 'GLOBAL' && addr.country) {
            state.settings.customCountry = addr.country;
          } else {
            state.settings.customCountry = '';
          }
          saveState();
          toast(`📍 Location set: ${city ? city + ', ' : ''}${getRegion().name}`);
          render();
          if (typeof onDone === 'function') onDone();
        } catch (_) {
          toast('Could not resolve city name. Please pick your country manually.');
        }
      },
      () => {
        toast('Location permission denied. You can choose your country & city manually.');
      },
      { timeout: 10000 }
    );
  }

  // =========================================================================
  // TOAST & MODAL INFRASTRUCTURE
  // =========================================================================
  function toast(message) {
    const stack = document.getElementById('toastStack');
    if (!stack) return;
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = message;
    stack.appendChild(el);
    setTimeout(() => el.remove(), 3400);
  }

  function openModal(title, bodyHtml) {
    const backdrop = document.getElementById('modalBackdrop');
    const content = document.getElementById('modalContent');
    content.innerHTML = `
      <div class="modal-head">
        <div class="modal-title">${title}</div>
        <button type="button" class="icon-close" id="btnCloseModal" aria-label="Close">✕</button>
      </div>
      ${bodyHtml}
    `;
    backdrop.classList.add('open');
    document.getElementById('btnCloseModal').onclick = closeModal;
    I18N.translateDOM(state.settings.lang);
  }

  function closeModal() {
    document.getElementById('modalBackdrop').classList.remove('open');
  }

  // =========================================================================
  // THEME, LANGUAGE & NAVIGATION SHELL
  // =========================================================================
  const THEME_PRESETS = {
    'teal-light': { dark: false, accent: '#0d9488', bg: '' },
    'midnight-dark': { dark: true, accent: '#14b8a6', bg: '' },
    'ocean-light': { dark: false, accent: '#2563eb', bg: '' },
    'warm-senior': { dark: false, accent: '#047857', bg: '#fcfaf5' },
    'amethyst-dark': { dark: true, accent: '#8b5cf6', bg: '' }
  };
  const SCALE_LABELS = { 1: 'Extra Small', 2: 'Small', 3: 'Normal', 4: 'Large', 5: 'Extra Large' };
  const LANG_SHORT = Object.fromEntries((I18N.LANG_META || []).map((l) => [l.code, l.short]));
  const VIP_CODE_SECRET = 'ehsunny';
  const STRIPE_LINKS = {
    yearly: 'https://buy.stripe.com/6oU7sN63O22x40mcCMes00h',   // $12 USD / year
    lifetime: 'https://buy.stripe.com/14AfZj77SgXr0Oa8mwes00g'  // $25 USD Lifetime
  };
  let deferredInstallPrompt = null;

  function getStripeCheckoutUrl(cycle) {
    const base = cycle === 'lifetime' ? STRIPE_LINKS.lifetime : STRIPE_LINKS.yearly;
    const email = (window.AuraCareCloud?.getInfo?.().email || state.settings.accountEmail || '').trim();
    return email ? `${base}?prefilled_email=${encodeURIComponent(email)}` : base;
  }

  function applyEnvironment() {
    const lang = state.settings.lang || 'en';
    const isRtl = I18N.RTL_LANGS.includes(lang);
    document.documentElement.lang = lang;
    document.documentElement.dir = isRtl ? 'rtl' : 'ltr';

    // 5-level UI scale
    const scale = Number(state.settings.uiScale) || (state.settings.seniorMode ? 4 : 3);
    [1, 2, 3, 4, 5].forEach((n) => document.documentElement.classList.toggle(`ui-scale-${n}`, n === scale));

    const preset = THEME_PRESETS[state.settings.themePreset] || null;
    const isDark = state.settings.theme === 'dark';
    document.body.classList.toggle('dark-mode', isDark);
    document.body.classList.toggle('senior-mode', !!state.settings.seniorMode);
    document.body.classList.toggle('mobile-preview-mode', !!state.settings.mobilePreview);
    document.body.classList.toggle('force-desktop-mode', !!state.settings.forceDesktop);

    const accent = state.settings.customAccent || (preset ? preset.accent : (isDark ? '#14b8a6' : '#0d9488'));
    document.documentElement.style.setProperty('--accent', accent);
    document.documentElement.style.setProperty('--accent-hover', accent);
    if (preset && preset.bg && !isDark) {
      document.documentElement.style.setProperty('--bg', preset.bg);
    } else {
      document.documentElement.style.removeProperty('--bg');
    }

    // Location Pill
    const reg = getRegion();
    const locFlag = document.getElementById('locationFlag');
    const locLbl = document.getElementById('locationLabel');
    if (locFlag) locFlag.textContent = reg.flag || '🌍';
    if (locLbl) {
      const city = (state.settings.city || '').trim();
      locLbl.textContent = city ? city.slice(0, 14) : (reg.code === 'GLOBAL' ? reg.name.split(' ')[0] : reg.code);
    }

    // Unified Display & Language Popover state
    const dispLbl = document.getElementById('displayTriggerLabel');
    if (dispLbl) dispLbl.textContent = `${LANG_SHORT[lang] || lang.toUpperCase()}`;
    const langSel = document.getElementById('langSelectMenu');
    if (langSel) langSel.value = lang;

    const scaleLbl = document.getElementById('scaleLevelLabel');
    if (scaleLbl) scaleLbl.textContent = SCALE_LABELS[scale] || 'Normal';
    document.querySelectorAll('#scaleStepsRow .scale-step-btn').forEach((b) => {
      b.classList.toggle('active', Number(b.dataset.scale) === scale);
    });

    const popSeniorBadge = document.getElementById('popSeniorBadge');
    if (popSeniorBadge) {
      popSeniorBadge.textContent = state.settings.seniorMode ? 'ON' : 'OFF';
      popSeniorBadge.className = `pill-chip ${state.settings.seniorMode ? 'success' : ''}`;
    }

    const darkSwitch = document.getElementById('btnQuickDarkSwitch');
    if (darkSwitch) darkSwitch.textContent = isDark ? '☀️ Light' : '🌙 Dark';
    const picker = document.getElementById('customAccentPicker');
    if (picker) picker.value = accent;
    document.querySelectorAll('#themePresetRow .preset-swatch').forEach((s) => {
      s.classList.toggle('active', s.dataset.preset === (state.settings.themePreset || (isDark ? 'midnight-dark' : 'teal-light')));
    });

    const accLbl = document.getElementById('accountTopLabel');
    if (accLbl && !window.AuraCareCloud?.getInfo?.().signedIn) {
      const email = (state.settings.accountEmail || '').trim();
      accLbl.textContent = email ? email.split('@')[0].slice(0, 10) : (lang === 'fa' ? 'سینک' : 'Sync');
    }
    window.AuraCareCloud?.updateSyncBadgeUI?.();

    document.getElementById('btnSeniorToggle')?.classList.toggle('active', !!state.settings.seniorMode);
    document.getElementById('btnDarkToggle')?.classList.toggle('active', isDark);

    const bTitle = document.querySelector('.brand-title');
    if (bTitle) bTitle.textContent = 'AuraCare';
    const bSub = document.querySelector('.brand-sub');
    if (bSub && state.settings.lang === 'en') bSub.textContent = reg.brandSub || t('appTagline');
    document.title = `AuraCare — Global Family, Senior & Pet Health Wallet`;

    document.querySelectorAll('[data-i18n]').forEach((el) => {
      if (el.classList.contains('brand-sub') && state.settings.lang === 'en') return;
      el.textContent = t(el.dataset.i18n);
    });

    const proLabel = document.getElementById('proPillLabel');
    if (proLabel) {
      const vip = !!state.settings.vipActive;
      proLabel.textContent = vip
        ? `👑 VIP Pro Unlimited`
        : state.settings.isPro
          ? `✨ ${t('proActiveBadge')} (${state.settings.trialDaysLeft}d)`
          : `✨ ${t('upgradePro')}`;
    }
  }

  function renderNav() {
    const lowStock = getFilteredMeds().filter((m) => calcDaysRemaining(m) <= (m.lowStockDays || 7)).length;
    const safetyCount = analyzeSafety(getFilteredMeds()).filter((a) => a.severity !== 'info').length;

    const items = [
      { id: 'today', icon: '☀️', label: t('navToday'), badge: 0 },
      { id: 'ai', icon: '✨', label: t('navAI'), badge: 0, isAI: true },
      { id: 'meds', icon: '💊', label: t('navMeds'), badge: safetyCount },
      { id: 'scanner', icon: '📷', label: t('navScanner'), badge: 0 },
      { id: 'refills', icon: '🏷️', label: t('navRefills'), badge: lowStock },
      { id: 'health', icon: '🩺', label: t('navHealth'), badge: 0 },
      { id: 'emergency', icon: '🆘', label: t('navEmergency'), badge: 0 },
      { id: 'settings', icon: '⚙️', label: t('navSettings'), badge: 0 },
      { id: 'feedback', icon: '⭐', label: t('navFeedback'), badge: 0 }
    ];

    const sidebarNav = document.getElementById('sidebarNav');
    sidebarNav.innerHTML = items
      .map(
        (it) => `
        <button type="button" class="nav-btn ${currentView === it.id ? 'active' : ''}" data-view="${it.id}">
          <span class="nav-icon">${it.icon}</span>
          <span>${esc(it.label)}</span>
          ${it.badge > 0 ? `<span class="nav-badge">${it.badge}</span>` : ''}
        </button>`
      )
      .join('');

    sidebarNav.querySelectorAll('.nav-btn').forEach((btn) => {
      btn.onclick = () => {
        if (btn.dataset.view === 'ai') {
          window.AuraCareAI?.open();
          return;
        }
        if (btn.dataset.view === 'feedback') {
          openFeedbackModal();
          return;
        }
        navigateView(btn.dataset.view);
      };
    });

    // Clean 5-Tab Mobile Bottom Nav (Includes Scan 📷! SOS & Settings sit cleanly in topbar)
    const mobileItems = [
      items.find((x) => x.id === 'today'),
      items.find((x) => x.id === 'meds'),
      items.find((x) => x.id === 'scanner'),
      items.find((x) => x.id === 'refills'),
      items.find((x) => x.id === 'health')
    ].filter(Boolean);

    const mobileNav = document.getElementById('mobileNav');
    mobileNav.innerHTML = mobileItems
      .map(
        (it) => `
        <button type="button" class="mobile-nav-btn ${currentView === it.id ? 'active' : ''}" data-view="${it.id}">
          <span>${it.icon}</span>
          <span>${esc(it.label)}</span>
        </button>`
      )
      .join('');
    mobileNav.querySelectorAll('.mobile-nav-btn').forEach((btn) => {
      btn.onclick = () => {
        navigateView(btn.dataset.view);
      };
    });
  }

  function renderProfileStrip() {
    const strip = document.getElementById('profileStrip');
    const typeLabel = (type) => {
      if (type === 'senior') return t('profileTypeSenior');
      if (type === 'child') return t('profileTypeChild');
      if (type === 'pet') return t('profileTypePet');
      return t('profileTypeAdult');
    };

    const showAllChip = state.profiles.length > 1;
    const chips = [
      ...(showAllChip ? [`<button type="button" class="profile-chip ${state.activeProfileId === 'all' ? 'active' : ''}" data-pid="all">
        <span>🏠</span><span>${esc(t('allHousehold'))}</span>
      </button>`] : []),
      ...state.profiles.map(
        (p) => `
        <button type="button" class="profile-chip ${state.activeProfileId === p.id ? 'active' : ''}" data-pid="${p.id}">
          <span>${esc(p.avatar || '👤')}</span>
          <span>${esc(p.name)}</span>
          <span class="p-tag">· ${esc(typeLabel(p.type))}</span>
        </button>`
      ),
      `<button type="button" class="profile-chip" id="btnAddProfileChip">
        <span>＋</span><span>${esc(t('addProfile'))}</span>
      </button>`
    ];

    strip.innerHTML = chips.join('');
    strip.querySelectorAll('[data-pid]').forEach((btn) => {
      btn.onclick = () => {
        state.activeProfileId = btn.dataset.pid;
        saveState();
        render();
      };
    });
    document.getElementById('btnAddProfileChip').onclick = () => openProfileModal();
  }

  // =========================================================================
  // VIEW 1: TODAY TIMELINE & ADHERENCE DASHBOARD
  // =========================================================================
  function getPeriodKey(timeStr) {
    const h = parseInt((timeStr || '08:00').split(':')[0], 10);
    if (h < 12) return 'morning';
    if (h < 17) return 'midday';
    if (h < 21) return 'evening';
    return 'bedtime';
  }

  function foodLabel(rule) {
    if (rule === 'with_food') return '🍽️ ' + t('withFood');
    if (rule === 'before_food') return '⏱️ ' + t('beforeFood');
    if (rule === 'empty_stomach') return '💧 ' + t('emptyStomach');
    return t('anyTime');
  }

  function buildTodayDoses() {
    const today = todayStr();
    const nowHHMM = new Date().toTimeString().slice(0, 5);
    const meds = getFilteredMeds();
    const doses = [];

    meds.forEach((m) => {
      if (!isMedScheduledToday(m)) return;
      (m.times || ['08:00']).forEach((time) => {
        const key = `${today}_${m.id}_${time}`;
        const log = state.doseLogs[key] || null;
        const profile = getProfile(m.profileId);
        const overdue = !log && time < nowHHMM;
        doses.push({
          key,
          med: m,
          profile,
          time,
          period: getPeriodKey(time),
          log,
          overdue
        });
      });
    });

    doses.sort((a, b) => a.time.localeCompare(b.time));
    return doses;
  }

  function renderTodayView(root) {
    const doses = buildTodayDoses();
    const takenCount = doses.filter((d) => d.log && d.log.status === 'taken').length;
    const pct = doses.length ? Math.round((takenCount / doses.length) * 100) : 100;
    const meds = getFilteredMeds();
    const lowStockMeds = meds.filter((m) => calcDaysRemaining(m) <= (m.lowStockDays || 7));
    const safetyAlerts = analyzeSafety(meds);
    const streak = calcStreakDays();
    const dueVaccines = getFilteredVaccines().filter((v) => {
      const d = daysUntil(v.nextDue);
      return d !== null && d <= 45;
    });

    // Respect each Senior's carerAlertMinutes grace period!
    const overdueSeniorDoses = doses.filter((d) => {
      if (!d.overdue || !d.med.critical || !d.profile || d.profile.type !== 'senior') return false;
      const grace = Number(d.profile.carerAlertMinutes) || 60;
      return minutesSinceHHMM(d.time) >= grace;
    });

    // Non-daily meds scheduled on another day (so users still know Milo's monthly chew exists!)
    const nonTodayScheduled = meds.filter((m) => !isMedScheduledToday(m));

    const activeProfile = state.activeProfileId !== 'all' ? getProfile(state.activeProfileId) : null;
    const reg = getRegion();
    const todayFormatted = new Date().toLocaleDateString(
      state.settings.lang === 'fa' ? 'fa-IR' : (reg.dateLocale || 'en-GB'),
      { weekday: 'long', month: 'short', day: 'numeric' }
    );

    const periods = [
      { key: 'morning', icon: '☀️', label: t('morning') },
      { key: 'midday', icon: '🌤️', label: t('midday') },
      { key: 'evening', icon: '🌆', label: t('evening') },
      { key: 'bedtime', icon: '🌙', label: t('bedtime') }
    ];

    root.innerHTML = `
      ${!state.settings.onboardingDone ? `
        <div class="welcome-banner">
          <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:0.75rem; flex-wrap:wrap">
            <div>
              <div style="font-weight:800; font-size:1.05rem">👋 Welcome to AuraCare Global (${esc(reg.flag)} ${esc(reg.name)})</div>
              <div class="card-sub" style="color:var(--text-secondary)">How would you like to start? You can change anytime in Settings.</div>
            </div>
            <button type="button" class="btn btn-sm btn-ghost" id="btnDismissWelcome">✕ Keep Demo</button>
          </div>
          <div class="btn-row">
            <button type="button" class="btn btn-sm btn-primary" id="btnStartClean">👤 Just Me (Clean Start)</button>
            <button type="button" class="btn btn-sm" id="btnStartSenior">👵 Senior Simple Mode</button>
            <button type="button" class="btn btn-sm" id="btnStartLocation">📍 Set My Country &amp; City</button>
          </div>
        </div>
      ` : ''}

      <div class="page-header">
        <div>
          <div style="display:flex; align-items:center; gap:0.6rem; flex-wrap:wrap">
            <h1 class="page-title">${activeProfile ? `${esc(activeProfile.avatar)} ${esc(activeProfile.name)}` : esc(t('navToday'))}</h1>
            ${streak > 0 ? `<span class="streak-pill">🔥 ${streak}d streak</span>` : ''}
          </div>
          <p class="page-sub">${esc(todayFormatted)} · ${activeProfile ? esc(activeProfile.notes || reg.name) : `${esc(reg.flag)} ${esc(getLocationQuery() || reg.name)}`}</p>
        </div>
        <div class="btn-row">
          ${state.settings.seniorMode ? `<button type="button" class="btn btn-primary" id="btnQuickLogVital">🩺 Log BP / Sugar</button>` : ''}
          <button type="button" class="btn btn-sm" id="btnEnableAlarms">
            🔔 ${state.settings.notificationsEnabled ? esc(t('alertsOn')) : esc(t('enableAlerts'))}
          </button>
          <button type="button" class="btn btn-sm senior-hide" id="btnTestAlarm">🔊 ${esc(t('testAlarm'))}</button>
          <button type="button" class="btn btn-sm senior-hide" id="btnGotoScanner">📷 ${esc(t('scanScript'))}</button>
          ${activeProfile ? `<button type="button" class="btn btn-sm" id="btnEditCurrentProfile">✏️ ${esc(t('edit'))}</button>` : ''}
        </div>
      </div>

      <!-- KPI Bento Strip -->
      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-label"><span>${esc(t('todayProgress'))}</span><span>${pct}%</span></div>
          <div class="kpi-value">${takenCount}/${doses.length}</div>
          <div class="progress-bar"><div class="progress-fill" style="width:${pct}%"></div></div>
          <div class="kpi-meta">${esc(t('dosesTaken'))}</div>
        </div>
        <div class="kpi-card" style="cursor:pointer" data-jump="refills">
          <div class="kpi-label"><span>${esc(t('lowStockCount'))}</span><span>📦</span></div>
          <div class="kpi-value" style="color:${lowStockMeds.length ? 'var(--amber)' : 'var(--success)'}">${lowStockMeds.length}</div>
          <div class="kpi-meta">${lowStockMeds.length ? esc(lowStockMeds[0].name) : esc(t('allStocked'))}</div>
        </div>
        <div class="kpi-card" style="cursor:pointer" data-jump="meds">
          <div class="kpi-label"><span>${esc(t('interactionsCount'))}</span><span>🛡️</span></div>
          <div class="kpi-value" style="color:${safetyAlerts.some((a) => a.severity === 'danger') ? 'var(--danger)' : 'var(--success)'}">${safetyAlerts.length}</div>
          <div class="kpi-meta">${esc(t('genericPetGuard'))}</div>
        </div>
        <div class="kpi-card" style="cursor:pointer" data-jump="health">
          <div class="kpi-label"><span>${esc(t('upcomingVaccines'))}</span><span>💉</span></div>
          <div class="kpi-value" style="color:${dueVaccines.length ? 'var(--blue)' : 'var(--text)'}">${dueVaccines.length}</div>
          <div class="kpi-meta">${dueVaccines.length ? esc(dueVaccines[0].name) : esc(t('upToDate'))}</div>
        </div>
      </div>

      ${overdueSeniorDoses.length ? `
        <div class="alert-banner danger">
          <div>
            <div class="alert-title">🚨 ${esc(t('carerAlertBanner'))} (${overdueSeniorDoses.length})</div>
            <div class="alert-desc">${esc(t('carerAlertDesc'))} (${esc(overdueSeniorDoses.map((d) => `${d.profile.name}: ${d.med.name} @ ${d.time}`).join(' · '))})</div>
          </div>
          <button type="button" class="btn btn-sm btn-danger" id="btnNotifyCarer">📲 ${esc(t('notifyCarer'))}</button>
        </div>
      ` : ''}

      ${safetyAlerts.map((a) => `
        <div class="alert-banner ${a.severity}">
          <div>
            <div class="alert-title">${a.severity === 'danger' ? '⚠️' : a.severity === 'warn' ? '⚡' : '💡'} ${esc(a.title)}</div>
            <div class="alert-desc">${esc(a.detail)}</div>
          </div>
        </div>
      `).join('')}

      ${doses.length === 0 ? `
        <div class="card" style="text-align:center; padding: 2.2rem 1rem;">
          <p class="card-sub">${esc(t('noDosesToday'))}</p>
          <div class="btn-row" style="justify-content:center; margin-top:1rem;">
            <button type="button" class="btn btn-primary" id="btnEmptyAddMed">+ ${esc(t('addMed'))}</button>
            <button type="button" class="btn" id="btnEmptyScan">📷 ${esc(t('scanScript'))}</button>
          </div>
        </div>
      ` : periods.map((p) => {
        const items = doses.filter((d) => d.period === p.key);
        if (!items.length) return '';
        const pendingItems = items.filter((d) => !d.log);
        return `
          <section class="period-section">
            <div style="display:flex; align-items:center; justify-content:space-between; gap:0.5rem">
              <div class="period-label"><span>${p.icon}</span><span>${esc(p.label)}</span></div>
              ${pendingItems.length >= 2 ? `<button type="button" class="btn btn-sm btn-ghost" data-take-period="${p.key}">✓ Take All ${esc(p.label)} (${pendingItems.length})</button>` : ''}
            </div>
            ${items.map((d) => {
              const status = d.log ? d.log.status : 'pending';
              const isTaken = status === 'taken';
              const isSkipped = status === 'skipped';
              const daysLeft = calcDaysRemaining(d.med);
              const isLow = daysLeft <= (d.med.lowStockDays || 7);
              return `
                <div class="dose-card ${isTaken ? 'is-taken' : ''} ${d.overdue ? 'is-overdue' : ''}">
                  <div class="dose-left">
                    ${d.med.photo ? `<img src="${d.med.photo}" class="dose-thumb" alt="" />` : `<div class="dose-time-box">${esc(d.time)}</div>`}
                    <div>
                      <div class="dose-title">
                        <span class="pill-dot" style="background:${esc(d.med.pillColor || '#ffffff')}"></span>
                        <span>${esc(d.med.name)}</span>
                        <span class="pill-chip">${esc(d.med.dosage)}</span>
                        ${d.med.photo ? `<span class="pill-chip">${esc(d.time)}</span>` : ''}
                        ${d.profile && state.activeProfileId === 'all' ? `<span class="pill-chip blue">${esc(d.profile.avatar)} ${esc(d.profile.name)}</span>` : ''}
                      </div>
                      <div class="dose-sub">
                        <strong>${esc(t('activeIngredient'))}:</strong> ${esc(d.med.activeIngredient || '—')} ·
                        ${esc(d.med.qtyPerDose)} ${esc(d.med.unit)} · ${esc(foodLabel(d.med.foodRule))}
                        ${isLow ? ` · <span style="color:var(--amber);font-weight:700;">⚠️ ${d.med.stock} left (~${daysLeft}d)</span>` : ''}
                      </div>
                      ${d.med.instructions ? `<div class="dose-sub" style="color:var(--text-secondary)">${esc(d.med.instructions)}</div>` : ''}
                    </div>
                  </div>
                  <div class="dose-actions">
                    <button type="button" class="btn btn-sm btn-ghost" data-speak-med="${d.med.id}" title="${esc(t('readAloud'))}">🔊 ${state.settings.seniorMode ? esc(t('readAloud')) : ''}</button>
                    ${isLow ? `<button type="button" class="btn btn-sm senior-hide" data-quick-restock="${d.med.id}">+ Refill</button>` : ''}
                    ${isTaken || isSkipped ? `
                      <span class="pill-chip ${isTaken ? 'success' : 'amber'}">${isTaken ? '✓ ' + esc(t('taken')) : '↷ ' + esc(t('skipped'))}</span>
                      <button type="button" class="btn btn-sm" data-undo-dose="${d.key}" data-med-id="${d.med.id}">${esc(t('undo'))}</button>
                    ` : `
                      <button type="button" class="btn btn-sm btn-primary" data-take-dose="${d.key}" data-med-id="${d.med.id}">✓ ${state.settings.seniorMode ? (state.settings.lang === 'fa' ? 'مصرف کردم' : 'I Took This') : esc(t('take'))}</button>
                      <button type="button" class="btn btn-sm senior-hide" data-snooze-dose="${d.med.id}" data-time="${d.time}">⏰ ${esc(t('snooze'))}</button>
                      <button type="button" class="btn btn-sm btn-ghost senior-hide" data-skip-dose="${d.key}">${esc(t('skip'))}</button>
                    `}
                  </div>
                </div>
              `;
            }).join('')}
          </section>
        `;
      }).join('')}

      ${nonTodayScheduled.length ? `
        <div class="card" style="padding:0.85rem 1.05rem">
          <div class="card-sub" style="font-weight:700; margin-bottom:0.4rem">📅 Scheduled on Other Days (Weekly / Monthly)</div>
          <div class="btn-row">
            ${nonTodayScheduled.map((m) => {
              const p = getProfile(m.profileId);
              const when = m.frequency === 'monthly' ? `Monthly (Day ${m.dayOfMonth || 15})` : 'Weekly';
              return `<span class="pill-chip">${p ? esc(p.avatar) + ' ' : ''}${esc(m.name)} · ${esc(when)}</span>`;
            }).join('')}
          </div>
        </div>
      ` : ''}
    `;

    // Welcome onboarding actions
    document.getElementById('btnDismissWelcome')?.addEventListener('click', () => {
      state.settings.onboardingDone = true;
      saveState();
      render();
    });
    document.getElementById('btnStartClean')?.addEventListener('click', () => {
      state = DATA.createCleanState(state.settings.region, false);
      saveState();
      toast('Clean personal workspace ready! Tap "+ Add Med" to begin.');
      render();
    });
    document.getElementById('btnStartSenior')?.addEventListener('click', () => {
      state.settings.seniorMode = true;
      state.settings.uiScale = 4;
      state.settings.themePreset = 'warm-senior';
      state.settings.onboardingDone = true;
      const seniorProf = state.profiles.find((p) => p.type === 'senior') || state.profiles[0];
      if (seniorProf) state.activeProfileId = seniorProf.id;
      saveState();
      toast('👁️ Calm Senior Mode enabled!');
      render();
    });
    document.getElementById('btnStartLocation')?.addEventListener('click', () => {
      state.settings.onboardingDone = true;
      saveState();
      openLocationModal();
    });

    // Today controls
    document.getElementById('btnQuickLogVital')?.addEventListener('click', () => openVitalModal());
    document.getElementById('btnEnableAlarms').onclick = requestNotificationPermission;
    document.getElementById('btnTestAlarm')?.addEventListener('click', triggerTestAlarm);
    document.getElementById('btnGotoScanner')?.addEventListener('click', () => { currentView = 'scanner'; render(); });
    document.getElementById('btnEditCurrentProfile')?.addEventListener('click', () => openProfileModal(activeProfile));
    document.getElementById('btnEmptyAddMed')?.addEventListener('click', () => openMedModal());
    document.getElementById('btnEmptyScan')?.addEventListener('click', () => { currentView = 'scanner'; render(); });

    if (document.getElementById('btnNotifyCarer')) {
      document.getElementById('btnNotifyCarer').onclick = () => {
        const listText = overdueSeniorDoses.map((d) => `• ${d.profile.name}: ${d.med.name} (${d.med.dosage}) due at ${d.time}`).join('\n');
        const text = `AuraCare Carer Alert:\nThe following scheduled critical dose(s) have not been logged yet:\n${listText}\nPlease check in.`;
        navigator.clipboard?.writeText(text).catch(() => {});
        const phone = state.settings.carerPhone || '';
        openModal('📲 ' + t('carerAlertBanner'), `
          <p class="card-sub">Notify <strong>${esc(state.settings.carerName || 'Carer')}</strong> ${phone ? `(${esc(phone)})` : '(Add phone in Settings)'}:</p>
          <textarea class="textarea" readonly>${esc(text)}</textarea>
          <div class="btn-row">
            ${phone ? `<a class="btn btn-primary" href="sms:${encodeURIComponent(phone)}?body=${encodeURIComponent(text)}">💬 SMS</a>` : ''}
            ${phone ? `<a class="btn" target="_blank" rel="noopener" href="https://wa.me/${phone.replace(/[^\d]/g, '')}?text=${encodeURIComponent(text)}">🟢 WhatsApp</a>` : ''}
            <button type="button" class="btn" id="btnCopyCarer">📋 Copy</button>
          </div>
        `);
        document.getElementById('btnCopyCarer').onclick = () => {
          navigator.clipboard?.writeText(text);
          toast('Carer alert copied!');
        };
      };
    }

    root.querySelectorAll('[data-jump]').forEach((el) => {
      el.onclick = () => { currentView = el.dataset.jump; render(); };
    });

    root.querySelectorAll('[data-take-period]').forEach((btn) => {
      btn.onclick = () => {
        const pk = btn.dataset.takePeriod;
        const targets = doses.filter((d) => d.period === pk && !d.log);
        targets.forEach((d) => {
          state.doseLogs[d.key] = { status: 'taken', at: new Date().toISOString() };
          d.med.stock = Math.max(0, (Number(d.med.stock) || 0) - (Number(d.med.qtyPerDose) || 1));
        });
        saveState();
        toast(`✓ Marked ${targets.length} doses as taken!`);
        render();
      };
    });

    root.querySelectorAll('[data-take-dose]').forEach((btn) => {
      btn.onclick = () => {
        const key = btn.dataset.takeDose;
        const med = state.medications.find((m) => m.id === btn.dataset.medId);
        state.doseLogs[key] = { status: 'taken', at: new Date().toISOString() };
        if (med) {
          med.stock = Math.max(0, (Number(med.stock) || 0) - (Number(med.qtyPerDose) || 1));
          const daysLeft = calcDaysRemaining(med);
          if (daysLeft <= (med.lowStockDays || 7)) {
            toast(`⚠️ Low stock: ${med.name} has ${med.stock} left (~${daysLeft} days).`);
          } else {
            toast(`✓ Logged ${med.name}`);
          }
        }
        saveState();
        render();
      };
    });

    root.querySelectorAll('[data-quick-restock]').forEach((btn) => {
      btn.onclick = () => openRestockModal(state.medications.find((m) => m.id === btn.dataset.quickRestock));
    });

    root.querySelectorAll('[data-skip-dose]').forEach((btn) => {
      btn.onclick = () => {
        state.doseLogs[btn.dataset.skipDose] = { status: 'skipped', at: new Date().toISOString() };
        saveState();
        toast('Dose marked skipped.');
        render();
      };
    });

    root.querySelectorAll('[data-undo-dose]').forEach((btn) => {
      btn.onclick = () => {
        const key = btn.dataset.undoDose;
        const prev = state.doseLogs[key];
        const med = state.medications.find((m) => m.id === btn.dataset.medId);
        if (prev && prev.status === 'taken' && med) {
          med.stock = (Number(med.stock) || 0) + (Number(med.qtyPerDose) || 1);
        }
        delete state.doseLogs[key];
        saveState();
        render();
      };
    });

    root.querySelectorAll('[data-snooze-dose]').forEach((btn) => {
      btn.onclick = () => {
        const med = state.medications.find((m) => m.id === btn.dataset.snoozeDose);
        toast(`⏰ Snoozed ${med ? med.name : 'dose'} for 15 minutes.`);
        setTimeout(() => {
          playGentleChime();
          toast(`⏰ Snooze ended: Time for ${med ? med.name : 'medication'}!`);
        }, 15 * 60 * 1000);
      };
    });

    root.querySelectorAll('[data-speak-med]').forEach((btn) => {
      btn.onclick = () => {
        const med = state.medications.find((m) => m.id === btn.dataset.speakMed);
        if (!med) return;
        const prof = getProfile(med.profileId);
        const dbMatch = DATA.DRUG_DB.find(
          (d) => normalizeIngredient(d.active) === normalizeIngredient(med.activeIngredient)
        );
        const isFa = state.settings.lang === 'fa';
        const spoken = isFa
          ? `داروی ${med.name}، ماده مؤثره ${med.activeIngredient || ''}، دوز ${med.dosage} برای ${prof ? prof.name : ''}. ${dbMatch ? dbMatch.purposeFa + '. ' + dbMatch.instructionFa : med.instructions || ''}`
          : `${med.name}, active ingredient ${med.activeIngredient || 'unspecified'}, ${med.dosage}, for ${prof ? prof.name : ''}. Take ${med.qtyPerDose} ${med.unit}. ${med.purpose || ''}. ${med.instructions || ''}`;
        speakText(spoken);
      };
    });
  }

  // =========================================================================
  // VIEW 2: MEDICATIONS CABINET (Keyboard-Safe Incremental Search!)
  // =========================================================================
  function renderMedsView(root) {
    const allMeds = getFilteredMeds();
    const alerts = analyzeSafety(allMeds);

    root.innerHTML = `
      <div class="page-header">
        <div>
          <h1 class="page-title">${esc(t('navMeds'))}</h1>
          <p class="page-sub">${allMeds.length} active prescriptions, supplements &amp; pet preventatives</p>
        </div>
        <div class="btn-row">
          <input type="search" class="input" id="medSearchInput" placeholder="Search brand or active ingredient..." value="${esc(medSearchQuery)}" style="width:230px" />
          <button type="button" class="btn" id="btnMedsScan">📷 ${esc(t('scanScript'))}</button>
          <button type="button" class="btn btn-primary" id="btnMedsAdd">+ ${esc(t('addMed'))}</button>
        </div>
      </div>

      ${alerts.map((a) => `
        <div class="alert-banner ${a.severity}">
          <div>
            <div class="alert-title">${a.severity === 'danger' ? '⚠️' : '💡'} ${esc(a.title)}</div>
            <div class="alert-desc">${esc(a.detail)}</div>
          </div>
        </div>
      `).join('')}

      <div class="grid-2" id="medsGridContainer"></div>
    `;

    const paintMedCards = () => {
      const container = document.getElementById('medsGridContainer');
      if (!container) return;
      const q = medSearchQuery.trim().toLowerCase();
      const filtered = allMeds.filter((m) => {
        if (!q) return true;
        return (
          (m.name || '').toLowerCase().includes(q) ||
          (m.activeIngredient || '').toLowerCase().includes(q) ||
          (m.purpose || '').toLowerCase().includes(q)
        );
      });
      const reg = getRegion();

      if (!filtered.length) {
        container.innerHTML = `<div class="card" style="grid-column:1/-1; text-align:center; padding:2rem">
          <p class="card-sub">${q ? 'No medications match your search.' : 'No medications added yet. Tap "+ Add Med" or "Scan Box / Script".'}</p>
        </div>`;
        return;
      }

      container.innerHTML = filtered.map((m) => {
        const prof = getProfile(m.profileId);
        const daysLeft = calcDaysRemaining(m);
        const isLow = daysLeft <= (m.lowStockDays || 7);
        const stockPct = Math.min(100, Math.round((daysLeft / 30) * 100));
        const needsDr = Number(m.repeatsLeft) === 0 && m.scriptCode;
        return `
          <div class="med-card">
            <div class="med-card-top">
              <div>
                <div class="dose-title">
                  <span class="pill-dot" style="background:${esc(m.pillColor || '#fff')}"></span>
                  <span>${esc(m.name)}</span>
                  <span class="pill-chip">${esc(m.dosage)}</span>
                </div>
                <div class="card-sub" style="margin-top:0.2rem">
                  <strong>${esc(t('activeIngredient'))}:</strong> ${esc(m.activeIngredient || '—')}
                  ${prof ? ` · <span class="pill-chip blue">${esc(prof.avatar)} ${esc(prof.name)}</span>` : ''}
                </div>
              </div>
              <div class="btn-row">
                <button type="button" class="btn btn-sm btn-ghost" data-speak="${m.id}" title="Speak">🔊</button>
                <button type="button" class="btn btn-sm" data-edit-med="${m.id}">✏️</button>
                <button type="button" class="btn btn-sm btn-danger" data-del-med="${m.id}">🗑️</button>
              </div>
            </div>

            ${m.purpose ? `<div class="card-sub" style="color:var(--text-secondary)">🎯 ${esc(m.purpose)}</div>` : ''}
            ${m.instructions ? `<div class="card-sub">ℹ️ ${esc(m.instructions)}</div>` : ''}

            <div class="med-meta-grid">
              <div class="meta-item">
                <span>Schedule</span>
                <strong>${esc((m.times || []).join(', '))} (${esc(m.frequency || 'daily')}${m.frequency === 'monthly' ? ` · Day ${m.dayOfMonth || 15}` : ''})</strong>
              </div>
              <div class="meta-item">
                <span>Dose &amp; Food</span>
                <strong>${esc(m.qtyPerDose || 1)} ${esc(m.unit)} · ${esc(foodLabel(m.foodRule))}</strong>
              </div>
              <div class="meta-item">
                <span>${esc(t('stockLeft'))}</span>
                <strong style="color:${isLow ? 'var(--amber)' : 'var(--text)'}">${m.stock} ${esc(m.unit)} (~${daysLeft} ${esc(t('daysLeft'))})</strong>
              </div>
              <div class="meta-item">
                <span>${esc(reg.refillTerm || t('repeatsLeft'))}</span>
                <strong>${m.repeatsLeft ?? 0} ${m.scriptExpiry ? `· exp ${esc(m.scriptExpiry)}` : ''}</strong>
              </div>
            </div>

            <div class="progress-bar">
              <div class="progress-fill ${isLow ? 'warn' : ''}" style="width:${stockPct}%"></div>
            </div>

            ${needsDr ? `<div class="pill-chip danger">🩺 ${esc(t('bookDoctor'))}</div>` : ''}
            ${m.scriptCode ? `<div class="card-sub">🔑 ${esc(reg.scriptTerm || 'Rx #')}: <code>${esc(m.scriptCode)}</code></div>` : ''}
            ${m.photo ? `<img src="${m.photo}" alt="Medication preview" class="scan-preview-img" style="max-height:110px" />` : ''}

            <div class="btn-row" style="margin-top:auto; padding-top:0.4rem">
              <button type="button" class="btn btn-sm" data-restock="${m.id}">${esc(t('refillRestock'))}</button>
              <button type="button" class="btn btn-sm btn-primary" data-order-med="${m.id}">📦 ${esc(t('orderRefill'))}</button>
            </div>
          </div>
        `;
      }).join('');

      container.querySelectorAll('[data-edit-med]').forEach((b) => {
        b.onclick = () => openMedModal(state.medications.find((x) => x.id === b.dataset.editMed));
      });
      container.querySelectorAll('[data-del-med]').forEach((b) => {
        b.onclick = () => {
          if (!confirm('Remove this medication?')) return;
          state.medications = state.medications.filter((x) => x.id !== b.dataset.delMed);
          saveState();
          toast('Medication removed.');
          render();
        };
      });
      container.querySelectorAll('[data-restock]').forEach((b) => {
        b.onclick = () => openRestockModal(state.medications.find((x) => x.id === b.dataset.restock));
      });
      container.querySelectorAll('[data-order-med]').forEach((b) => {
        b.onclick = () => openRefillOrderModal(state.medications.find((x) => x.id === b.dataset.orderMed));
      });
      container.querySelectorAll('[data-speak]').forEach((b) => {
        b.onclick = () => {
          const m = state.medications.find((x) => x.id === b.dataset.speak);
          if (m) speakText(`${m.name}, ${m.activeIngredient}, ${m.dosage}. ${m.purpose}. ${m.instructions}`);
        };
      });
    };

    paintMedCards();

    // Incremental search — NEVER destroys input focus or dismisses Android keyboard!
    document.getElementById('medSearchInput').oninput = (e) => {
      medSearchQuery = e.target.value;
      paintMedCards();
    };
    document.getElementById('btnMedsAdd').onclick = () => openMedModal();
    document.getElementById('btnMedsScan').onclick = () => { currentView = 'scanner'; render(); };
  }

  // Quick Restock Modal (replaces browser prompt(), updates repeats + optional spend log)
  function openRestockModal(med) {
    if (!med) return;
    const reg = getRegion();
    openModal(`📦 Restock — ${esc(med.name)}`, `
      <p class="card-sub">Current stock: <strong>${med.stock} ${esc(med.unit)}s</strong> · ${esc(reg.refillTerm || 'Refills left')}: <strong>${med.repeatsLeft ?? 0}</strong></p>
      <div class="btn-row">
        ${[14, 30, 60, 90].map((n) => `<button type="button" class="btn btn-sm" data-rs-preset="${n}">+${n}</button>`).join('')}
      </div>
      <div class="form-grid">
        <div class="field"><label>Quantity to Add (${esc(med.unit)}s)</label><input class="input" type="number" id="rsQty" value="30" /></div>
        <div class="field"><label>Amount Paid (${esc(reg.symbol)}, optional)</label><input class="input" type="number" step="0.01" id="rsCost" placeholder="e.g. 12.50" /></div>
        <div class="field full">
          <label><input type="checkbox" id="rsDecRepeat" ${med.repeatsLeft > 0 ? 'checked' : ''} /> Use 1 refill/repeat from prescription</label>
        </div>
      </div>
      <div class="btn-row">
        <button type="button" class="btn btn-primary" id="btnConfirmRestock">✓ Add Stock</button>
        <button type="button" class="btn" onclick="document.getElementById('modalBackdrop').classList.remove('open')">${esc(t('cancel'))}</button>
      </div>
    `);
    document.querySelectorAll('[data-rs-preset]').forEach((b) => {
      b.onclick = () => { document.getElementById('rsQty').value = b.dataset.rsPreset; };
    });
    document.getElementById('btnConfirmRestock').onclick = () => {
      const add = Number(document.getElementById('rsQty').value);
      if (!(add > 0)) return toast('Enter a positive quantity.');
      med.stock = (Number(med.stock) || 0) + add;
      if (document.getElementById('rsDecRepeat').checked && med.repeatsLeft > 0) {
        med.repeatsLeft -= 1;
      }
      const cost = Number(document.getElementById('rsCost').value);
      if (cost > 0) {
        med.pricePaid = cost;
        state.spendHistory.unshift({
          id: uid('sp'),
          profileId: med.profileId,
          medName: `${med.name} (${add} ${med.unit})`,
          store: state.settings.defaultPharmacyName || 'Pharmacy',
          amount: cost,
          date: todayStr(),
          isPbs: !!med.scriptCode
        });
      }
      saveState();
      closeModal();
      toast(`✓ Added ${add} ${med.unit}s to ${med.name}.`);
      render();
    };
  }

  // =========================================================================
  // VIEW 3: SMART PRESCRIPTION / BOX SCANNER (Cloud Gemini + BYOK + Local)
  // =========================================================================
  function parseMedicationText(rawText) {
    const text = String(rawText || '');
    const lower = text.toLowerCase();

    let matchedDb = null;
    let detectedBrand = '';
    for (const entry of DATA.DRUG_DB) {
      if (lower.includes(entry.active.toLowerCase())) {
        matchedDb = entry;
      }
      for (const b of entry.brands) {
        if (lower.includes(b.toLowerCase())) {
          matchedDb = entry;
          detectedBrand = b;
          break;
        }
      }
      if (matchedDb) break;
    }

    const dosageMatch = text.match(/\b(\d+(?:\.\d+)?\s?(?:mg|mcg|g|ml|iu|%))\b/i);
    const qtyMatch = text.match(/(?:qty|quantity|pack of|contains)\s*[:\-]?\s*(\d+)/i);
    const repeatMatch = text.match(/(?:repeats?|refills?)\s*[:\-]?\s*(\d+)/i);
    const expMatch = text.match(/exp(?:iry)?\s*[:\-]?\s*(\d{4}-\d{2}-\d{2})/i);
    const tokenMatch = text.match(/(?:token|escript|script|rx)\s*(?:id|code|token|#)?\s*[:#\-]?\s*([A-Z0-9\-]{5,})/i);

    let times = ['08:00'];
    if (/twice|2\s*times|bid|morning and evening/i.test(text)) times = ['08:30', '20:00'];
    else if (/three times|3\s*times|tid/i.test(text)) times = ['08:00', '14:00', '20:00'];
    else if (/night|bedtime|evening/i.test(text)) times = ['21:00'];

    let foodRule = matchedDb ? matchedDb.foodRule : 'any';
    if (/with food|with meal/i.test(text)) foodRule = 'with_food';
    else if (/before food|before breakfast|before meal/i.test(text)) foodRule = 'before_food';
    else if (/empty stomach/i.test(text)) foodRule = 'empty_stomach';

    const firstLine = text.split('\n').map((s) => s.trim()).filter(Boolean)[0] || 'Scanned Medication';
    const name = detectedBrand || (matchedDb ? matchedDb.active : firstLine.slice(0, 32));

    return {
      name,
      activeIngredient: matchedDb ? matchedDb.active : name,
      dosage: dosageMatch ? dosageMatch[1] : '1 dose',
      unit: matchedDb ? matchedDb.defaultUnit : 'tablet',
      qtyPerDose: 1,
      times,
      frequency: /monthly|30 days/i.test(text) ? 'monthly' : 'daily',
      stock: qtyMatch ? Number(qtyMatch[1]) : 30,
      lowStockDays: 7,
      repeatsLeft: repeatMatch ? Number(repeatMatch[1]) : 0,
      scriptExpiry: expMatch ? expMatch[1] : '',
      scriptCode: tokenMatch ? tokenMatch[1] : '',
      foodRule,
      purpose: matchedDb ? matchedDb.purpose : 'Prescribed medication',
      instructions: matchedDb ? matchedDb.instruction : text.slice(0, 140),
      critical: false,
      pillColor: '#ffffff'
    };
  }

  async function tryGeminiVisionScan(base64DataUrl, extraText) {
    if (!base64DataUrl) return null;
    const [meta, b64] = base64DataUrl.split(',');
    const mimeType = (meta.match(/data:(.*?);/) || [])[1] || 'image/jpeg';
    const prompt = `Extract medication details from this pill box, pharmacy label, or prescription screenshot into strict JSON ONLY with keys: name, activeIngredient, dosage, unit, qtyPerDose (number), times (array of HH:MM), stock (number), repeatsLeft (number), scriptExpiry (YYYY-MM-DD or ""), scriptCode, foodRule (any|with_food|before_food|empty_stomach), purpose, instructions. Extra notes: ${extraText || 'none'}`;

    // Path A: Server-side Cloudflare Worker Gemini proxy (free for users, no key needed!)
    if (window.AuraCareCloud && !state.settings.aiApiKey) {
      try {
        const res = await window.AuraCareCloud.callCloudGemini({
          prompt,
          imageBase64: b64,
          imageMime: mimeType
        });
        if (res && res.ok && res.text) {
          const jsonMatch = res.text.match(/\{[\s\S]*\}/);
          if (jsonMatch) return JSON.parse(jsonMatch[0]);
        }
      } catch (e) {
        console.warn('Cloud Vision scan fallback:', e);
      }
    }

    // Path B: User's own BYOK Gemini API Key
    const apiKey = (state.settings.aiApiKey || '').trim();
    if (!apiKey) return null;
    const models = ['gemini-2.5-flash-lite', 'gemini-2.5-flash', 'gemini-2.0-flash'];
    for (const model of models) {
      try {
        const resp = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ parts: [{ text: prompt }, { inline_data: { mime_type: mimeType, data: b64 } }] }]
            })
          }
        );
        if (!resp.ok) continue;
        const data = await resp.json();
        const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
        const jsonMatch = raw.match(/\{[\s\S]*\}/);
        if (jsonMatch) return JSON.parse(jsonMatch[0]);
      } catch (_) {}
    }
    return null;
  }

  function renderScannerView(root) {
    const defaultPid = state.activeProfileId !== 'all' ? state.activeProfileId : (state.profiles[0]?.id || '');
    const targetPid = (scannerDraft && scannerDraft.profileId) || defaultPid;
    const candidateAlerts = scannerDraft ? checkCandidateSafety(scannerDraft, targetPid) : [];
    const reg = getRegion();

    root.innerHTML = `
      <div class="page-header">
        <div>
          <h1 class="page-title">📷 ${esc(t('scannerTitle'))}</h1>
          <p class="page-sub">${esc(t('scannerSubtitle'))}</p>
        </div>
      </div>

      <div class="grid-2">
        <div class="card" style="display:flex; flex-direction:column; gap:0.9rem;">
          <div class="field">
            <label>Assign to Family Member or Pet</label>
            <select class="select" id="scanProfileSelect">
              ${state.profiles.map((p) => `<option value="${p.id}" ${p.id === targetPid ? 'selected' : ''}>${esc(p.avatar)} ${esc(p.name)} (${esc(p.type)})</option>`).join('')}
            </select>
          </div>

          <label class="dropzone" for="scanFileInput">
            <div style="font-size:1.8rem">📸</div>
            <div style="font-weight:700; margin-top:0.25rem">${esc(t('uploadPhoto'))}</div>
            <div class="card-sub">Camera photo OR gallery screenshot (pill box, pharmacy label, prescription)</div>
            <input type="file" id="scanFileInput" accept="image/*" style="display:none" />
            ${scannerPhotoDataUrl ? `<img src="${scannerPhotoDataUrl}" class="scan-preview-img" alt="Uploaded scan" />` : ''}
          </label>

          <div class="field">
            <label>${esc(t('pasteLabel'))}</label>
            <textarea class="textarea" id="scanRawText" placeholder="e.g. NORVASC 5mg (Amlodipine) — Take 1 tablet every morning. Qty: 30, Refills: 5...">${esc(scannerRawTextCache)}</textarea>
          </div>

          <button type="button" class="btn btn-primary" id="btnRunParse">✨ ${esc(t('parseNow'))}</button>

          <div style="border-top:1px solid var(--border); padding-top:0.85rem">
            <div class="card-sub" style="font-weight:600; margin-bottom:0.45rem">${esc(t('tryDemoScan'))}:</div>
            <div style="display:flex; flex-direction:column; gap:0.4rem">
              ${DATA.DEMO_SCANS.map((d, idx) => `
                <button type="button" class="btn btn-sm" style="justify-content:flex-start; text-align:start; white-space:normal" data-demo-scan="${idx}">
                  🧪 ${esc(d.label)}
                </button>
              `).join('')}
            </div>
          </div>
        </div>

        <div class="card" style="display:flex; flex-direction:column; gap:0.85rem;">
          <div class="card-title">Extracted Details &amp; Safety Check</div>
          ${!scannerDraft ? `
            <p class="card-sub">Upload a photo, paste prescription text, or click a demo scan to automatically check Generic Brand duplicates, Drug Interactions &amp; Pet Safety.</p>
            <div class="alert-banner info">
              <div>
                <div class="alert-title">🛡️ Generic Brand Confusion Guard</div>
                <div class="alert-desc">Different pharmacy brands often contain the exact same active ingredient. AuraCare compares active ingredients automatically to prevent accidental double-dosing!</div>
              </div>
            </div>
          ` : `
            ${candidateAlerts.length ? candidateAlerts.map((a) => `
              <div class="alert-banner ${a.severity}">
                <div>
                  <div class="alert-title">🚨 ${esc(a.title)}</div>
                  <div class="alert-desc">${esc(a.detail)}</div>
                </div>
              </div>
            `).join('') : `
              <div class="alert-banner info">
                <div>
                  <div class="alert-title">✅ No duplicate generic or critical interaction found</div>
                  <div class="alert-desc">Review the extracted details below and tap Save.</div>
                </div>
              </div>
            `}

            <div class="form-grid">
              <div class="field"><label>Brand / Display Name</label><input class="input" id="scName" value="${esc(scannerDraft.name)}" /></div>
              <div class="field"><label>${esc(t('activeIngredient'))}</label><input class="input" id="scActive" value="${esc(scannerDraft.activeIngredient)}" /></div>
              <div class="field"><label>Dosage</label><input class="input" id="scDosage" value="${esc(scannerDraft.dosage)}" /></div>
              <div class="field"><label>Times (HH:MM)</label><input class="input" id="scTimes" value="${esc((scannerDraft.times || ['08:00']).join(', '))}" /></div>
              <div class="field"><label>Stock Quantity</label><input class="input" type="number" id="scStock" value="${scannerDraft.stock ?? 30}" /></div>
              <div class="field"><label>${esc(reg.refillTerm || t('repeatsLeft'))}</label><input class="input" type="number" id="scRepeats" value="${scannerDraft.repeatsLeft ?? 0}" /></div>
              <div class="field full"><label>${esc(reg.scriptTerm || 'Prescription #')}</label><input class="input" id="scCode" value="${esc(scannerDraft.scriptCode || '')}" /></div>
              <div class="field full"><label>Plain Instructions</label><input class="input" id="scInstructions" value="${esc(scannerDraft.instructions || '')}" /></div>
            </div>
            <div class="btn-row">
              <button type="button" class="btn btn-primary" id="btnSaveScan">💾 Save to Schedule</button>
              <button type="button" class="btn" id="btnResetScan">Clear</button>
            </div>
          `}
        </div>
      </div>
    `;

    document.getElementById('scanRawText').oninput = (e) => {
      scannerRawTextCache = e.target.value;
    };

    document.getElementById('scanProfileSelect').onchange = (e) => {
      if (scannerDraft) {
        scannerDraft.profileId = e.target.value;
        renderScannerView(root);
      }
    };

    document.getElementById('scanFileInput').onchange = async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      scannerPhotoDataUrl = await compressImageFile(file);
      toast('Photo loaded! Tap "Extract & Check Safety" to analyze.');
      renderScannerView(root);
    };

    document.getElementById('btnRunParse').onclick = async () => {
      const btn = document.getElementById('btnRunParse');
      const raw = document.getElementById('scanRawText').value;
      scannerRawTextCache = raw;
      const pid = document.getElementById('scanProfileSelect').value;
      if (!raw.trim() && !scannerPhotoDataUrl) {
        toast('Please upload a photo, paste text, or pick a demo scan.');
        return;
      }
      let parsed = null;
      if (scannerPhotoDataUrl) {
        btn.disabled = true;
        btn.textContent = '⏳ Analyzing photo with AI...';
        parsed = await tryGeminiVisionScan(scannerPhotoDataUrl, raw);
      }
      if (!parsed) {
        parsed = parseMedicationText(raw || 'Scanned Box Photo (Edit details)');
      }
      scannerDraft = { ...parsed, profileId: pid, photo: scannerPhotoDataUrl };
      renderScannerView(root);
    };

    root.querySelectorAll('[data-demo-scan]').forEach((btn) => {
      btn.onclick = () => {
        const idx = Number(btn.dataset.demoScan);
        const demo = DATA.DEMO_SCANS[idx];
        const pid = idx === 2
          ? (state.profiles.find((p) => p.type === 'pet')?.id || document.getElementById('scanProfileSelect').value)
          : document.getElementById('scanProfileSelect').value;
        scannerRawTextCache = demo.rawText;
        scannerDraft = { ...demo.parsed, profileId: pid, photo: scannerPhotoDataUrl };
        renderScannerView(root);
      };
    });

    document.getElementById('btnSaveScan')?.addEventListener('click', () => {
      const pid = document.getElementById('scanProfileSelect').value;
      const times = document.getElementById('scTimes').value.split(',').map((s) => s.trim()).filter(Boolean);
      state.medications.push({
        id: uid('m'),
        profileId: pid,
        name: document.getElementById('scName').value.trim() || 'Medication',
        activeIngredient: document.getElementById('scActive').value.trim(),
        dosage: document.getElementById('scDosage').value.trim(),
        unit: scannerDraft.unit || 'tablet',
        qtyPerDose: scannerDraft.qtyPerDose || 1,
        times: times.length ? times : ['08:00'],
        days: [0, 1, 2, 3, 4, 5, 6],
        frequency: scannerDraft.frequency || 'daily',
        foodRule: scannerDraft.foodRule || 'any',
        purpose: scannerDraft.purpose || '',
        instructions: document.getElementById('scInstructions').value.trim(),
        stock: Number(document.getElementById('scStock').value) || 0,
        lowStockDays: 7,
        repeatsLeft: Number(document.getElementById('scRepeats').value) || 0,
        scriptExpiry: scannerDraft.scriptExpiry || '',
        scriptCode: document.getElementById('scCode').value.trim(),
        autoReorder: true,
        pricePaid: 0,
        pharmacyPrices: [],
        critical: false,
        pillColor: '#ffffff',
        photo: scannerPhotoDataUrl || ''
      });
      saveState();
      scannerDraft = null;
      scannerPhotoDataUrl = '';
      scannerRawTextCache = '';
      toast('✓ Medication saved to schedule!');
      currentView = 'meds';
      render();
    });

    document.getElementById('btnResetScan')?.addEventListener('click', () => {
      scannerDraft = null;
      scannerPhotoDataUrl = '';
      scannerRawTextCache = '';
      renderScannerView(root);
    });
  }

  // =========================================================================
  // VIEW 4: REFILLS, LOCAL PHARMACIES, NEARBY FINDER & BUDGET TRACKER
  // =========================================================================
  function renderRefillsView(root) {
    const region = getRegion();
    const loc = getLocationQuery();
    const meds = [...getFilteredMeds()].sort((a, b) => calcDaysRemaining(a) - calcDaysRemaining(b));

    // Filter spend history by active profile when a specific member is selected
    const relevantSpend = state.activeProfileId === 'all'
      ? state.spendHistory
      : state.spendHistory.filter((s) => s.profileId === state.activeProfileId);
    const loggedSpend = relevantSpend.reduce((sum, s) => sum + (Number(s.amount) || 0), 0);
    const totalSpend = (state.activeProfileId === 'all' ? (Number(state.settings.annualSpendBase) || 0) : 0) + loggedSpend;
    const cap = Number(state.settings.customBudgetCap) || (state.settings.concessionCard ? region.safetyNetConcession : region.safetyNetGeneral);
    const safetyPct = cap > 0 ? Math.min(100, Math.round((totalSpend / cap) * 100)) : 100;
    const remainingToCap = Math.max(0, cap - totalSpend);

    const mapsBase = 'https://www.google.com/maps/search/';
    const nearPharmUrl = `${mapsBase}${encodeURIComponent(`pharmacy${loc ? ' near ' + loc : ' near me'}`)}`;
    const near24hUrl = `${mapsBase}${encodeURIComponent(`24 hour pharmacy${loc ? ' near ' + loc : ' near me'}`)}`;
    const nearVetUrl = `${mapsBase}${encodeURIComponent(`veterinary clinic${loc ? ' near ' + loc : ' near me'}`)}`;

    root.innerHTML = `
      <div class="page-header">
        <div>
          <h1 class="page-title">🏷️ ${esc(t('navRefills'))}</h1>
          <p class="page-sub">Local pharmacies &amp; prices for <strong>${esc(region.flag)} ${esc(loc || region.name)}</strong> · ${esc(region.safetyNetLabel)}</p>
        </div>
        <div class="btn-row">
          <button type="button" class="btn btn-sm" id="btnRefillChangeLoc">📍 Change City/Country</button>
          <a class="btn btn-sm" href="${esc(region.shortageUrl)}" target="_blank" rel="noopener">⚠️ ${esc(region.shortageLabel)} ↗</a>
          <button type="button" class="btn btn-sm btn-primary" id="btnLogSpend">+ Log Spend</button>
        </div>
      </div>

      <!-- Nearby Local Pharmacies & Vets (Works in ANY City Worldwide!) -->
      <div class="card">
        <div class="card-header" style="margin-bottom:0.65rem">
          <div>
            <div class="card-title">📍 Nearby Pharmacies &amp; Clinics ${loc ? `(${esc(loc)})` : '(Worldwide)'}</div>
            <div class="card-sub">Open live directions, hours &amp; phone numbers for pharmacies near you</div>
          </div>
          <button type="button" class="btn btn-sm" id="btnAddCustomPharm">+ Add My Local Pharmacy</button>
        </div>
        <div class="nearby-grid">
          <a class="nearby-card" href="${esc(nearPharmUrl)}" target="_blank" rel="noopener">🏥 <span>Pharmacies Near Me ↗</span></a>
          <a class="nearby-card" href="${esc(near24hUrl)}" target="_blank" rel="noopener">🌙 <span>24-Hour Pharmacy ↗</span></a>
          <a class="nearby-card" href="${esc(nearVetUrl)}" target="_blank" rel="noopener">🐾 <span>Vet &amp; Pet Pharmacy ↗</span></a>
        </div>
      </div>

      <!-- Safety Net / Annual Health Budget Card -->
      <div class="card">
        <div class="card-header">
          <div>
            <div class="card-title">💳 ${esc(region.safetyNetLabel)} (${esc(region.name)})</div>
            <div class="card-sub">
              ${state.settings.concessionCard ? 'Concession / Reduced Cap' : 'Standard Annual Cap'} ·
              ${remainingToCap > 0 ? `${formatMoney(remainingToCap)} remaining until target` : '🎉 Threshold reached!'}
            </div>
          </div>
          <div class="kpi-value" style="font-size:1.25rem">${formatMoney(totalSpend)} / ${formatMoney(cap)}</div>
        </div>
        <div class="progress-bar" style="height:10px">
          <div class="progress-fill" style="width:${safetyPct}%"></div>
        </div>
        ${region.code === 'AU' ? `
          <div class="card-sub" style="margin-top:0.55rem">🇦🇺 PBS Caps: General max <strong>${formatMoney(region.pbsGeneralCap)}</strong> · Concession max <strong>${formatMoney(region.pbsConcessionCap)}</strong> per PBS script.</div>
        ` : region.code === 'US' ? `
          <div class="card-sub" style="margin-top:0.55rem">🇺🇸 Medicare Part D out-of-pocket cap: <strong>$2,000/yr</strong> · Track copays, GoodRx coupons &amp; HSA/FSA spend.</div>
        ` : ''}
      </div>

      <!-- Medication Refill & Local Price Cards -->
      <div class="grid-2">
        ${meds.map((m) => {
          const prof = getProfile(m.profileId);
          const isPet = prof && prof.type === 'pet';
          const daysLeft = calcDaysRemaining(m);
          const isLow = daysLeft <= (m.lowStockDays || 7);
          const prices = m.pharmacyPrices || [];
          const bestPrice = prices.length ? prices.reduce((min, p) => (p.price < min.price ? p : min), prices[0]) : null;
          const localStores = getLocalPharmacies(isPet);
          return `
            <div class="med-card">
              <div class="med-card-top">
                <div>
                  <div class="dose-title">
                    <span>${esc(m.name)}</span>
                    <span class="pill-chip ${isLow ? 'danger' : 'success'}">${m.stock} ${esc(m.unit)} · ~${daysLeft}d</span>
                  </div>
                  <div class="card-sub">${prof ? `${esc(prof.avatar)} ${esc(prof.name)} · ` : ''}${esc(m.activeIngredient || '')} ${esc(m.dosage)}</div>
                </div>
                <button type="button" class="btn btn-sm ${m.autoReorder ? 'btn-primary' : ''}" data-toggle-auto="${m.id}">
                  ${m.autoReorder ? '⚡ Auto-Alert ON' : 'Auto-Alert OFF'}
                </button>
              </div>

              ${bestPrice ? `
                <div class="alert-banner info" style="padding:0.6rem 0.8rem">
                  <div class="alert-desc">
                    Best logged price: <strong>${formatMoney(bestPrice.price)}</strong> at <strong>${esc(bestPrice.store)}</strong>
                    ${prices.length > 1 ? ` (vs ${prices.filter((p) => p !== bestPrice).map((p) => `${esc(p.store)} ${formatMoney(p.price)}`).join(', ')})` : ''}
                  </div>
                </div>
              ` : ''}

              <div class="btn-row">
                <button type="button" class="btn btn-sm btn-primary" data-order="${m.id}">📦 ${esc(t('orderRefill'))}</button>
                <button type="button" class="btn btn-sm" data-add-price="${m.id}">💲 ${esc(t('addPrice'))}</button>
                <button type="button" class="btn btn-sm" data-restock-r="${m.id}">${esc(t('refillRestock'))}</button>
              </div>

              <div style="border-top:1px solid var(--border); padding-top:0.6rem">
                <div class="card-sub" style="margin-bottom:0.35rem; font-weight:600">Check Live Price (${esc(region.flag)} ${esc(region.name)}${isPet ? ' · Pet' : ''}):</div>
                <div class="btn-row">
                  ${localStores.map((ph) => `
                    <a class="pill-chip teal" target="_blank" rel="noopener" href="${esc(ph.searchUrl + encodeURIComponent(m.name))}">${esc(ph.name)} ↗</a>
                  `).join('')}
                </div>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;

    document.getElementById('btnRefillChangeLoc').onclick = openLocationModal;
    document.getElementById('btnAddCustomPharm').onclick = openAddCustomPharmacyModal;

    document.getElementById('btnLogSpend').onclick = () => {
      openModal('💳 Log Pharmacy / Vet Spend', `
        <div class="form-grid">
          <div class="field full"><label>Medication / Item</label><input class="input" id="spItem" placeholder="e.g. Blood Pressure Refill" /></div>
          <div class="field"><label>Pharmacy / Clinic</label><input class="input" id="spStore" value="${esc(state.settings.defaultPharmacyName || '')}" placeholder="Local Pharmacy" /></div>
          <div class="field"><label>Amount (${esc(region.symbol)})</label><input class="input" type="number" step="0.01" id="spAmt" placeholder="12.50" /></div>
        </div>
        <div class="btn-row">
          <button type="button" class="btn btn-primary" id="btnSaveSpend">${esc(t('save'))}</button>
          <button type="button" class="btn" onclick="document.getElementById('modalBackdrop').classList.remove('open')">${esc(t('cancel'))}</button>
        </div>
      `);
      document.getElementById('btnSaveSpend').onclick = () => {
        const amt = Number(document.getElementById('spAmt').value);
        if (!amt) return;
        state.spendHistory.unshift({
          id: uid('sp'),
          profileId: state.activeProfileId === 'all' ? (state.profiles[0]?.id || '') : state.activeProfileId,
          medName: document.getElementById('spItem').value.trim() || 'Pharmacy Purchase',
          store: document.getElementById('spStore').value.trim() || 'Pharmacy',
          amount: amt,
          date: todayStr(),
          isPbs: true
        });
        saveState();
        closeModal();
        toast('Purchase logged!');
        render();
      };
    };

    root.querySelectorAll('[data-toggle-auto]').forEach((btn) => {
      btn.onclick = () => {
        const med = state.medications.find((x) => x.id === btn.dataset.toggleAuto);
        if (!med) return;
        med.autoReorder = !med.autoReorder;
        saveState();
        toast(med.autoReorder ? `Auto-refill alert ON for ${med.name}` : `Auto-refill alert OFF for ${med.name}`);
        render();
      };
    });

    root.querySelectorAll('[data-order]').forEach((btn) => {
      btn.onclick = () => openRefillOrderModal(state.medications.find((x) => x.id === btn.dataset.order));
    });

    root.querySelectorAll('[data-add-price]').forEach((btn) => {
      btn.onclick = () => {
        const med = state.medications.find((x) => x.id === btn.dataset.addPrice);
        if (!med) return;
        const sampleStore = getLocalPharmacies(false)[0]?.name || 'Local Pharmacy';
        openModal(`💲 Log Price for ${esc(med.name)}`, `
          <div class="form-grid">
            <div class="field"><label>Pharmacy / Store</label><input class="input" id="prStore" placeholder="e.g. ${esc(sampleStore)}" /></div>
            <div class="field"><label>Price (${esc(region.symbol)})</label><input class="input" type="number" step="0.01" id="prVal" placeholder="14.99" /></div>
          </div>
          <div class="btn-row"><button type="button" class="btn btn-primary" id="btnSavePrice">${esc(t('save'))}</button></div>
        `);
        document.getElementById('btnSavePrice').onclick = () => {
          const store = document.getElementById('prStore').value.trim();
          const price = Number(document.getElementById('prVal').value);
          if (!store || !price) return;
          if (!med.pharmacyPrices) med.pharmacyPrices = [];
          med.pharmacyPrices.push({ store, price, updated: todayStr() });
          saveState();
          closeModal();
          toast('Pharmacy price logged!');
          render();
        };
      };
    });

    root.querySelectorAll('[data-restock-r]').forEach((btn) => {
      btn.onclick = () => openRestockModal(state.medications.find((x) => x.id === btn.dataset.restockR));
    });
  }

  function openAddCustomPharmacyModal() {
    openModal('🏥 Add My Local Pharmacy', `
      <p class="card-sub">Add any local pharmacy website in your country/city so you can check prices in 1 tap.</p>
      <div class="form-grid">
        <div class="field full"><label>Pharmacy Name</label><input class="input" id="cpName" placeholder="e.g. My City Pharmacy" /></div>
        <div class="field full"><label>Search URL (medication name will be appended)</label><input class="input" id="cpUrl" placeholder="https://example-pharmacy.com/search?q=" /></div>
      </div>
      <div class="btn-row">
        <button type="button" class="btn btn-primary" id="btnSaveCustomPharm">${esc(t('save'))}</button>
        <button type="button" class="btn" onclick="document.getElementById('modalBackdrop').classList.remove('open')">${esc(t('cancel'))}</button>
      </div>
    `);
    document.getElementById('btnSaveCustomPharm').onclick = () => {
      const name = document.getElementById('cpName').value.trim();
      const searchUrl = document.getElementById('cpUrl').value.trim();
      if (!name || !/^https?:\/\//i.test(searchUrl)) {
        return toast('Enter a pharmacy name and a valid https:// search URL.');
      }
      if (!Array.isArray(state.settings.customPharmacies)) state.settings.customPharmacies = [];
      state.settings.customPharmacies.push({ name, searchUrl });
      saveState();
      closeModal();
      toast(`✓ Added ${name} to your local pharmacies!`);
      render();
    };
  }

  function openRefillOrderModal(med) {
    if (!med) return;
    const prof = getProfile(med.profileId);
    const isPet = prof && prof.type === 'pet';
    const destName = (prof && prof.preferredPharmacy) || (isPet ? state.settings.defaultVetName : state.settings.defaultPharmacyName) || 'Local Pharmacy';
    const destPhone = isPet ? (state.settings.defaultVetPhone || '') : (state.settings.defaultPharmacyPhone || '');
    const destEmail = state.settings.defaultPharmacyEmail || '';

    const msg = `Hello ${destName},\nI would like to check stock, price, and request a refill for:\n• Patient: ${prof ? prof.name : 'Self'}${isPet ? ` (${prof.breed || prof.species}, ${prof.weight || ''})` : ''}\n• Medication: ${med.name} (${med.activeIngredient || ''}) ${med.dosage}\n• Prescription / Ref: ${med.scriptCode || 'On file / OTC'}\n• Remaining stock: ${med.stock} ${med.unit}s\nPlease confirm availability and pickup/delivery time. Thank you!`;

    openModal(`📦 ${esc(t('orderRefill'))} — ${esc(med.name)}`, `
      <p class="card-sub">Destination: <strong>${esc(destName)}</strong> ${destPhone ? `(${esc(destPhone)})` : ''}</p>
      <textarea class="textarea" id="refillMsgBox" style="min-height:150px">${esc(msg)}</textarea>
      <div class="btn-row">
        ${destPhone ? `<a class="btn btn-primary" target="_blank" rel="noopener" href="https://wa.me/${destPhone.replace(/[^\d]/g, '')}?text=${encodeURIComponent(msg)}">🟢 WhatsApp</a>` : ''}
        ${destPhone ? `<a class="btn" href="sms:${encodeURIComponent(destPhone)}?body=${encodeURIComponent(msg)}">💬 SMS</a>` : ''}
        ${destEmail ? `<a class="btn" href="mailto:${encodeURIComponent(destEmail)}?subject=${encodeURIComponent('Refill Request: ' + med.name)}&body=${encodeURIComponent(msg)}">✉️ Email</a>` : ''}
        <button type="button" class="btn btn-primary" id="btnCopyOrder">📋 Copy Message</button>
      </div>
    `);
    document.getElementById('btnCopyOrder').onclick = () => {
      navigator.clipboard?.writeText(document.getElementById('refillMsgBox').value);
      toast('Refill request copied!');
    };
  }

  // =========================================================================
  // VIEW 5: VACCINES, PET PREVENTATIVES & MULTI-METRIC VITALS CHART
  // =========================================================================
  function buildSvgLineChart(points, label) {
    if (points.length < 2) return `<p class="card-sub">Log at least 2 ${esc(label)} readings for this member to display a trend chart.</p>`;
    const w = 480;
    const h = 152;
    const pad = 28;
    const vals = points.map((p) => p.numValue);
    const min = Math.min(...vals) - 2;
    const max = Math.max(...vals) + 2;
    const range = Math.max(1, max - min);

    const coords = points.map((p, i) => {
      const x = pad + (i * (w - pad * 2)) / (points.length - 1);
      const y = h - pad - ((p.numValue - min) / range) * (h - pad * 2);
      return { x, y, p };
    });

    const pathD = coords.map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`).join(' ');
    return `
      <div class="chart-wrap">
        <svg viewBox="0 0 ${w} ${h}" style="width:100%; height:152px; display:block">
          <path d="${pathD}" fill="none" stroke="var(--accent)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" />
          ${coords.map((c) => `
            <circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="5" fill="var(--surface)" stroke="var(--accent)" stroke-width="2.5" />
            <text x="${c.x.toFixed(1)}" y="${(c.y - 11).toFixed(1)}" text-anchor="middle" font-size="11.5" font-weight="600" fill="var(--text-secondary)">${esc(c.p.value)}</text>
            <text x="${c.x.toFixed(1)}" y="${h - 6}" text-anchor="middle" font-size="10.5" fill="var(--text-muted)">${esc(c.p.date.slice(5))}</text>
          `).join('')}
        </svg>
      </div>
    `;
  }

  function openVitalModal() {
    const u = getUnits();
    const defPid = state.activeProfileId !== 'all' ? state.activeProfileId : (state.profiles[0]?.id || '');
    openModal(`📈 ${esc(t('addVital'))}`, `
      <div class="form-grid">
        <div class="field full"><label>Member / Pet</label>
          <select class="select" id="vtPid">${state.profiles.map((p) => `<option value="${p.id}" ${p.id === defPid ? 'selected' : ''}>${esc(p.avatar)} ${esc(p.name)}</option>`).join('')}</select>
        </div>
        <div class="field"><label>Metric</label>
          <select class="select" id="vtType">
            <option value="bp">Blood Pressure (mmHg)</option>
            <option value="glucose">Blood Glucose (${esc(u.glucose)})</option>
            <option value="weight">Weight (${esc(u.weight)})</option>
            <option value="temp">Temperature (${esc(u.temp)})</option>
          </select>
        </div>
        <div class="field"><label>Reading</label><input class="input" id="vtVal" placeholder="e.g. 122/78 or 6.1" /></div>
        <div class="field"><label>Date</label><input class="input" type="date" id="vtDate" value="${todayStr()}" /></div>
        <div class="field"><label>Note</label><input class="input" id="vtNote" placeholder="Optional note" /></div>
      </div>
      <div class="btn-row"><button type="button" class="btn btn-primary" id="btnSaveVital">${esc(t('save'))}</button></div>
    `);
    document.getElementById('btnSaveVital').onclick = () => {
      const val = document.getElementById('vtVal').value.trim();
      if (!val) return;
      const type = document.getElementById('vtType').value;
      const units = { bp: 'mmHg', glucose: u.glucose, weight: u.weight, temp: u.temp };
      state.vitals.push({
        id: uid('vt'),
        profileId: document.getElementById('vtPid').value,
        type,
        value: val,
        numValue: parseFloat(val) || 0,
        unit: units[type],
        date: document.getElementById('vtDate').value || todayStr(),
        note: document.getElementById('vtNote').value.trim()
      });
      saveState();
      closeModal();
      toast('Health reading logged!');
      render();
    };
  }

  function renderHealthView(root) {
    const vaccines = getFilteredVaccines();
    const vitals = getFilteredVitals();

    // Prevent mixing multiple people on one trend line
    const chartPid = state.activeProfileId !== 'all'
      ? state.activeProfileId
      : (vitals.find((v) => v.type === healthChartType)?.profileId || state.profiles[0]?.id);
    const chartProf = getProfile(chartPid);
    const chartPoints = vitals
      .filter((v) => v.type === healthChartType && v.profileId === chartPid)
      .sort((a, b) => a.date.localeCompare(b.date));

    const chartLabels = { bp: 'Blood Pressure (mmHg)', glucose: `Blood Glucose (${getUnits().glucose})`, weight: `Weight (${getUnits().weight})` };

    root.innerHTML = `
      <div class="page-header">
        <div>
          <h1 class="page-title">🩺 ${esc(t('navHealth'))}</h1>
          <p class="page-sub">Human immunizations, pet boosters &amp; vitals trends</p>
        </div>
        <div class="btn-row">
          <button type="button" class="btn" id="btnAddVaccine">+ ${esc(t('addVaccine'))}</button>
          <button type="button" class="btn btn-primary" id="btnAddVital">+ ${esc(t('addVital'))}</button>
        </div>
      </div>

      <div class="grid-2">
        <!-- Vaccines & Pet Boosters -->
        <div class="card">
          <div class="card-header">
            <div class="card-title">💉 Vaccines &amp; Pet Boosters</div>
          </div>
          <div style="display:flex; flex-direction:column; gap:0.65rem">
            ${vaccines.length ? vaccines.map((v) => {
              const prof = getProfile(v.profileId);
              const dLeft = daysUntil(v.nextDue);
              const badgeCls = dLeft !== null && dLeft <= 30 ? 'amber' : 'teal';
              return `
                <div style="border:1px solid var(--border); border-radius:var(--radius-sm); padding:0.75rem; display:flex; justify-content:space-between; gap:0.6rem; align-items:flex-start">
                  <div>
                    <div style="font-weight:700; font-size:0.9rem">${esc(v.name)}</div>
                    <div class="card-sub">${prof ? `${esc(prof.avatar)} ${esc(prof.name)} · ` : ''}${esc(v.provider || '')}</div>
                    <div class="card-sub">Last: ${esc(v.dateDone || '—')} · Next due: <strong>${esc(v.nextDue || '—')}</strong></div>
                    ${v.notes ? `<div class="card-sub">${esc(v.notes)}</div>` : ''}
                  </div>
                  <div style="display:flex; flex-direction:column; align-items:flex-end; gap:0.35rem">
                    ${dLeft !== null ? `<span class="pill-chip ${badgeCls}">${dLeft < 0 ? 'Overdue' : `${dLeft}d`}</span>` : ''}
                    <button type="button" class="btn btn-sm btn-ghost" data-del-vac="${v.id}">🗑️</button>
                  </div>
                </div>
              `;
            }).join('') : `<p class="card-sub">No vaccines logged yet.</p>`}
          </div>
        </div>

        <!-- Multi-Metric Vitals Trend -->
        <div class="card">
          <div class="card-header">
            <div class="card-title">📈 Vitals &amp; Weight Tracker</div>
            <div class="btn-row">
              <button type="button" class="btn btn-sm ${healthChartType === 'bp' ? 'btn-primary' : ''}" data-chart-type="bp">BP</button>
              <button type="button" class="btn btn-sm ${healthChartType === 'glucose' ? 'btn-primary' : ''}" data-chart-type="glucose">Glucose</button>
              <button type="button" class="btn btn-sm ${healthChartType === 'weight' ? 'btn-primary' : ''}" data-chart-type="weight">Weight</button>
            </div>
          </div>
          <div class="card-sub" style="font-weight:600; margin-bottom:0.25rem">
            ${esc(chartLabels[healthChartType])}${chartProf ? ` — ${esc(chartProf.avatar)} ${esc(chartProf.name)}` : ''}
          </div>
          ${buildSvgLineChart(chartPoints, chartLabels[healthChartType])}
          <div class="table-wrap" style="margin-top:0.5rem">
            <table class="clean-table">
              <thead>
                <tr><th>Member</th><th>Metric</th><th>Value</th><th>Date</th><th></th></tr>
              </thead>
              <tbody>
                ${vitals.slice().reverse().map((vt) => {
                  const prof = getProfile(vt.profileId);
                  return `
                    <tr>
                      <td>${prof ? `${esc(prof.avatar)} ${esc(prof.name)}` : '—'}</td>
                      <td><span class="pill-chip">${esc(vt.type.toUpperCase())}</span></td>
                      <td><strong>${esc(vt.value)} ${esc(vt.unit)}</strong></td>
                      <td>${esc(vt.date)}</td>
                      <td><button type="button" class="btn btn-sm btn-ghost" data-del-vital="${vt.id}">✕</button></td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `;

    root.querySelectorAll('[data-chart-type]').forEach((b) => {
      b.onclick = () => {
        healthChartType = b.dataset.chartType;
        renderHealthView(root);
      };
    });

    document.getElementById('btnAddVaccine').onclick = () => {
      const defPid = state.activeProfileId !== 'all' ? state.activeProfileId : (state.profiles[0]?.id || '');
      openModal(`💉 ${esc(t('addVaccine'))}`, `
        <div class="form-grid">
          <div class="field full"><label>Member / Pet</label>
            <select class="select" id="vPid">${state.profiles.map((p) => `<option value="${p.id}" ${p.id === defPid ? 'selected' : ''}>${esc(p.avatar)} ${esc(p.name)}</option>`).join('')}</select>
          </div>
          <div class="field full"><label>Vaccine / Preventative Name</label><input class="input" id="vName" placeholder="e.g. Flu Shot, C5 Booster, Rabies" /></div>
          <div class="field"><label>Date Done</label><input class="input" type="date" id="vDone" value="${todayStr()}" /></div>
          <div class="field"><label>Next Due Date</label><input class="input" type="date" id="vNext" /></div>
          <div class="field full"><label>Clinic / Provider</label><input class="input" id="vProv" placeholder="Doctor, Pharmacy, or Vet Clinic" /></div>
        </div>
        <div class="btn-row"><button type="button" class="btn btn-primary" id="btnSaveVac">${esc(t('save'))}</button></div>
      `);
      document.getElementById('btnSaveVac').onclick = () => {
        const name = document.getElementById('vName').value.trim();
        if (!name) return;
        state.vaccines.push({
          id: uid('v'),
          profileId: document.getElementById('vPid').value,
          name,
          dateDone: document.getElementById('vDone').value,
          nextDue: document.getElementById('vNext').value,
          provider: document.getElementById('vProv').value.trim(),
          notes: ''
        });
        saveState();
        closeModal();
        toast('Vaccine saved!');
        render();
      };
    };

    document.getElementById('btnAddVital').onclick = openVitalModal;

    root.querySelectorAll('[data-del-vac]').forEach((b) => {
      b.onclick = () => {
        state.vaccines = state.vaccines.filter((x) => x.id !== b.dataset.delVac);
        saveState();
        render();
      };
    });
    root.querySelectorAll('[data-del-vital]').forEach((b) => {
      b.onclick = () => {
        state.vitals = state.vitals.filter((x) => x.id !== b.dataset.delVital);
        saveState();
        render();
      };
    });
  }

  // =========================================================================
  // VIEW 6: EMERGENCY MEDICAL & VET WALLET CARD (GLOBAL + SHAREABLE + PDF)
  // =========================================================================
  function renderEmergencyView(root) {
    const region = getRegion();
    const loc = getLocationQuery();
    const profiles =
      state.activeProfileId === 'all'
        ? state.profiles
        : state.profiles.filter((p) => p.id === state.activeProfileId);

    const buildBadge = (icon, label, number, bgStyle = '') => {
      if (isCallablePhone(number)) {
        return `<a class="sos-badge" ${bgStyle ? `style="${bgStyle}"` : ''} href="tel:${esc(number.replace(/[^\d+]/g, ''))}">${icon} ${esc(label)}: ${esc(number)}</a>`;
      }
      const q = encodeURIComponent(`${label} ${loc || region.name}`);
      return `<a class="sos-badge" ${bgStyle ? `style="${bgStyle}"` : ''} target="_blank" rel="noopener" href="https://www.google.com/search?q=${q}">${icon} Find ${esc(label)} ↗</a>`;
    };

    root.innerHTML = `
      <div class="page-header no-print">
        <div>
          <h1 class="page-title">🆘 ${esc(t('emergencyCardTitle'))}</h1>
          <p class="page-sub">${esc(t('emergencySub'))} (${esc(region.flag)} ${esc(region.name)})</p>
        </div>
        <div class="btn-row">
          <button type="button" class="btn" id="btnShareCard">📋 Copy / Share Summary</button>
          <button type="button" class="btn btn-primary" id="btnPrintCard">🖨️ ${esc(t('printCard'))}</button>
        </div>
      </div>

      ${profiles.map((p) => {
        const meds = state.medications.filter((m) => m.profileId === p.id);
        return `
          <section class="emergency-sheet">
            <div class="emergency-header">
              <div>
                <div style="font-size:1.3rem; font-weight:800">${esc(p.avatar)} ${esc(p.name)} <span class="pill-chip">${esc(p.type.toUpperCase())}</span></div>
                <div class="card-sub">
                  ${t('dob')}: <strong>${esc(p.dob || '—')}</strong> ·
                  ${p.type === 'pet' ? `${esc(t('microchip'))}: <strong>${esc(p.microchip || '—')}</strong> · Breed: <strong>${esc(p.breed || p.species || '—')}</strong>` : `${esc(t('bloodType'))}: <strong>${esc(p.bloodType || '—')}</strong>`} ·
                  ${esc(t('weight'))}: <strong>${esc(p.weight || '—')}</strong>
                </div>
              </div>
              <div class="emergency-numbers">
                ${buildBadge('🚑', t('emergencyCall'), region.emergency)}
                ${p.type === 'pet'
                  ? buildBadge('🐾', region.petPoisonLabel || 'Emergency Vet', region.petPoison, 'background:var(--amber)')
                  : buildBadge('☎️', region.poisonLabel || 'Poison Control', region.poison, 'background:var(--amber)')}
              </div>
            </div>

            <div class="grid-3">
              <div>
                <div class="card-sub">${esc(t('allergies'))}</div>
                <strong style="color:var(--danger)">${esc((p.allergies || ['None']).join(', '))}</strong>
              </div>
              <div>
                <div class="card-sub">${esc(t('conditions'))}</div>
                <strong>${esc((p.conditions || ['None']).join(', '))}</strong>
              </div>
              <div>
                <div class="card-sub">${esc(t('doctorVet'))}</div>
                <strong>${esc(p.doctorName || '—')}</strong> ${p.doctorPhone ? `(${esc(p.doctorPhone)})` : ''}
              </div>
            </div>

            <div>
              <div style="font-weight:700; margin-bottom:0.4rem">${esc(t('activeMedList'))}</div>
              <div class="table-wrap">
                <table class="clean-table">
                  <thead>
                    <tr><th>${esc(t('colBrand'))}</th><th>${esc(t('activeIngredient'))}</th><th>${esc(t('colDose'))}</th><th>${esc(t('colSchedule'))}</th><th>${esc(t('colPurpose'))}</th></tr>
                  </thead>
                  <tbody>
                    ${meds.length ? meds.map((m) => `
                      <tr>
                        <td><strong>${esc(m.name)}</strong></td>
                        <td>${esc(m.activeIngredient || '—')}</td>
                        <td>${esc(m.dosage)} (${m.qtyPerDose} ${esc(m.unit)})</td>
                        <td>${esc((m.times || []).join(', '))} · ${esc(m.frequency || 'daily')}</td>
                        <td>${esc(m.purpose || '—')}</td>
                      </tr>
                    `).join('') : `<tr><td colspan="5">No active medications listed.</td></tr>`}
                  </tbody>
                </table>
              </div>
            </div>

            <div class="card-sub">
              Emergency Contact: <strong>${esc(state.settings.carerName || 'Not set')}</strong> ${state.settings.carerPhone ? `(${esc(state.settings.carerPhone)})` : ''} · AuraCare Global
            </div>
          </section>
        `;
      }).join('')}
    `;

    document.getElementById('btnPrintCard').onclick = () => window.print();
    document.getElementById('btnShareCard').onclick = async () => {
      const summary = profiles.map((p) => {
        const meds = state.medications.filter((m) => m.profileId === p.id);
        return `=== ${p.name} (${p.type}) ===\nAllergies: ${(p.allergies || ['None']).join(', ')}\nConditions: ${(p.conditions || ['None']).join(', ')}\nDoctor/Vet: ${p.doctorName || '—'} ${p.doctorPhone || ''}\nMedications:\n${meds.map((m) => `• ${m.name} (${m.activeIngredient}) ${m.dosage} — ${m.qtyPerDose} ${m.unit} @ ${(m.times || []).join(', ')}`).join('\n') || 'None'}`;
      }).join('\n\n') + `\n\nEmergency Contact: ${state.settings.carerName || '—'} ${state.settings.carerPhone || ''}`;
      if (navigator.share) {
        try { await navigator.share({ title: 'AuraCare Emergency Medical Card', text: summary }); return; } catch (_) {}
      }
      navigator.clipboard?.writeText(summary).catch(() => {});
      toast('📋 Emergency summary copied to clipboard!');
    };
  }

  // =========================================================================
  // VIEW 7: GLOBAL SETTINGS, LOCATION, CUSTOM PHARMACIES & IN-APP UPDATES
  // =========================================================================
  function renderSettingsView(root) {
    const reg = getRegion();
    const isNativeApp = !!window.AuraCareNative || !!window.Capacitor;
    const appVer = window.AuraCareNative?.getAppVersion?.() || '2.0.0';

    root.innerHTML = `
      <div class="page-header">
        <div>
          <h1 class="page-title">⚙️ ${esc(t('navSettings'))}</h1>
          <p class="page-sub">${esc(t('settingsSub'))}</p>
        </div>
        <div class="btn-row">
          <button type="button" class="btn btn-sm" id="btnSetLocModal">📍 Country &amp; City</button>
          <button type="button" class="btn btn-sm" id="btnSetFeedback">⭐ ${esc(t('navFeedback'))}</button>
        </div>
      </div>

      <div class="grid-2">
        <!-- Global Location, Units & Local Contacts -->
        <div class="card" style="display:flex; flex-direction:column; gap:0.85rem">
          <div class="card-title">🌍 Global Location, Units &amp; Healthcare</div>
          <div class="form-grid">
            <div class="field">
              <label>Country / Region</label>
              <select class="select" id="setRegion">
                ${Object.values(DATA.REGIONS).map((r) => `<option value="${r.code}" ${r.code === state.settings.region ? 'selected' : ''}>${esc(r.flag)} ${esc(r.name)} (${esc(r.currency)})</option>`).join('')}
              </select>
            </div>
            <div class="field">
              <label>City / Postcode (for Nearby Pharmacies)</label>
              <input class="input" id="setCity" value="${esc(state.settings.city || '')}" placeholder="e.g. Sydney, Berlin, Tehran, Dubai" />
            </div>
            <div class="field">
              <label>Weight Unit</label>
              <select class="select" id="setUnitW">
                <option value="" ${!state.settings.unitWeight ? 'selected' : ''}>Region Default (${esc(reg.weightUnit)})</option>
                <option value="kg" ${state.settings.unitWeight === 'kg' ? 'selected' : ''}>kg (Kilograms)</option>
                <option value="lbs" ${state.settings.unitWeight === 'lbs' ? 'selected' : ''}>lbs (Pounds)</option>
              </select>
            </div>
            <div class="field">
              <label>Glucose Unit</label>
              <select class="select" id="setUnitG">
                <option value="" ${!state.settings.unitGlucose ? 'selected' : ''}>Region Default (${esc(reg.glucoseUnit)})</option>
                <option value="mmol/L" ${state.settings.unitGlucose === 'mmol/L' ? 'selected' : ''}>mmol/L</option>
                <option value="mg/dL" ${state.settings.unitGlucose === 'mg/dL' ? 'selected' : ''}>mg/dL</option>
              </select>
            </div>
            <div class="field">
              <label>Emergency Number Override</label>
              <input class="input" id="setCustomEmerg" value="${esc(state.settings.customEmergency || '')}" placeholder="Default: ${esc(reg.emergency)}" />
            </div>
            <div class="field">
              <label>Poison Helpline Override</label>
              <input class="input" id="setCustomPoison" value="${esc(state.settings.customPoison || '')}" placeholder="Default: ${esc(reg.poison || 'Auto')}" />
            </div>
            <div class="field">
              <label>Primary Carer Name</label>
              <input class="input" id="setCarerName" value="${esc(state.settings.carerName || '')}" />
            </div>
            <div class="field">
              <label>Carer Phone / WhatsApp</label>
              <input class="input" id="setCarerPhone" value="${esc(state.settings.carerPhone || '')}" />
            </div>
            <div class="field">
              <label>Default Pharmacy Name</label>
              <input class="input" id="setPharmName" value="${esc(state.settings.defaultPharmacyName || '')}" />
            </div>
            <div class="field">
              <label>Default Pharmacy Phone</label>
              <input class="input" id="setPharmPhone" value="${esc(state.settings.defaultPharmacyPhone || '')}" />
            </div>
            <div class="field">
              <label>Default Pharmacy Email</label>
              <input class="input" type="email" id="setPharmEmail" value="${esc(state.settings.defaultPharmacyEmail || '')}" placeholder="rx@pharmacy.com" />
            </div>
            <div class="field">
              <label>Annual Meds Budget / Cap (${esc(reg.symbol)})</label>
              <input class="input" type="number" id="setBudgetCap" value="${esc(state.settings.customBudgetCap || '')}" placeholder="Default: ${esc(reg.safetyNetGeneral)}" />
            </div>
            <div class="field">
              <label>Default Vet Clinic Name</label>
              <input class="input" id="setVetName" value="${esc(state.settings.defaultVetName || '')}" />
            </div>
            <div class="field">
              <label>Default Vet Phone</label>
              <input class="input" id="setVetPhone" value="${esc(state.settings.defaultVetPhone || '')}" />
            </div>
          </div>
          <div class="btn-row">
            <button type="button" class="btn btn-primary" id="btnSaveSettings">💾 ${esc(t('save'))}</button>
            <button type="button" class="btn" id="btnDetectGpsSet">📍 Detect My Location</button>
          </div>
        </div>

        <!-- App Updates, Custom Pharmacies, Backup & AI -->
        <div class="card" style="display:flex; flex-direction:column; gap:0.85rem">
          <div class="card-title">🏥 Custom Pharmacies &amp; Workspace</div>

          <!-- Custom Local Pharmacies -->
          <div>
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:0.4rem">
              <span class="card-sub" style="font-weight:700">My Custom Local Pharmacies</span>
              <button type="button" class="btn btn-sm" id="btnAddPharmSettings">+ Add</button>
            </div>
            ${(state.settings.customPharmacies || []).length ? (state.settings.customPharmacies || []).map((cp, i) => `
              <div style="display:flex; justify-content:space-between; align-items:center; padding:0.4rem 0; border-bottom:1px solid var(--border); font-size:0.83rem">
                <span>🏥 <strong>${esc(cp.name)}</strong></span>
                <button type="button" class="btn btn-sm btn-ghost" data-del-cpharm="${i}">✕</button>
              </div>
            `).join('') : `<div class="card-sub">Using ${esc(reg.name)} pharmacy directory. Add your favorite local pharmacy anytime.</div>`}
          </div>

          <div class="senior-hide" style="border-top:1px solid var(--border); padding-top:0.8rem; display:flex; flex-direction:column; gap:0.55rem">
            <div class="card-sub" style="font-weight:700">🤖 Personal Gemini API Key (Unlimited $0 AI)</div>
            <div style="display:flex; gap:0.4rem">
              <input class="input" type="password" id="setAiKey" value="${esc(state.settings.aiApiKey || '')}" placeholder="AQ... or AIza... (unlimited AI beyond 5/day)" />
              <button type="button" class="btn btn-sm" id="btnSaveAiKey">Save</button>
            </div>
            <div style="display:flex; gap:0.45rem; flex-wrap:wrap;">
              <a href="gemini-api-guide.html" target="_blank" rel="noopener" class="btn btn-sm btn-primary" style="text-decoration:none;">📖 Visual Guide (30s)</a>
              <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener" class="btn btn-sm" style="text-decoration:none;">🔑 Get Free Key →</a>
            </div>
          </div>

          ${(window.isPlayStoreBuild || (document.referrer || '').includes('android-app://com.android.vending')) ? '' : `
          <div style="border-top:1px solid var(--border); padding-top:0.8rem; display:flex; flex-direction:column; gap:0.55rem">
            <div class="card-sub" style="font-weight:700">🔄 App Updates</div>
            <div class="btn-row">
              <button type="button" class="btn btn-sm btn-primary" id="btnCheckAppUpdate">🔄 Check for Update</button>
              <button type="button" class="btn btn-sm" id="btnDownloadAppApk">⬇️ Download &amp; Install APK</button>
            </div>
            <div id="ac-update-status" style="font-size:0.78rem;color:#38bdf8;min-height:1em;"></div>
            <div id="ac-update-bar-wrap" style="display:none;height:6px;border-radius:999px;background:rgba(148,163,184,0.2);overflow:hidden;">
              <div id="ac-update-bar" style="height:100%;width:0%;background:linear-gradient(90deg,#10b981,#34d399);transition:width 0.2s;"></div>
            </div>
          </div>`}

          <div style="border-top:1px solid var(--border); padding-top:0.8rem; display:flex; flex-direction:column; gap:0.55rem">
            <div class="card-sub" style="font-weight:700">Backup &amp; Workspace Controls</div>
            <div class="btn-row">
              <button type="button" class="btn btn-sm" id="btnExportJson">⬇️ ${esc(t('exportBackup'))}</button>
              <label class="btn btn-sm" for="importJsonInput">⬆️ ${esc(t('importBackup'))}</label>
              <input type="file" id="importJsonInput" accept="application/json" style="display:none" />
            </div>
            <div class="btn-row">
              <button type="button" class="btn btn-sm btn-danger" id="btnClearDemo">🧹 ${esc(t('clearDemo'))}</button>
              <button type="button" class="btn btn-sm" id="btnResetDemo">♻️ ${esc(t('resetDemo'))}</button>
            </div>
          </div>
        </div>
      </div>
    `;

    document.getElementById('btnSetLocModal').onclick = openLocationModal;
    document.getElementById('btnSetFeedback').onclick = openFeedbackModal;
    document.getElementById('btnAddPharmSettings').onclick = openAddCustomPharmacyModal;
    document.getElementById('btnDetectGpsSet').onclick = () => detectUserLocation();

    window.auraOnUpdateProgress = (msg, pct) => {
      const s = document.getElementById('ac-update-status');
      const bw = document.getElementById('ac-update-bar-wrap');
      const b = document.getElementById('ac-update-bar');
      if (s) s.textContent = msg || '';
      if (bw && b) {
        if (typeof pct === 'number' && pct >= 0) {
          bw.style.display = 'block';
          b.style.width = Math.min(100, pct) + '%';
        } else {
          bw.style.display = 'none';
        }
      }
    };

    const _dlApkBtn = document.getElementById('btnDownloadAppApk');
    if (_dlApkBtn) _dlApkBtn.onclick = () => {
      if (window.AuraCareNative && typeof window.AuraCareNative.downloadLatestApk === 'function') {
        window.auraOnUpdateProgress('Starting direct download...', 0);
        window.AuraCareNative.downloadLatestApk();
        return;
      }
      if (window.AuraCareNative && typeof window.AuraCareNative.checkForUpdate === 'function') {
        window.auraOnUpdateProgress('Checking & downloading update...', -1);
        window.AuraCareNative.checkForUpdate();
        return;
      }
      window.open('https://github.com/e30khan-a11y/auracare-android/releases/latest', '_blank', 'noopener');
    };

    const _updBtn = document.getElementById('btnCheckAppUpdate');
    if (_updBtn) _updBtn.onclick = async () => {
      if (window.AuraCareNative && typeof window.AuraCareNative.checkForUpdate === 'function') {
        window.auraOnUpdateProgress('Checking for Android APK & web updates...', -1);
        toast('🔄 Checking for Android APK & web updates...');
        window.AuraCareNative.checkForUpdate();
        return;
      }
      toast('🔄 Checking for latest AuraCare update...');
      try {
        if ('serviceWorker' in navigator) {
          const regs = await navigator.serviceWorker.getRegistrations();
          await Promise.all(regs.map((r) => r.update()));
        }
        if ('caches' in window) {
          const names = await caches.keys();
          await Promise.all(names.map((n) => caches.delete(n)));
        }
        toast('✓ Reloading latest version...');
        setTimeout(() => window.location.reload(), 600);
      } catch (_) {
        window.location.reload();
      }
    };

    root.querySelectorAll('[data-del-cpharm]').forEach((b) => {
      b.onclick = () => {
        state.settings.customPharmacies.splice(Number(b.dataset.delCpharm), 1);
        saveState();
        render();
      };
    });

    document.getElementById('btnSaveSettings').onclick = () => {
      state.settings.region = document.getElementById('setRegion').value;
      state.settings.city = document.getElementById('setCity').value.trim();
      state.settings.unitWeight = document.getElementById('setUnitW').value;
      state.settings.unitGlucose = document.getElementById('setUnitG').value;
      state.settings.customEmergency = document.getElementById('setCustomEmerg').value.trim();
      state.settings.customPoison = document.getElementById('setCustomPoison').value.trim();
      state.settings.carerName = document.getElementById('setCarerName').value.trim();
      state.settings.carerPhone = document.getElementById('setCarerPhone').value.trim();
      state.settings.defaultPharmacyName = document.getElementById('setPharmName').value.trim();
      state.settings.defaultPharmacyPhone = document.getElementById('setPharmPhone').value.trim();
      state.settings.defaultPharmacyEmail = document.getElementById('setPharmEmail').value.trim();
      state.settings.customBudgetCap = Number(document.getElementById('setBudgetCap').value) || 0;
      state.settings.defaultVetName = document.getElementById('setVetName').value.trim();
      state.settings.defaultVetPhone = document.getElementById('setVetPhone').value.trim();
      saveState();
      toast('✓ Settings saved!');
      render();
    };

    document.getElementById('btnSaveAiKey')?.addEventListener('click', () => {
      state.settings.aiApiKey = document.getElementById('setAiKey').value.trim();
      saveState();
      toast('API key saved locally.');
    });

    document.getElementById('btnExportJson').onclick = () => {
      const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `auracare-backup-${todayStr()}.json`;
      a.click();
      URL.revokeObjectURL(url);
      toast('Backup JSON downloaded!');
    };

    document.getElementById('importJsonInput').onchange = (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(reader.result);
          if (parsed && parsed.profiles && parsed.medications) {
            state = parsed;
            saveState();
            toast('Backup restored successfully!');
            render();
          } else {
            toast('Invalid backup file.');
          }
        } catch {
          toast('Could not parse JSON file.');
        }
      };
      reader.readAsText(file);
    };

    document.getElementById('btnClearDemo').onclick = () => {
      if (!confirm('Clear all sample data and start fresh with your current country & settings?')) return;
      const keepRegion = state.settings.region;
      const keepCity = state.settings.city;
      const keepLang = state.settings.lang;
      const keepSenior = state.settings.seniorMode;
      const keepTheme = state.settings.theme;
      state = DATA.createCleanState(keepRegion, keepSenior);
      state.settings.city = keepCity;
      state.settings.lang = keepLang;
      state.settings.theme = keepTheme;
      saveState();
      toast('Clean workspace ready!');
      render();
    };

    document.getElementById('btnResetDemo').onclick = () => {
      const regCode = state.settings.region;
      state = DATA.createStarterState(regCode);
      state.settings.onboardingDone = true;
      saveState();
      toast(`Sample ${getRegion().name} household loaded!`);
      render();
    };
  }

  // =========================================================================
  // MODAL: 1-TAP GLOBAL LOCATION & PHARMACY PICKER
  // =========================================================================
  function openLocationModal() {
    const reg = getRegion();
    openModal('🌍 Your Country, City &amp; Local Pharmacies', `
      <p class="card-sub">AuraCare adapts pharmacy price links, nearby 24h chemists, emergency numbers, currency &amp; units to wherever you live or travel.</p>
      <button type="button" class="btn btn-primary" id="btnLocGps" style="width:100%">📍 Auto-Detect My Location (GPS)</button>
      <div class="form-grid">
        <div class="field full">
          <label>Country / Region</label>
          <select class="select" id="locRegionSel">
            ${Object.values(DATA.REGIONS).map((r) => `<option value="${r.code}" ${r.code === state.settings.region ? 'selected' : ''}>${esc(r.flag)} ${esc(r.name)} (${esc(r.currency)})</option>`).join('')}
          </select>
        </div>
        <div class="field full">
          <label>City / Area / Postcode</label>
          <input class="input" id="locCityInput" value="${esc(state.settings.city || '')}" placeholder="e.g. Melbourne, London, Tehran, Berlin, Toronto, Dubai" />
        </div>
        <div class="field">
          <label>Custom Currency Symbol (optional)</label>
          <input class="input" id="locCurrInput" value="${esc(state.settings.customCurrency || '')}" placeholder="Auto: ${esc(reg.symbol)}" />
        </div>
        <div class="field">
          <label>Custom Country Name (if Global)</label>
          <input class="input" id="locCountryInput" value="${esc(state.settings.customCountry || '')}" placeholder="e.g. Switzerland, Korea..." />
        </div>
      </div>
      <div class="btn-row" style="justify-content:space-between">
        <button type="button" class="btn btn-primary" id="btnSaveLoc">✓ Apply Location</button>
        <button type="button" class="btn" id="btnLocAddPharm">+ Add Custom Pharmacy</button>
      </div>
    `);
    document.getElementById('btnLocGps').onclick = () => detectUserLocation(() => closeModal());
    document.getElementById('btnLocAddPharm').onclick = () => { closeModal(); openAddCustomPharmacyModal(); };
    document.getElementById('btnSaveLoc').onclick = () => {
      state.settings.region = document.getElementById('locRegionSel').value;
      state.settings.city = document.getElementById('locCityInput').value.trim();
      state.settings.customCurrency = document.getElementById('locCurrInput').value.trim();
      state.settings.customCountry = document.getElementById('locCountryInput').value.trim();
      saveState();
      closeModal();
      toast(`📍 Switched to ${state.settings.city ? state.settings.city + ', ' : ''}${getRegion().name}`);
      render();
    };
  }

  // =========================================================================
  // MODALS: ADD/EDIT PROFILE, SIMPLIFIED ADD/EDIT MEDICATION, PRO, ACCOUNT
  // =========================================================================
  function openProfileModal(existing = null) {
    const isEdit = !!existing;
    const p = existing || {
      name: '',
      type: 'adult',
      avatar: '🧑',
      species: 'dog',
      breed: '',
      microchip: '',
      dob: '',
      bloodType: '',
      weight: '',
      allergies: [],
      conditions: [],
      doctorName: '',
      doctorPhone: '',
      preferredPharmacy: '',
      carerAlertMinutes: 90,
      notes: ''
    };

    const avatars = ['🧑', '👩', '👨', '👵', '👴', '🧒', '👶', '🐕', '🐈', '🐦', '🐇'];

    openModal(isEdit ? `Edit ${esc(p.name)}` : `➕ ${esc(t('addProfile'))}`, `
      <div class="form-grid">
        <div class="field"><label>Name</label><input class="input" id="pfName" value="${esc(p.name)}" placeholder="e.g. Mom, Sara, Milo" /></div>
        <div class="field"><label>Profile Type</label>
          <select class="select" id="pfType">
            <option value="adult" ${p.type === 'adult' ? 'selected' : ''}>🧑 ${esc(t('profileTypeAdult'))}</option>
            <option value="senior" ${p.type === 'senior' ? 'selected' : ''}>👵 ${esc(t('profileTypeSenior'))} (Carer Alerts)</option>
            <option value="child" ${p.type === 'child' ? 'selected' : ''}>🧒 ${esc(t('profileTypeChild'))}</option>
            <option value="pet" ${p.type === 'pet' ? 'selected' : ''}>🐾 ${esc(t('profileTypePet'))} (Vet &amp; Microchip)</option>
          </select>
        </div>
        <div class="field full">
          <label>Avatar</label>
          <div class="btn-row" id="avatarPicker">
            ${avatars.map((a) => `<button type="button" class="btn btn-sm ${p.avatar === a ? 'btn-primary' : ''}" data-av="${a}">${a}</button>`).join('')}
          </div>
        </div>
        <div class="field pet-only" style="${p.type === 'pet' ? '' : 'display:none'}"><label>Species</label>
          <select class="select" id="pfSpecies">
            <option value="dog" ${p.species === 'dog' ? 'selected' : ''}>Dog</option>
            <option value="cat" ${p.species === 'cat' ? 'selected' : ''}>Cat</option>
            <option value="bird" ${p.species === 'bird' ? 'selected' : ''}>Bird</option>
            <option value="rabbit" ${p.species === 'rabbit' ? 'selected' : ''}>Rabbit / Other</option>
          </select>
        </div>
        <div class="field pet-only" style="${p.type === 'pet' ? '' : 'display:none'}"><label>Breed</label><input class="input" id="pfBreed" value="${esc(p.breed || '')}" placeholder="e.g. Golden Retriever" /></div>
        <div class="field pet-only" style="${p.type === 'pet' ? '' : 'display:none'}"><label>${esc(t('microchip'))}</label><input class="input" id="pfChip" value="${esc(p.microchip || '')}" /></div>
        <div class="field"><label>${esc(t('dob'))}</label><input class="input" type="date" id="pfDob" value="${esc(p.dob || '')}" /></div>
        <div class="field"><label>${esc(t('weight'))}</label><input class="input" id="pfWeight" value="${esc(p.weight || '')}" placeholder="e.g. 68 ${esc(getUnits().weight)}" /></div>
        <div class="field"><label>${esc(t('bloodType'))}</label><input class="input" id="pfBlood" value="${esc(p.bloodType || '')}" placeholder="e.g. O+" /></div>
        <div class="field"><label>Preferred Pharmacy / Vet</label><input class="input" id="pfPharm" value="${esc(p.preferredPharmacy || '')}" placeholder="Optional" /></div>
        <div class="field"><label>${esc(t('doctorVet'))}</label><input class="input" id="pfDoc" value="${esc(p.doctorName || '')}" /></div>
        <div class="field"><label>Clinic Phone</label><input class="input" id="pfDocPhone" value="${esc(p.doctorPhone || '')}" /></div>
        <div class="field senior-only" style="${p.type === 'senior' ? '' : 'display:none'}"><label>Carer Alert Grace (mins)</label><input class="input" type="number" id="pfGrace" value="${p.carerAlertMinutes ?? 90}" /></div>
        <div class="field full"><label>${esc(t('allergies'))} (comma-separated)</label><input class="input" id="pfAllergies" value="${esc((p.allergies || []).join(', '))}" /></div>
        <div class="field full"><label>${esc(t('conditions'))} (comma-separated)</label><input class="input" id="pfCond" value="${esc((p.conditions || []).join(', '))}" /></div>
        <div class="field full"><label>Care Notes</label><input class="input" id="pfNotes" value="${esc(p.notes || '')}" /></div>
      </div>
      <div class="btn-row" style="justify-content:space-between">
        <div class="btn-row">
          <button type="button" class="btn btn-primary" id="btnSaveProf">${esc(t('save'))}</button>
          <button type="button" class="btn" onclick="document.getElementById('modalBackdrop').classList.remove('open')">${esc(t('cancel'))}</button>
        </div>
        ${isEdit && state.profiles.length > 1 ? `<button type="button" class="btn btn-danger" id="btnDelProf">${esc(t('delete'))}</button>` : ''}
      </div>
    `);

    let chosenAvatar = p.avatar || '🧑';
    document.querySelectorAll('#avatarPicker [data-av]').forEach((btn) => {
      btn.onclick = () => {
        chosenAvatar = btn.dataset.av;
        document.querySelectorAll('#avatarPicker [data-av]').forEach((x) => x.classList.remove('btn-primary'));
        btn.classList.add('btn-primary');
      };
    });

    document.getElementById('pfType').onchange = (e) => {
      const val = e.target.value;
      document.querySelectorAll('.pet-only').forEach((el) => { el.style.display = val === 'pet' ? '' : 'none'; });
      document.querySelectorAll('.senior-only').forEach((el) => { el.style.display = val === 'senior' ? '' : 'none'; });
    };

    document.getElementById('btnSaveProf').onclick = () => {
      const name = document.getElementById('pfName').value.trim();
      if (!name) return toast('Please enter a name.');
      const updated = {
        id: isEdit ? p.id : uid('p'),
        name,
        type: document.getElementById('pfType').value,
        avatar: chosenAvatar,
        species: document.getElementById('pfSpecies').value,
        breed: document.getElementById('pfBreed').value.trim(),
        microchip: document.getElementById('pfChip').value.trim(),
        dob: document.getElementById('pfDob').value,
        weight: document.getElementById('pfWeight').value.trim(),
        bloodType: document.getElementById('pfBlood').value.trim(),
        preferredPharmacy: document.getElementById('pfPharm').value.trim(),
        doctorName: document.getElementById('pfDoc').value.trim(),
        doctorPhone: document.getElementById('pfDocPhone').value.trim(),
        carerAlertMinutes: Number(document.getElementById('pfGrace')?.value) || 90,
        allergies: document.getElementById('pfAllergies').value.split(',').map((s) => s.trim()).filter(Boolean),
        conditions: document.getElementById('pfCond').value.split(',').map((s) => s.trim()).filter(Boolean),
        notes: document.getElementById('pfNotes').value.trim()
      };
      if (isEdit) {
        const idx = state.profiles.findIndex((x) => x.id === p.id);
        state.profiles[idx] = { ...p, ...updated };
      } else {
        state.profiles.push(updated);
        state.activeProfileId = updated.id;
      }
      saveState();
      closeModal();
      toast(`Saved profile: ${name}`);
      render();
    };

    document.getElementById('btnDelProf')?.addEventListener('click', () => {
      if (!confirm(`Delete ${p.name} and all their medications, vaccines & vitals?`)) return;
      state.profiles = state.profiles.filter((x) => x.id !== p.id);
      state.medications = state.medications.filter((m) => m.profileId !== p.id);
      state.vaccines = state.vaccines.filter((v) => v.profileId !== p.id);
      state.vitals = state.vitals.filter((v) => v.profileId !== p.id);
      state.spendHistory = state.spendHistory.filter((s) => s.profileId !== p.id);
      state.activeProfileId = state.profiles.length > 1 ? 'all' : (state.profiles[0]?.id || 'all');
      saveState();
      closeModal();
      render();
    });
  }

  // Streamlined 3-Field Quick-Add Med Modal + Collapsible Advanced Details!
  function openMedModal(existing = null) {
    const isEdit = !!existing;
    const reg = getRegion();
    const defPid = existing
      ? existing.profileId
      : (state.activeProfileId !== 'all' ? state.activeProfileId : (state.profiles[0]?.id || ''));
    const m = existing || {
      profileId: defPid,
      name: '',
      activeIngredient: '',
      dosage: '',
      unit: 'tablet',
      qtyPerDose: 1,
      times: ['08:00'],
      frequency: 'daily',
      dayOfMonth: new Date().getDate(),
      foodRule: 'any',
      purpose: '',
      instructions: '',
      stock: 30,
      lowStockDays: 7,
      repeatsLeft: 0,
      scriptExpiry: '',
      scriptCode: '',
      autoReorder: true,
      critical: false,
      pillColor: '#ffffff',
      photo: ''
    };

    const PILL_COLORS = ['#ffffff', '#fef3c7', '#fde047', '#fed7aa', '#fecaca', '#f5d0fe', '#bfdbfe', '#bbf7d0', '#b45309'];
    let chosenColor = m.pillColor || '#ffffff';
    let chosenPhoto = m.photo || '';

    openModal(isEdit ? `Edit ${esc(m.name)}` : `💊 ${esc(t('addMed'))}`, `
      <div id="medModalSafetySlot"></div>

      <!-- Essential Quick-Add Fields (5 seconds for <20/<30, clear for 50+) -->
      <div class="form-grid">
        <div class="field full">
          <label>Member / Pet</label>
          <select class="select" id="mdPid">${state.profiles.map((p) => `<option value="${p.id}" ${p.id === m.profileId ? 'selected' : ''}>${esc(p.avatar)} ${esc(p.name)} (${esc(p.type)})</option>`).join('')}</select>
        </div>
        <div class="field">
          <label>Medication / Supplement Name *</label>
          <input class="input" id="mdName" value="${esc(m.name)}" list="drugSuggestions" placeholder="e.g. Vitamin D3, Lipitor, Ventolin" />
          <datalist id="drugSuggestions">
            ${DATA.DRUG_DB.flatMap((d) => [d.active, ...d.brands]).map((n) => `<option value="${esc(n)}"></option>`).join('')}
          </datalist>
        </div>
        <div class="field">
          <label>Strength / Dosage</label>
          <input class="input" id="mdDosage" value="${esc(m.dosage)}" placeholder="e.g. 5mg, 1000 IU, 5mL" />
        </div>
        <div class="field full">
          <label>Quick Time Presets (tap to toggle) or Custom HH:MM</label>
          <div class="btn-row" id="timePresetRow" style="margin-bottom:0.35rem">
            ${[['08:00','☀️ Morning'],['13:00','🌤️ Noon'],['19:30','🌆 Evening'],['21:30','🌙 Bedtime']].map(([tm, lb]) => `
              <button type="button" class="btn btn-sm ${(m.times || []).includes(tm) ? 'btn-primary' : ''}" data-tm-preset="${tm}">${lb} (${tm})</button>
            `).join('')}
          </div>
          <input class="input" id="mdTimes" value="${esc((m.times || ['08:00']).join(', '))}" placeholder="08:00, 20:00" />
        </div>
        <div class="field">
          <label>Stock Remaining</label>
          <input class="input" type="number" id="mdStock" value="${m.stock ?? 30}" />
        </div>
        <div class="field">
          <label>Qty per Dose &amp; Form</label>
          <div style="display:flex; gap:0.4rem">
            <input class="input" type="number" step="0.5" id="mdQty" value="${m.qtyPerDose ?? 1}" style="width:76px" />
            <select class="select" id="mdUnit">
              ${['tablet', 'capsule', 'chew', 'mL', 'puff', 'patch', 'pipette', 'drop'].map((u) => `<option value="${u}" ${m.unit === u ? 'selected' : ''}>${u}</option>`).join('')}
            </select>
          </div>
        </div>
      </div>

      <!-- Collapsible Full Clinical, Rx, Pill Visual ID & Carer Details -->
      <details class="more-details" ${isEdit ? 'open' : ''}>
        <summary><span>⚙️ Prescription, Pill Color/Photo &amp; Safety Details</span><span>▾</span></summary>
        <div class="form-grid">
          <div class="field"><label>${esc(t('activeIngredient'))} (for Generic Guard)</label><input class="input" id="mdActive" value="${esc(m.activeIngredient)}" placeholder="Auto-filled when known" /></div>
          <div class="field"><label>Food Rule</label>
            <select class="select" id="mdFood">
              <option value="any" ${m.foodRule === 'any' ? 'selected' : ''}>${esc(t('anyTime'))}</option>
              <option value="with_food" ${m.foodRule === 'with_food' ? 'selected' : ''}>${esc(t('withFood'))}</option>
              <option value="before_food" ${m.foodRule === 'before_food' ? 'selected' : ''}>${esc(t('beforeFood'))}</option>
              <option value="empty_stomach" ${m.foodRule === 'empty_stomach' ? 'selected' : ''}>${esc(t('emptyStomach'))}</option>
            </select>
          </div>
          <div class="field"><label>Frequency</label>
            <select class="select" id="mdFreq">
              <option value="daily" ${m.frequency === 'daily' ? 'selected' : ''}>Daily</option>
              <option value="weekly" ${m.frequency === 'weekly' ? 'selected' : ''}>Weekly</option>
              <option value="monthly" ${m.frequency === 'monthly' ? 'selected' : ''}>Monthly (e.g. Pet Flea/Tick)</option>
            </select>
          </div>
          <div class="field" id="mdDayMonthWrap" style="${m.frequency === 'monthly' ? '' : 'display:none'}">
            <label>Day of Month (1–31)</label>
            <input class="input" type="number" min="1" max="31" id="mdDayMonth" value="${m.dayOfMonth || 15}" />
          </div>
          <div class="field"><label>${esc(reg.refillTerm || t('repeatsLeft'))}</label><input class="input" type="number" id="mdRepeats" value="${m.repeatsLeft ?? 0}" /></div>
          <div class="field"><label>Prescription Expiry</label><input class="input" type="date" id="mdExpiry" value="${esc(m.scriptExpiry || '')}" /></div>
          <div class="field full"><label>${esc(reg.scriptTerm || 'Prescription # / Ref')}</label><input class="input" id="mdCode" value="${esc(m.scriptCode || '')}" placeholder="Optional Rx #, eScript token or Vet Ref" /></div>
          <div class="field full"><label>What is it for? (Plain language)</label><input class="input" id="mdPurpose" value="${esc(m.purpose || '')}" placeholder="e.g. Blood pressure control" /></div>
          <div class="field full"><label>Instructions</label><input class="input" id="mdInst" value="${esc(m.instructions || '')}" placeholder="e.g. Take 1 tablet with breakfast" /></div>

          <div class="field full">
            <label>Pill Color (Visual ID)</label>
            <div class="color-swatch-row" id="pillColorRow">
              ${PILL_COLORS.map((c) => `<button type="button" class="color-swatch ${chosenColor === c ? 'active' : ''}" data-pcol="${c}" style="background:${c}" title="${c}"></button>`).join('')}
            </div>
          </div>

          <div class="field full">
            <label>Pill / Box Photo (helps seniors identify visually)</label>
            <div class="btn-row">
              <label class="btn btn-sm" for="mdPhotoInput">📷 Upload Photo</label>
              <input type="file" id="mdPhotoInput" accept="image/*" style="display:none" />
              <span id="mdPhotoStatus" class="card-sub">${chosenPhoto ? '✓ Photo attached' : 'Optional'}</span>
            </div>
          </div>

          <div class="field">
            <label><input type="checkbox" id="mdCritical" ${m.critical ? 'checked' : ''} /> Critical Dose (Senior Carer Alert)</label>
          </div>
          <div class="field">
            <label><input type="checkbox" id="mdAuto" ${m.autoReorder ? 'checked' : ''} /> Auto-Refill Low Stock Alert</label>
          </div>
        </div>
      </details>

      <div class="btn-row">
        <button type="button" class="btn btn-primary" id="btnSaveMed">${esc(t('save'))}</button>
        <button type="button" class="btn" onclick="document.getElementById('modalBackdrop').classList.remove('open')">${esc(t('cancel'))}</button>
      </div>
    `);

    // Time preset toggles
    document.querySelectorAll('#timePresetRow [data-tm-preset]').forEach((btn) => {
      btn.onclick = () => {
        const tm = btn.dataset.tmPreset;
        const input = document.getElementById('mdTimes');
        let list = input.value.split(',').map((s) => s.trim()).filter(Boolean);
        if (list.includes(tm)) list = list.filter((x) => x !== tm);
        else list.push(tm);
        list.sort();
        input.value = list.join(', ');
        btn.classList.toggle('btn-primary', list.includes(tm));
      };
    });

    // Pill color picker
    document.querySelectorAll('#pillColorRow [data-pcol]').forEach((btn) => {
      btn.onclick = () => {
        chosenColor = btn.dataset.pcol;
        document.querySelectorAll('#pillColorRow .color-swatch').forEach((x) => x.classList.remove('active'));
        btn.classList.add('active');
      };
    });

    // Pill photo upload (compressed!)
    document.getElementById('mdPhotoInput').onchange = async (e) => {
      const f = e.target.files?.[0];
      if (!f) return;
      chosenPhoto = await compressImageFile(f, 640, 0.7);
      document.getElementById('mdPhotoStatus').textContent = '✓ Photo attached';
    };

    document.getElementById('mdFreq').onchange = (e) => {
      document.getElementById('mdDayMonthWrap').style.display = e.target.value === 'monthly' ? '' : 'none';
    };

    const runLiveGuard = () => {
      const active = document.getElementById('mdActive').value.trim();
      const name = document.getElementById('mdName').value.trim();
      const pid = document.getElementById('mdPid').value;
      const slot = document.getElementById('medModalSafetySlot');
      if (!active) { slot.innerHTML = ''; return; }
      const existingOthers = state.medications.filter((x) => x.profileId === pid && (!isEdit || x.id !== m.id));
      const alerts = analyzeSafety([...existingOthers, { id: '__new__', profileId: pid, name: name || active, activeIngredient: active }], pid).filter((a) => a.kind !== 'hmr');
      slot.innerHTML = alerts.map((a) => `
        <div class="alert-banner ${a.severity}" style="margin-bottom:0.6rem">
          <div><div class="alert-title">🚨 ${esc(a.title)}</div><div class="alert-desc">${esc(a.detail)}</div></div>
        </div>
      `).join('');
    };

    document.getElementById('mdName').onchange = () => {
      const val = document.getElementById('mdName').value.trim().toLowerCase();
      const match = DATA.DRUG_DB.find(
        (d) => d.active.toLowerCase() === val || d.brands.some((b) => b.toLowerCase() === val)
      );
      if (match) {
        if (!document.getElementById('mdActive').value) document.getElementById('mdActive').value = match.active;
        if (!document.getElementById('mdPurpose').value) document.getElementById('mdPurpose').value = match.purpose;
        if (!document.getElementById('mdInst').value) document.getElementById('mdInst').value = match.instruction;
        document.getElementById('mdFood').value = match.foodRule;
        document.getElementById('mdUnit').value = match.defaultUnit;
      }
      runLiveGuard();
    };
    document.getElementById('mdActive').oninput = runLiveGuard;
    document.getElementById('mdPid').onchange = runLiveGuard;

    document.getElementById('btnSaveMed').onclick = () => {
      const name = document.getElementById('mdName').value.trim();
      if (!name) return toast('Please enter a medication name.');
      const times = document.getElementById('mdTimes').value.split(',').map((s) => s.trim()).filter(Boolean);
      const rawStock = document.getElementById('mdStock').value;
      const record = {
        ...m,
        id: isEdit ? m.id : uid('m'),
        profileId: document.getElementById('mdPid').value,
        name,
        activeIngredient: document.getElementById('mdActive').value.trim() || name,
        dosage: document.getElementById('mdDosage').value.trim(),
        qtyPerDose: Math.max(0.25, Number(document.getElementById('mdQty').value) || 1),
        unit: document.getElementById('mdUnit').value,
        times: times.length ? times : ['08:00'],
        frequency: document.getElementById('mdFreq').value,
        dayOfMonth: Number(document.getElementById('mdDayMonth')?.value) || 15,
        foodRule: document.getElementById('mdFood').value,
        stock: rawStock === '' ? 0 : Math.max(0, Number(rawStock)),
        repeatsLeft: Math.max(0, Number(document.getElementById('mdRepeats').value) || 0),
        scriptExpiry: document.getElementById('mdExpiry').value,
        scriptCode: document.getElementById('mdCode').value.trim(),
        purpose: document.getElementById('mdPurpose').value.trim(),
        instructions: document.getElementById('mdInst').value.trim(),
        pillColor: chosenColor,
        photo: chosenPhoto,
        critical: document.getElementById('mdCritical').checked,
        autoReorder: document.getElementById('mdAuto').checked
      };
      if (isEdit) {
        const idx = state.medications.findIndex((x) => x.id === m.id);
        state.medications[idx] = record;
      } else {
        state.medications.push(record);
      }
      saveState();
      closeModal();
      toast(`✓ Saved ${name}`);
      render();
    };
  }

  function openProModal() {
    let billingCycle = 'lifetime';
    const renderProBody = () => {
      const isLifetime = billingCycle === 'lifetime';
      const priceStr = isLifetime ? '$25 USD' : '$12 USD';
      const periodStr = isLifetime ? 'one-time (Lifetime)' : '/ year ($1/mo)';
      openModal(`✨ AuraCare Pro`, `
        <div style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:0.5rem">
          <p class="card-sub">Choose <strong>$12 USD / year</strong> or <strong>$25 USD Lifetime</strong> (pay once, own forever).</p>
          <div class="billing-switch">
            <button type="button" class="billing-opt ${!isLifetime ? 'active' : ''}" id="billYearly">$12 / year</button>
            <button type="button" class="billing-opt ${isLifetime ? 'active' : ''}" id="billLifetime">$25 Lifetime · Best Value</button>
          </div>
        </div>
        <div class="pricing-grid">
          <div class="plan-card">
            <div style="font-weight:700">Free Preview</div>
            <div class="plan-price">$0 <span class="card-sub">/ forever</span></div>
            <ul class="plan-list">
              <li>✓ 1 Personal Profile</li>
              <li>✓ Daily dose reminders &amp; stock</li>
              <li>✓ Generic Brand Guard</li>
              <li>✓ Offline Emergency Card</li>
            </ul>
          </div>
          <div class="plan-card featured">
            <div style="font-weight:700; color:var(--accent)">AuraCare Pro · Global</div>
            <div class="plan-price">${priceStr} <span class="card-sub">${periodStr}</span></div>
            <ul class="plan-list">
              <li>✓ Unlimited Family, Seniors &amp; Pets</li>
              <li>✓ Voice &amp; Photo AI Assistant</li>
              <li>✓ Carer Missed-Dose Alerts</li>
              <li>✓ Multi-language Senior Voice Mode</li>
              <li>✓ Vaccines, Vitals Charts &amp; PDF Export</li>
              <li>✓ Cloud Sync across Web &amp; Android</li>
            </ul>
          </div>
        </div>
        <div style="display:flex; gap:0.45rem; align-items:center; border-top:1px solid var(--border); padding-top:0.75rem; flex-wrap:wrap">
          <input class="input" id="vipCodeInput" placeholder="Have a VIP / Promo code?" style="flex:1; min-width:160px" />
          <button type="button" class="btn btn-sm" id="btnApplyVip">Redeem Code</button>
          <button type="button" class="btn btn-primary" id="btnActivatePro">
            ${state.settings.vipActive ? '👑 Lifetime VIP Active' : state.settings.isPro ? '✓ ' + esc(t('proActiveBadge')) : `🚀 Unlock Pro (${priceStr})`}
          </button>
        </div>
        <div class="card-sub" style="text-align:center">
          🔒 Secured by Stripe · <a href="./privacy.html" target="_blank">Privacy Policy</a> · <a href="./terms.html" target="_blank">Terms of Service</a>
        </div>
        <div style="margin-top:0.75rem;padding-top:0.75rem;border-top:1px dashed var(--border);display:flex;flex-direction:column;gap:0.5rem">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:0.6rem;padding:0.6rem 0.75rem;border-radius:12px;border:1px solid var(--border);background:rgba(14,165,233,0.06);flex-wrap:wrap">
            <div>
              <div style="font-weight:700;font-size:0.86rem">💰 AuraFinance — Personal Finance &amp; AI Budget</div>
              <div class="card-sub">Track bills, goals, investments, bank PDFs &amp; family spending.</div>
            </div>
            <a href="https://aurafinance-app.pages.dev" target="_blank" rel="noopener" class="btn btn-sm" style="text-decoration:none;white-space:nowrap">Open AuraFinance →</a>
          </div>
          <div style="display:flex;justify-content:space-between;align-items:center;gap:0.6rem;padding:0.6rem 0.75rem;border-radius:12px;border:1px solid var(--border);background:rgba(16,185,129,0.06);flex-wrap:wrap">
            <div>
              <div style="font-weight:700;font-size:0.86rem">💼 AuraBusiness — Invoices, Jobs &amp; Freelancer</div>
              <div class="card-sub">Voice invoices, CRM, tax packs, NDIS &amp; rideshare tools.</div>
            </div>
            <a href="https://aurabusiness-app.pages.dev" target="_blank" rel="noopener" class="btn btn-sm" style="text-decoration:none;white-space:nowrap">Open AuraBusiness →</a>
          </div>
        </div>
      `);

      document.getElementById('billYearly').onclick = () => { billingCycle = 'yearly'; renderProBody(); };
      document.getElementById('billLifetime').onclick = () => { billingCycle = 'lifetime'; renderProBody(); };
      document.getElementById('btnActivatePro').onclick = () => {
        if (state.settings.vipActive || state.settings.isPro) return toast('✓ Your AuraCare Pro plan is already active!');
        const isNativeApp = !!(window.Capacitor && typeof window.Capacitor.isNativePlatform === 'function' && window.Capacitor.isNativePlatform());
        const productId = billingCycle === 'lifetime' ? 'aura_care_lifetime' : 'aura_care_yearly';
        if (isNativeApp) {
          if (window.AuraPlayBilling && typeof window.AuraPlayBilling.purchase === 'function') {
            window.AuraPlayBilling.purchase(productId);
          } else {
            toast(`Google Play Billing ready (${productId}). Live purchases activate once published on Play Store.`);
          }
          return;
        }
        window.location.href = getStripeCheckoutUrl(billingCycle);
      };
      document.getElementById('btnApplyVip').onclick = () => {
        const code = (document.getElementById('vipCodeInput').value || '').trim().toLowerCase();
        if (code === VIP_CODE_SECRET || code === 'auracare') {
          state.settings.vipActive = true;
          state.settings.isPro = true;
          saveState();
          closeModal();
          toast('👑 VIP Unlimited Pro unlocked!');
          render();
        } else if (code === 'nosub') {
          state.settings.vipActive = false;
          state.settings.isPro = false;
          saveState();
          closeModal();
          toast('🔒 Subscription closed (Preview Mode).');
          render();
        } else {
          toast('Invalid promo code.');
        }
      };
    };
    renderProBody();
  }

  function openAccountModal() {
    const cloud = window.AuraCareCloud;
    const info = cloud ? cloud.getInfo() : { signedIn: false, email: '', name: '', avatar: '', syncStatus: 'local', lastSyncedAt: null };
    const isFa = state.settings.lang === 'fa';

    if (info.signedIn) {
      let curAvatar = info.avatar || '';
      const initials = (info.name || info.email || 'U').slice(0, 2).toUpperCase();
      openModal(isFa ? '👤 پروفایل، رمز عبور و همگام‌سازی' : '👤 Profile, Password &amp; Cloud Sync', `
        <div class="alert-banner info" style="margin-bottom:0.75rem;">
          <div>
            <div class="alert-title">✓ ${esc(info.email)}</div>
            <div class="alert-desc">
              Status: <strong>${esc(info.syncStatus)}</strong>
              ${info.lastSyncedAt ? ` · Last synced: ${esc(new Date(info.lastSyncedAt).toLocaleTimeString())}` : ''}
            </div>
          </div>
        </div>

        <div style="display:flex;align-items:center;gap:10px;padding:10px;border-radius:12px;background:rgba(148,163,184,0.1);margin-bottom:0.75rem;">
          <div id="careProfAvatar" style="width:52px;height:52px;min-width:52px;border-radius:50%;overflow:hidden;background:var(--accent,#0ea5e9);color:#fff;font-weight:800;display:flex;align-items:center;justify-content:center;">
            ${curAvatar ? `<img src="${esc(curAvatar)}" style="width:100%;height:100%;object-fit:cover;" />` : esc(initials)}
          </div>
          <div style="flex:1;display:flex;flex-direction:column;gap:6px;">
            <input type="file" id="careAvatarFile" accept="image/*" style="display:none;" />
            <div style="display:flex;gap:6px;">
              <button type="button" class="btn" id="btnCareAvatar" style="padding:4px 10px;font-size:0.78rem;">📷 ${isFa ? 'تغییر عکس' : 'Change Photo'}</button>
              ${curAvatar ? `<button type="button" class="btn" id="btnCareAvatarClear" style="padding:4px 8px;font-size:0.76rem;">✕</button>` : ''}
            </div>
            <input type="text" class="input" id="careProfName" value="${esc(info.name || '')}" placeholder="${isFa ? 'نام نمایشی' : 'Display Name'}" />
          </div>
        </div>
        <button type="button" class="btn btn-primary" id="btnCareSaveProf" style="width:100%;margin-bottom:0.85rem;">💾 ${isFa ? 'ذخیره پروفایل' : 'Save Profile'}</button>

        <div style="padding-top:0.75rem;border-top:1px solid rgba(148,163,184,0.2);margin-bottom:0.85rem;">
          <strong style="display:block;font-size:0.82rem;margin-bottom:0.45rem;">🔒 ${isFa ? 'تغییر رمز عبور' : 'Change Password'}</strong>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:0.5rem;">
            <input type="password" class="input" id="careNewPass1" placeholder="${isFa ? 'رمز جدید' : 'New password'}" />
            <input type="password" class="input" id="careNewPass2" placeholder="${isFa ? 'تکرار رمز' : 'Confirm'}" />
          </div>
          <button type="button" class="btn" id="btnCareChangePass" style="width:100%;">🔑 ${isFa ? 'به‌روزرسانی رمز عبور' : 'Update Password'}</button>
        </div>

        <div class="btn-row" style="justify-content:space-between;flex-wrap:wrap;gap:6px;">
          <div class="btn-row">
            <button type="button" class="btn btn-primary" id="btnCloudPushNow">☁️ Push Sync</button>
            <button type="button" class="btn" id="btnCloudPullNow">⬇️ Pull</button>
          </div>
          <div class="btn-row">
            <button type="button" class="btn" id="btnCloudSignOut">🚪 Sign Out</button>
            <button type="button" class="btn btn-danger" id="btnCareDeleteAcc">🗑️ Delete</button>
          </div>
        </div>
      `);

      document.getElementById('btnCareAvatar').onclick = () => document.getElementById('careAvatarFile').click();
      document.getElementById('careAvatarFile').onchange = (e) => {
        const f = e.target.files && e.target.files[0];
        if (!f) return;
        const r = new FileReader();
        r.onload = () => {
          const img = new Image();
          img.onload = async () => {
            const s = 180, c = document.createElement('canvas');
            c.width = s; c.height = s;
            const ctx = c.getContext('2d'), m = Math.min(img.width, img.height);
            ctx.drawImage(img, (img.width - m) / 2, (img.height - m) / 2, m, m, 0, 0, s, s);
            curAvatar = c.toDataURL('image/jpeg', 0.82);
            await cloud.updateCareProfile({ avatar: curAvatar });
            const el = document.getElementById('careProfAvatar');
            if (el) el.innerHTML = `<img src="${curAvatar}" style="width:100%;height:100%;object-fit:cover;" />`;
            toast('✓ Profile photo updated & cached');
          };
          img.src = r.result;
        };
        r.readAsDataURL(f);
      };
      document.getElementById('btnCareAvatarClear')?.addEventListener('click', async () => {
        curAvatar = '';
        await cloud.updateCareProfile({ avatar: '' });
        openAccountModal();
      });
      document.getElementById('btnCareSaveProf').onclick = async () => {
        const name = (document.getElementById('careProfName')?.value || '').trim();
        if (!name) return toast('Enter a display name');
        await cloud.updateCareProfile({ name, avatar: curAvatar });
        toast('✓ Profile saved!');
      };
      document.getElementById('btnCareChangePass').onclick = async () => {
        const p1 = document.getElementById('careNewPass1')?.value || '';
        const p2 = document.getElementById('careNewPass2')?.value || '';
        if (p1.length < 6) return toast('Password must be at least 6 characters');
        if (p1 !== p2) return toast('Passwords do not match');
        const res = await cloud.updatePassword(p1);
        if (res.error) return toast(res.error);
        document.getElementById('careNewPass1').value = '';
        document.getElementById('careNewPass2').value = '';
        toast('✓ Password updated successfully!');
      };
      document.getElementById('btnCloudPushNow').onclick = async () => {
        const ok = await cloud.pushToCloudNow();
        toast(ok ? '☁️ Pushed to cloud successfully!' : 'Sync failed — check connection.');
        openAccountModal();
      };
      document.getElementById('btnCloudPullNow').onclick = async () => { await cloud.pullFromCloud(); openAccountModal(); };
      document.getElementById('btnCloudSignOut').onclick = async () => { await cloud.signOut(); closeModal(); };
      document.getElementById('btnCareDeleteAcc').onclick = async () => {
        const txt = prompt('Type DELETE to erase all local AuraCare data and sign out:');
        if (String(txt || '').trim().toUpperCase() !== 'DELETE') return;
        await cloud.deleteAccountData();
        localStorage.clear();
        location.reload();
      };
      return;
    }

    openModal(isFa ? '☁️ ورود با Google یا ایمیل' : '☁️ Sign In with Google or Email', `
      <p class="card-sub">${isFa
        ? 'با حساب گوگل یا ایمیل وارد شوید تا داروها، اعضای خانواده و حیوانات خانگی شما بین گوشی و کامپیوتر همگام‌سازی شوند.'
        : 'Sign in with Google or Email to automatically sync your family, seniors, and pets across all devices.'}</p>

      <button type="button" class="btn-google" id="btnGoogleSignIn">
        <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
          <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/>
          <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/>
          <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/>
          <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/>
        </svg>
        <span>${isFa ? 'ورود سریع با Google (Gmail)' : 'Continue with Google (Gmail)'}</span>
      </button>

      <div style="display:flex;align-items:center;gap:8px;margin:0.85rem 0;font-size:0.78rem;opacity:0.7;">
        <span style="flex:1;height:1px;background:rgba(148,163,184,0.3);"></span>
        <span>${isFa ? 'یا ورود با ایمیل' : 'or sign in with email'}</span>
        <span style="flex:1;height:1px;background:rgba(148,163,184,0.3);"></span>
      </div>

      <div class="field" style="margin-bottom:0.55rem;">
        <input type="email" class="input" id="careAuthEmail" placeholder="${isFa ? 'آدرس ایمیل' : 'Email address'}" />
      </div>
      <div class="field" style="margin-bottom:0.35rem;">
        <input type="password" class="input" id="careAuthPass" placeholder="${isFa ? 'رمز عبور (حداقل ۶ کاراکتر)' : 'Password (min 6 chars)'}" />
      </div>
      <div style="text-align:right;margin-bottom:0.65rem;">
        <button type="button" id="btnCareForgotPass" style="background:none;border:none;color:#38bdf8;font-size:0.78rem;font-weight:600;cursor:pointer;padding:0;">${isFa ? 'فراموشی رمز عبور؟' : 'Forgot password?'}</button>
      </div>
      <button type="button" class="btn btn-primary" id="btnCareEmailSignIn" style="width:100%;">${isFa ? 'ورود / ثبت‌نام با ایمیل' : 'Sign In / Sign Up'}</button>

      <div class="btn-row" style="justify-content:flex-end; margin-top:0.75rem">
        <button type="button" class="btn" id="btnAccToPro">✨ Pro ($12/yr · $25 Lifetime)</button>
      </div>
    `);

    document.getElementById('btnGoogleSignIn').onclick = async () => { if (cloud) await cloud.signInWithGoogle(); };
    document.getElementById('btnCareEmailSignIn').onclick = async () => {
      if (!cloud) return;
      const em = (document.getElementById('careAuthEmail')?.value || '').trim();
      const pw = document.getElementById('careAuthPass')?.value || '';
      if (!em || pw.length < 6) return toast('Enter a valid email and password (min 6 chars).');
      const res = await cloud.signInWithEmail(em, pw);
      if (res.error) return toast(res.error);
      if (res.confirmEmail) return toast('✓ Account created! Check your email inbox to confirm.');
      closeModal();
      toast('✓ Signed in!');
    };
    document.getElementById('btnCareForgotPass').onclick = async () => {
      if (!cloud) return;
      const em = (document.getElementById('careAuthEmail')?.value || '').trim();
      if (!em || !em.includes('@')) return toast('Enter your email above first.');
      const res = await cloud.requestPasswordReset(em);
      if (res.error) return toast(res.error);
      toast('✓ Password reset link sent! Check your email.');
    };
    document.getElementById('btnAccToPro').onclick = () => { closeModal(); openProModal(); };
  }

  function openFeedbackModal() {
    let rating = 5;
    openModal('⭐ Share Feedback &amp; Ideas', `
      <p class="card-sub">Help us make AuraCare the best global health wallet for every age.</p>
      <div class="fb-stars" id="fbStars">
        ${[1, 2, 3, 4, 5].map((n) => `<button type="button" class="fb-star active" data-star="${n}">★</button>`).join('')}
      </div>
      <div class="field">
        <label>What feature or improvement would you love next?</label>
        <textarea class="textarea" id="fbComment" placeholder="Tell us what works well or what we should build next..."></textarea>
      </div>
      <div class="btn-row">
        <button type="button" class="btn btn-primary" id="btnSendFb">Send Feedback</button>
        <button type="button" class="btn" onclick="document.getElementById('modalBackdrop').classList.remove('open')">${esc(t('cancel'))}</button>
      </div>
    `);
    const updateStars = () => {
      document.querySelectorAll('#fbStars .fb-star').forEach((s) => s.classList.toggle('active', Number(s.dataset.star) <= rating));
    };
    document.querySelectorAll('#fbStars .fb-star').forEach((s) => {
      s.onclick = () => { rating = Number(s.dataset.star); updateStars(); };
    });
    document.getElementById('btnSendFb').onclick = () => {
      const text = document.getElementById('fbComment').value.trim();
      if (!state.feedbackLog) state.feedbackLog = [];
      state.feedbackLog.push({ rating, text, date: new Date().toISOString() });
      saveState();
      window.AuraCareCloud?.sendFeedback?.(rating, text);
      closeModal();
      toast(`Thank you for your ${rating}★ feedback!`);
    };
  }

  function openCommandPalette() {
    const actions = [
      { label: '✨ Open AuraCare AI Assistant (Voice & Photo)', run: () => window.AuraCareAI?.open() },
      { label: '📍 Change Country, City & Local Pharmacies', run: () => openLocationModal() },
      { label: '➕ Add New Medication', run: () => openMedModal() },
      { label: '🐾 Add Family Member or Pet', run: () => openProfileModal() },
      { label: '☀️ Go to Today Dashboard', run: () => { currentView = 'today'; render(); } },
      { label: '💊 Go to Medications Cabinet', run: () => { currentView = 'meds'; render(); } },
      { label: '📷 Go to Smart Box & Script Scanner', run: () => { currentView = 'scanner'; render(); } },
      { label: '🏷️ Go to Refills, Nearby Pharmacies & Prices', run: () => { currentView = 'refills'; render(); } },
      { label: '🩺 Go to Vaccines & Vitals Chart', run: () => { currentView = 'health'; render(); } },
      { label: '🆘 Go to Emergency Card (Print / Share)', run: () => { currentView = 'emergency'; render(); } },
      { label: '👁️ Toggle Calm Senior Mode', run: () => toggleSeniorMode() },
      { label: '🌙 Toggle Light / Dark Theme', run: () => { state.settings.theme = state.settings.theme === 'dark' ? 'light' : 'dark'; saveState(); render(); } },
      ...state.profiles.map((p) => ({
        label: `Switch Profile → ${p.avatar} ${p.name}`,
        run: () => { state.activeProfileId = p.id; saveState(); render(); }
      }))
    ];

    openModal('🔍 Quick Command Palette', `
      <input class="input" id="cmdkInput" placeholder="Type a command, screen, or member name..." autofocus />
      <div class="cmdk-list" id="cmdkList"></div>
    `);

    const renderList = (q = '') => {
      const listEl = document.getElementById('cmdkList');
      const filtered = actions.filter((a) => a.label.toLowerCase().includes(q.toLowerCase()));
      listEl.innerHTML = filtered
        .map((a, idx) => `<button type="button" class="cmdk-item" data-cmd-idx="${idx}"><span>${esc(a.label)}</span><span style="opacity:0.45">↵</span></button>`)
        .join('');
      listEl.querySelectorAll('.cmdk-item').forEach((btn) => {
        btn.onclick = () => { closeModal(); filtered[Number(btn.dataset.cmdIdx)].run(); };
      });
    };

    renderList('');
    const input = document.getElementById('cmdkInput');
    input.oninput = (e) => renderList(e.target.value);
    setTimeout(() => input?.focus(), 60);
  }

  function toggleSeniorMode() {
    state.settings.seniorMode = !state.settings.seniorMode;
    state.settings.uiScale = state.settings.seniorMode ? 4 : 3;
    if (state.settings.seniorMode && state.activeProfileId === 'all') {
      const seniorProf = state.profiles.find((p) => p.type === 'senior') || state.profiles[0];
      if (seniorProf) state.activeProfileId = seniorProf.id;
    }
    saveState();
    toast(state.settings.seniorMode ? '👁️ Calm Senior Mode ON (Large Text & Voice)' : 'Standard Mode');
    render();
  }

  // =========================================================================
  // MASTER RENDER & INIT
  // =========================================================================
  function render() {
    applyEnvironment();
    renderNav();
    renderProfileStrip();
    const root = document.getElementById('viewRoot');
    if (currentView === 'today') renderTodayView(root);
    else if (currentView === 'meds') renderMedsView(root);
    else if (currentView === 'scanner') renderScannerView(root);
    else if (currentView === 'refills') renderRefillsView(root);
    else if (currentView === 'health') renderHealthView(root);
    else if (currentView === 'emergency') renderEmergencyView(root);
    else if (currentView === 'settings') renderSettingsView(root);
    I18N.translateDOM(state.settings.lang);
  }

  function closeAllPopovers() {
    document.querySelectorAll('.top-popover.open').forEach((p) => p.classList.remove('open'));
  }

  function init() {
    // Sidebar Senior & Dark Toggles
    document.getElementById('btnSeniorToggle')?.addEventListener('click', toggleSeniorMode);
    document.getElementById('btnDarkToggle')?.addEventListener('click', () => {
      state.settings.theme = state.settings.theme === 'dark' ? 'light' : 'dark';
      state.settings.themePreset = state.settings.theme === 'dark' ? 'midnight-dark' : 'teal-light';
      saveState();
      render();
    });

    // Topbar: Location Pill
    document.getElementById('btnLocationTop')?.addEventListener('click', openLocationModal);

    // Topbar: Unified Display, Size, Senior Mode, Theme & Language Popover
    document.getElementById('btnDisplayTrigger')?.addEventListener('click', (e) => {
      e.stopPropagation();
      const pop = document.getElementById('displayPopover');
      const wasOpen = pop.classList.contains('open');
      closeAllPopovers();
      if (!wasOpen) pop.classList.add('open');
    });

    document.querySelectorAll('#scaleStepsRow .scale-step-btn').forEach((btn) => {
      btn.onclick = () => {
        const s = Number(btn.dataset.scale);
        state.settings.uiScale = s;
        state.settings.seniorMode = s >= 4;
        saveState();
        render();
        toast(`Text size: ${SCALE_LABELS[s]}`);
      };
    });

    document.getElementById('btnPopSeniorToggle')?.addEventListener('click', () => {
      toggleSeniorMode();
      closeAllPopovers();
    });

    document.getElementById('btnQuickDarkSwitch')?.addEventListener('click', () => {
      state.settings.theme = state.settings.theme === 'dark' ? 'light' : 'dark';
      state.settings.themePreset = state.settings.theme === 'dark' ? 'midnight-dark' : 'teal-light';
      state.settings.customAccent = '';
      saveState();
      render();
    });

    document.querySelectorAll('#themePresetRow .preset-swatch').forEach((sw) => {
      sw.onclick = () => {
        const key = sw.dataset.preset;
        const preset = THEME_PRESETS[key];
        if (!preset) return;
        state.settings.themePreset = key;
        state.settings.theme = preset.dark ? 'dark' : 'light';
        state.settings.customAccent = '';
        saveState();
        render();
      };
    });

    document.getElementById('langSelectMenu')?.addEventListener('change', (e) => {
      state.settings.lang = e.target.value;
      saveState();
      closeAllPopovers();
      render();
      window.AuraCareAI?.refresh();
    });

    document.getElementById('customAccentPicker')?.addEventListener('input', (e) => {
      state.settings.customAccent = e.target.value;
      saveState();
      applyEnvironment();
    });

    document.getElementById('btnViewMode')?.addEventListener('click', () => {
      state.settings.mobilePreview = !state.settings.mobilePreview;
      saveState();
      render();
    });

    document.getElementById('btnResetTheme')?.addEventListener('click', () => {
      state.settings.theme = 'light';
      state.settings.themePreset = 'teal-light';
      state.settings.customAccent = '';
      state.settings.uiScale = 3;
      state.settings.seniorMode = false;
      saveState();
      closeAllPopovers();
      render();
      toast('Display settings reset.');
    });

    // Calm Senior Quick Bar
    document.getElementById('btnSeniorLarger')?.addEventListener('click', () => {
      const next = (Number(state.settings.uiScale) || 4) >= 5 ? 4 : 5;
      state.settings.uiScale = next;
      saveState();
      render();
      toast(`Text size: ${SCALE_LABELS[next]}`);
    });
    document.getElementById('btnSeniorReadToday')?.addEventListener('click', speakTodaySummary);
    document.getElementById('btnSeniorSos')?.addEventListener('click', () => { currentView = 'emergency'; render(); });

    // Mobile Topbar Quick SOS & Settings
    document.getElementById('btnTopSos')?.addEventListener('click', () => navigateView('emergency'));
    document.getElementById('btnTopSettings')?.addEventListener('click', () => navigateView('settings'));

    // Topbar Account, Ctrl+K, Quick Add, Pro, Modal
    document.getElementById('btnAccountTop')?.addEventListener('click', openAccountModal);
    document.getElementById('btnCmdkTrigger')?.addEventListener('click', openCommandPalette);
    document.getElementById('btnQuickAddMed')?.addEventListener('click', () => openMedModal());
    document.getElementById('btnTopPro')?.addEventListener('click', openProModal);
    document.getElementById('btnOpenPro')?.addEventListener('click', openProModal);
    document.getElementById('modalBackdrop')?.addEventListener('click', (e) => {
      if (e.target.id === 'modalBackdrop') closeModal();
    });

    document.addEventListener('click', (e) => {
      if (!e.target.closest('.popover-anchor')) closeAllPopovers();
    });
    document.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        openCommandPalette();
      } else if (e.key === 'Escape') {
        closeAllPopovers();
        closeModal();
        window.AuraCareAI?.close();
      }
    });

    // PWA Install Prompt
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      deferredInstallPrompt = e;
      const btn = document.getElementById('btnPwaInstall');
      if (btn) btn.style.display = 'inline-flex';
    });
    document.getElementById('btnPwaInstall')?.addEventListener('click', async () => {
      if (!deferredInstallPrompt) return toast('Use browser menu → Add to Home Screen / Install App.');
      deferredInstallPrompt.prompt();
      await deferredInstallPrompt.userChoice;
      deferredInstallPrompt = null;
      document.getElementById('btnPwaInstall').style.display = 'none';
    });

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }

    // Bridge for AI Assistant, Cloud Sync & Android Native Updater
    window.AuraCareBridge = {
      getState: () => state,
      saveAndRender: () => { saveState(); render(); },
      saveOnlyLocal: () => saveState(true),
      replaceState: (nextState, skipCloud = true) => {
        state = nextState;
        saveState(skipCloud);
        render();
        window.AuraCareAI?.refresh?.();
      },
      render,
      setView: (v) => { currentView = v; render(); },
      getProfile,
      getRegion,
      getUnits,
      compressImageFile,
      uid,
      todayStr,
      esc,
      t,
      toast,
      calcDaysRemaining,
      analyzeSafety,
      checkCandidateSafety,
      parseMedicationText,
      speakText,
      playGentleChime,
      openRefillOrderModal
    };

    // Handle Stripe Checkout return (?checkout=success)
    const qs = new URLSearchParams(window.location.search || '');
    if (qs.get('checkout') === 'success') {
      state.settings.isPro = true;
      state.settings.trialDaysLeft = 30;
      saveState();
      setTimeout(() => toast('🎉 Welcome to AuraCare Pro! Your 1st Month Free is active.'), 400);
      try { window.history.replaceState({}, '', window.location.pathname); } catch (_) {}
    }

    // =========================================================================
    // HARDWARE / GESTURE BACK HANDLER & PULL-TO-REFRESH (Android + Mobile Web)
    // =========================================================================
    window.auraHandleBack = function () {
      const aiDrawer = document.getElementById('aiDrawer');
      if (aiDrawer && aiDrawer.classList.contains('open')) {
        window.AuraCareAI?.close();
        return true;
      }
      const modal = document.getElementById('modalBackdrop');
      if (modal && modal.classList.contains('open')) {
        closeModal();
        return true;
      }
      const openPop = document.querySelector('.top-popover.open');
      if (openPop) {
        closeAllPopovers();
        return true;
      }
      if (viewHistory.length > 0) {
        const prev = viewHistory.pop();
        navigateView(prev, true);
        return true;
      }
      if (currentView !== 'today') {
        navigateView('today', true);
        return true;
      }
      return false;
    };

    window.addEventListener('popstate', () => {
      window.auraHandleBack();
    });

    // Pull-to-Show Tap-to-Refresh (click to refresh; auto-hides after 2s or on next touch/scroll)
    (function setupPullToRefresh() {
      let startY = 0;
      let pulling = false;
      let armed = false;
      let hideTimer = null;
      const pill = document.createElement('button');
      pill.type = 'button';
      pill.id = 'auraPtrPill';
      pill.textContent = '↻ Tap to Refresh';
      pill.style.cssText = 'position:fixed;top:calc(env(safe-area-inset-top, 0px) + 18px);left:50%;transform:translate(-50%,-110px);z-index:2500;background:#0d9488;color:#fff;border:1px solid rgba(255,255,255,0.25);border-radius:999px;padding:9px 18px;font-size:0.84rem;font-weight:800;box-shadow:0 8px 24px rgba(0,0,0,0.28);transition:transform 0.16s ease;pointer-events:auto;cursor:pointer;white-space:nowrap;';
      document.body.appendChild(pill);

      const hidePill = () => {
        if (hideTimer) { clearTimeout(hideTimer); hideTimer = null; }
        armed = false;
        pill.style.transform = 'translate(-50%,-110px)';
      };

      pill.addEventListener('click', async (e) => {
        e.stopPropagation();
        if (hideTimer) { clearTimeout(hideTimer); hideTimer = null; }
        pill.textContent = '🔄 Refreshing...';
        try {
          if ('caches' in window) {
            const keys = await caches.keys();
            await Promise.all(keys.map((k) => caches.delete(k)));
          }
        } catch (_) {}
        setTimeout(() => window.location.reload(), 180);
      });

      document.addEventListener('touchstart', (e) => {
        if (e.target === pill || pill.contains(e.target)) return;
        if (armed) hidePill();
        if (e.touches.length !== 1) return;
        if (window.scrollY > 4) return;
        if (document.getElementById('aiDrawer')?.classList.contains('open')) return;
        if (document.getElementById('modalBackdrop')?.classList.contains('open')) return;
        if (e.target.closest('.top-popover, input, textarea, select')) return;
        startY = e.touches[0].clientY;
        pulling = true;
      }, { passive: true });

      document.addEventListener('touchmove', (e) => {
        if (!pulling) return;
        const dy = e.touches[0].clientY - startY;
        if (dy <= 14) { if (!armed) hidePill(); return; }
        if (dy >= 55) {
          armed = true;
          pill.textContent = '↻ Tap to Refresh';
          pill.style.transform = 'translate(-50%, 16px)';
        } else {
          pill.textContent = '↓ Pull for Refresh';
          pill.style.transform = `translate(-50%, ${Math.min(16, dy - 40)}px)`;
        }
      }, { passive: true });

      document.addEventListener('touchend', () => {
        if (!pulling) return;
        pulling = false;
        if (armed) {
          if (hideTimer) clearTimeout(hideTimer);
          hideTimer = setTimeout(hidePill, 2000);
        } else {
          hidePill();
        }
      }, { passive: true });

      window.addEventListener('scroll', () => {
        if (armed && window.scrollY > 6) hidePill();
      }, { passive: true });
    })();

    render();
    setInterval(checkScheduledAlarms, 30000);
  }

  init();
})();
