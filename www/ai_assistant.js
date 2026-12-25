/* ==========================================================================
   AuraCare — Main AI Assistant (Voice, Photo & Auto-Action Engine)
   - Works 100% FREE & OFFLINE via Multilingual Local Action Engine (EN / FA / Finglish)
   - Real Voice Input (Web Speech API + Audio Capture) & Spoken Replies (TTS)
   - Photo / Camera Upload directly in chat (Pill box, eScript, Vet label, BP)
   - Optional Live Gemini Multimodal Vision/Audio (BYOK API key)
   ========================================================================== */

(function () {
  'use strict';

  const RTL_RE = /[\u0591-\u07FF\uFB1D-\uFDFD\uFE70-\uFEFC]/;
  const SPEECH_LOCALES = (window.AURACARE_I18N && window.AURACARE_I18N.SPEECH_LOCALES) || {
    en: (window.AURACARE_EDITION === 'US') ? 'en-US' : 'en-AU',
    fa: 'fa-IR',
    ar: 'ar-SA',
    es: 'es-ES',
    zh: 'zh-CN'
  };

  // Persian/Finglish aliases mapped to canonical active ingredients
  const PERSIAN_DRUG_ALIASES = [
    { re: /پانادول|استامینوفن|پاناماکس|تایلنول|panadol|paracetamol|tylenol|acetaminophen/i, active: 'Paracetamol', brand: 'Panadol' },
    { re: /ایبوپروفن|پروفن|نوروفن|ادویل|ibuprofen|nurofen|advil/i, active: 'Ibuprofen', brand: 'Nurofen' },
    { re: /آملودیپین|نورواسک|amlodipine|norvasc/i, active: 'Amlodipine', brand: 'Norvasc' },
    { re: /آتورواستاتین|لیپیتور|atorvastatin|lipitor/i, active: 'Atorvastatin', brand: 'Lipitor' },
    { re: /متفورمین|دیابکس|گلوکوفاژ|metformin|diabex|glucophage/i, active: 'Metformin', brand: 'Diabex' },
    { re: /وارفارین|کومادین|warfarin|coumadin/i, active: 'Warfarin', brand: 'Warfarin' },
    { re: /آسپرین|کارتیا|aspirin|cartia/i, active: 'Aspirin', brand: 'Aspirin' },
    { re: /پریندوپریل|کاورسیل|perindopril|coversyl/i, active: 'Perindopril', brand: 'Coversyl' },
    { re: /اسومپرازول|نکسیوم|امپرازول|esomeprazole|nexium/i, active: 'Esomeprazole', brand: 'Nexium' },
    { re: /لووتیروکسین|تیروئید|levothyroxine|oroxine|eutroxsig/i, active: 'Levothyroxine', brand: 'Oroxine' },
    { re: /ویتامین\s*د|ویتامین\s*d|اوستلین|vitamin\s*d3?|ostelin/i, active: 'Vitamin D3', brand: 'Vitamin D3' },
    { re: /نکسگارد|nexgard|afoxolaner/i, active: 'Afoxolaner', brand: 'NexGard Spectra' },
    { re: /آپوکل|apoquel|oclacitinib/i, active: 'Oclacitinib', brand: 'Apoquel' },
    { re: /رولوشن|revolution|selamectin/i, active: 'Selamectin', brand: 'Revolution' }
  ];

  let isOpen = false;
  let ttsEnabled = null; // null = auto (ON in Senior Mode, OFF otherwise)
  let aiEngineMode = localStorage.getItem('auracare_ai_mode') || 'gemini'; // 'builtin' | 'gemini'
  let attachedPhoto = '';
  let attachedPhotoName = '';
  let recognition = null;
  let isRecording = false;
  let isSending = false;
  let messages = [];

  function isTtsOn() {
    if (ttsEnabled !== null) return ttsEnabled;
    return !!B()?.getState()?.settings?.seniorMode;
  }

  function B() {
    return window.AuraCareBridge;
  }

  function normalizeDigits(str) {
    return String(str || '')
      .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 1776))
      .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632));
  }

  function isFa() {
    return B()?.getState()?.settings?.lang === 'fa';
  }

  function speakIfEnabled(text) {
    if (!isTtsOn() || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const clean = String(text || '')
        .replace(/[✓✕⚠️🚨💊🐾🩺💉📷🎙️✨📦🔔•→]/g, '')
        .slice(0, 260);
      if (!clean.trim()) return;
      const u = new SpeechSynthesisUtterance(clean);
      const lang = B()?.getState()?.settings?.lang || 'en';
      u.lang = RTL_RE.test(clean) ? (lang === 'ar' ? 'ar-SA' : 'fa-IR') : (SPEECH_LOCALES[lang] || 'en-AU');
      u.rate = B()?.getState()?.settings?.seniorMode ? 0.9 : 0.98;
      window.speechSynthesis.speak(u);
    } catch (_) {}
  }

  // =========================================================================
  // PROFILE & TIME EXTRACTION HELPERS
  // =========================================================================
  function detectProfileFromText(text) {
    const state = B().getState();
    const lower = normalizeDigits(text).toLowerCase();

    for (const p of state.profiles) {
      const pName = p.name.toLowerCase();
      const firstWord = pName.split(/[\s(]/)[0];
      if (lower.includes(pName) || (firstWord.length >= 3 && lower.includes(firstWord))) {
        return p;
      }
      if (p.type === 'senior' && /mom|mum|mother|مامان|مادر|بابا|پدر|سالمند/.test(lower)) return p;
      if (p.type === 'pet' && /pet|dog|cat|سگ|گربه|پت|میلو|milo|max|مکس/.test(lower)) return p;
      if (p.type === 'adult' && /\b(me|my|myself|i took|من|خودم)\b/.test(lower)) return p;
    }

    if (state.activeProfileId && state.activeProfileId !== 'all') {
      const active = B().getProfile(state.activeProfileId);
      if (active) return active;
    }
    return state.profiles[0] || null;
  }

  function extractTimes(text) {
    const norm = normalizeDigits(text).toLowerCase();
    const found = [];

    // Explicit HH:MM or H am/pm or ساعت H
    const explicitRe = /(?:(\d{1,2}):(\d{2})\s*(am|pm)?|\b(\d{1,2})\s*(am|pm)\b|ساعت\s*(\d{1,2})(?::(\d{2}))?\s*(صبح|ظهر|عصر|شب)?)/gi;
    let m;
    while ((m = explicitRe.exec(norm)) !== null) {
      let h = 0;
      let min = 0;
      if (m[1]) {
        h = parseInt(m[1], 10);
        min = parseInt(m[2], 10);
        if (m[3] === 'pm' && h < 12) h += 12;
        if (m[3] === 'am' && h === 12) h = 0;
      } else if (m[4]) {
        h = parseInt(m[4], 10);
        if (m[5] === 'pm' && h < 12) h += 12;
        if (m[5] === 'am' && h === 12) h = 0;
      } else if (m[6]) {
        h = parseInt(m[6], 10);
        min = m[7] ? parseInt(m[7], 10) : 0;
        const periodFa = m[8] || '';
        if ((periodFa === 'عصر' || periodFa === 'شب') && h < 12) h += 12;
      }
      if (h >= 0 && h <= 23 && min >= 0 && min <= 59) {
        const formatted = `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
        if (!found.includes(formatted)) found.push(formatted);
      }
    }

    if (found.length) return found;

    // Keyword fallbacks
    if (/twice|2\s*times|روزی\s*دو|دو\s*بار/i.test(norm)) return ['08:30', '20:00'];
    if (/three\s*times|3\s*times|روزی\s*سه|سه\s*بار/i.test(norm)) return ['08:00', '14:00', '20:00'];
    const byWord = [];
    if (/morning|breakfast|صبح|ناشتا/i.test(norm)) byWord.push('08:00');
    if (/noon|lunch|midday|ظهر|ناهار/i.test(norm)) byWord.push('13:00');
    if (/evening|dinner|عصر|شام/i.test(norm)) byWord.push('19:30');
    if (/night|bedtime|شب|خواب/i.test(norm)) byWord.push('21:30');
    return byWord.length ? byWord : ['08:00'];
  }

  // =========================================================================
  // STRUCTURED ACTION EXECUTOR (Shared by Local Engine & Gemini Multimodal)
  // =========================================================================
  function executeAction(action, photoDataUrl = '') {
    const bridge = B();
    const state = bridge.getState();
    const fa = isFa() || RTL_RE.test(action._rawText || '');

    if (action.type === 'add_profile') {
      const pType = action.profileType || 'pet';
      const species = (action.species || 'cat').toLowerCase();
      const avatarMap = { dog: '🐕', cat: '🐈', bird: '🐦', rabbit: '🐇' };
      const avatar = action.avatar || (pType === 'pet' ? (avatarMap[species] || '🐾') : pType === 'senior' ? '👵' : pType === 'child' ? '🧒' : '🧑');
      const newProf = {
        id: bridge.uid('p'),
        name: action.name || (pType === 'pet' ? 'Buddy' : 'Family Member'),
        type: pType,
        species: pType === 'pet' ? species : undefined,
        breed: action.breed || '',
        microchip: action.microchip || '',
        avatar,
        color: pType === 'pet' ? '#d97706' : '#0d9488',
        dob: action.dob || '',
        bloodType: '',
        weight: action.weight || '',
        allergies: action.allergies || [],
        conditions: action.conditions || [],
        doctorName: pType === 'pet' ? state.settings.defaultVetName : '',
        doctorPhone: pType === 'pet' ? state.settings.defaultVetPhone : '',
        notes: action.notes || 'Added via AuraCare AI'
      };
      state.profiles.push(newProf);
      state.activeProfileId = newProf.id;
      bridge.saveAndRender();
      return {
        reply: fa
          ? `پروفایل «${newProf.name}» (${newProf.avatar}) با موفقیت ساخته و انتخاب شد!`
          : `Added ${newProf.avatar} ${newProf.name} (${newProf.type}${newProf.weight ? ', ' + newProf.weight : ''}) and switched to their profile!`,
        card: {
          title: `✓ ${newProf.avatar} ${newProf.name}`,
          detail: `${newProf.type.toUpperCase()}${newProf.breed ? ' · ' + newProf.breed : ''}${newProf.weight ? ' · ' + newProf.weight : ''}`,
          undo: () => {
            state.profiles = state.profiles.filter((x) => x.id !== newProf.id);
            state.activeProfileId = 'all';
            bridge.saveAndRender();
          }
        }
      };
    }

    if (action.type === 'log_vital') {
      const prof = action.profileId ? bridge.getProfile(action.profileId) : detectProfileFromText(action._rawText || '');
      const units = bridge.getUnits ? bridge.getUnits() : { weight: 'kg', glucose: 'mmol/L', temp: '°C' };
      const unitMap = { bp: 'mmHg', glucose: units.glucose, weight: units.weight, temp: units.temp };
      const vType = action.vitalType || 'bp';
      const rec = {
        id: bridge.uid('vt'),
        profileId: prof ? prof.id : state.profiles[0]?.id,
        type: vType,
        value: String(action.value),
        numValue: parseFloat(action.value) || 0,
        unit: action.unit || unitMap[vType] || '',
        date: bridge.todayStr(),
        note: action.note || 'Logged via AI'
      };
      state.vitals.push(rec);
      if (vType === 'weight' && prof) prof.weight = `${rec.value} ${rec.unit}`;
      bridge.saveAndRender();
      return {
        reply: fa
          ? `عدد ${rec.value} ${rec.unit} برای ${prof ? prof.name : ''} در بخش سلامت ثبت شد.`
          : `Logged ${vType.toUpperCase()} ${rec.value} ${rec.unit} for ${prof ? prof.name : 'profile'}.`,
        card: {
          title: `🩺 ${vType.toUpperCase()}: ${rec.value} ${rec.unit}`,
          detail: `${prof ? prof.avatar + ' ' + prof.name : ''} · ${rec.date}`,
          viewTarget: 'health',
          undo: () => {
            state.vitals = state.vitals.filter((x) => x.id !== rec.id);
            bridge.saveAndRender();
          }
        }
      };
    }

    if (action.type === 'add_vaccine') {
      const prof = action.profileId ? bridge.getProfile(action.profileId) : detectProfileFromText(action._rawText || '');
      const nextDate = action.nextDue || (() => {
        const d = new Date();
        d.setFullYear(d.getFullYear() + 1);
        return d.toISOString().slice(0, 10);
      })();
      const vac = {
        id: bridge.uid('v'),
        profileId: prof ? prof.id : state.profiles[0]?.id,
        name: action.name || 'Vaccine / Booster',
        dateDone: bridge.todayStr(),
        nextDue: nextDate,
        provider: prof && prof.type === 'pet' ? state.settings.defaultVetName : state.settings.defaultPharmacyName,
        notes: 'Added via AuraCare AI'
      };
      state.vaccines.push(vac);
      bridge.saveAndRender();
      return {
        reply: fa
          ? `واکسن «${vac.name}» برای ${prof ? prof.name : ''} ثبت شد (موعد بعدی: ${vac.nextDue}).`
          : `Saved vaccine "${vac.name}" for ${prof ? prof.name : ''} (next due ${vac.nextDue}).`,
        card: {
          title: `💉 ${vac.name}`,
          detail: `${prof ? prof.avatar + ' ' + prof.name : ''} · Due ${vac.nextDue}`,
          viewTarget: 'health',
          undo: () => {
            state.vaccines = state.vaccines.filter((x) => x.id !== vac.id);
            bridge.saveAndRender();
          }
        }
      };
    }

    if (action.type === 'log_price') {
      const q = (action.medName || '').toLowerCase();
      const med = state.medications.find(
        (m) => m.name.toLowerCase().includes(q) || (m.activeIngredient || '').toLowerCase().includes(q)
      );
      if (med) {
        if (!med.pharmacyPrices) med.pharmacyPrices = [];
        const entry = { store: action.store || 'Pharmacy', price: Number(action.price) || 0, updated: bridge.todayStr() };
        med.pharmacyPrices.push(entry);
        bridge.saveAndRender();
        return {
          reply: fa
            ? `قیمت ${entry.price} برای ${med.name} در ${entry.store} ثبت شد.`
            : `Logged price ${entry.price} at ${entry.store} for ${med.name}.`,
          card: {
            title: `💲 ${med.name} — ${entry.store}`,
            detail: `Logged: ${entry.price}`,
            viewTarget: 'refills'
          }
        };
      }
    }

    if (action.type === 'mark_taken') {
      const today = bridge.todayStr();
      const prof = action.profileId ? bridge.getProfile(action.profileId) : detectProfileFromText(action._rawText || '');
      const medQ = (action.medName || '').toLowerCase();
      const candidates = state.medications.filter((m) => {
        if (prof && m.profileId !== prof.id) return false;
        if (medQ) {
          return (
            m.name.toLowerCase().includes(medQ) ||
            (m.activeIngredient || '').toLowerCase().includes(medQ)
          );
        }
        return true;
      });
      const updated = [];
      candidates.forEach((m) => {
        for (const time of (m.times || ['08:00'])) {
          const key = `${today}_${m.id}_${time}`;
          if (!state.doseLogs[key]) {
            state.doseLogs[key] = { status: 'taken', at: new Date().toISOString() };
            m.stock = Math.max(0, (Number(m.stock) || 0) - (Number(m.qtyPerDose) || 1));
            updated.push({ key, med: m, time });
            if (medQ) break;
          }
        }
      });
      if (!updated.length) {
        return {
          reply: fa
            ? 'دوز مصرف‌نشده‌ای با این مشخصات برای امروز پیدا نشد (شاید قبلاً ثبت شده باشد).'
            : 'No matching pending dose found for today (it may already be marked taken).'
        };
      }
      bridge.saveAndRender();
      return {
        reply: fa
          ? `ثبت شد! ${updated.map((u) => `${u.med.name} (${u.time})`).join('، ')} به عنوان مصرف‌شده علامت خورد و از موجودی کم شد.`
          : `Done! Marked ${updated.map((u) => `${u.med.name} (${u.time})`).join(', ')} as taken and updated stock.`,
        card: {
          title: `✓ Taken (${updated.length})`,
          detail: updated.map((u) => `${u.med.name} · ${u.med.stock} left`).join(' | '),
          viewTarget: 'today',
          undo: () => {
            updated.forEach((u) => {
              delete state.doseLogs[u.key];
              u.med.stock = (Number(u.med.stock) || 0) + (Number(u.med.qtyPerDose) || 1);
            });
            bridge.saveAndRender();
          }
        }
      };
    }

    if (action.type === 'add_medication') {
      const prof = action.profileId ? bridge.getProfile(action.profileId) : detectProfileFromText(action._rawText || '');
      const pid = prof ? prof.id : state.profiles[0]?.id;
      const newMed = {
        id: bridge.uid('m'),
        profileId: pid,
        name: action.name || 'Medication',
        activeIngredient: action.activeIngredient || action.name || '',
        dosage: action.dosage || '1 dose',
        unit: action.unit || 'tablet',
        qtyPerDose: Number(action.qtyPerDose) || 1,
        times: Array.isArray(action.times) && action.times.length ? action.times : ['08:00'],
        days: [0, 1, 2, 3, 4, 5, 6],
        frequency: action.frequency || 'daily',
        foodRule: action.foodRule || 'any',
        purpose: action.purpose || '',
        instructions: action.instructions || '',
        stock: Number(action.stock) || 30,
        lowStockDays: 7,
        repeatsLeft: Number(action.repeatsLeft) || 0,
        scriptExpiry: action.scriptExpiry || '',
        scriptCode: action.scriptCode || '',
        autoReorder: true,
        pricePaid: 0,
        pharmacyPrices: [],
        critical: prof && prof.type === 'senior',
        pillColor: '#ffffff',
        photo: photoDataUrl || ''
      };

      const safetyAlerts = bridge.checkCandidateSafety(newMed, pid);
      state.medications.push(newMed);
      bridge.saveAndRender();

      const hasDanger = safetyAlerts.some((a) => a.severity === 'danger');
      const warnText = safetyAlerts.length
        ? `\n\n⚠️ ${safetyAlerts.map((a) => `${a.title}: ${a.detail}`).join('\n')}`
        : '';

      return {
        reply: (fa
          ? `داروی «${newMed.name}» (${newMed.dosage}) برای ${prof ? prof.name : ''} در ساعت ${newMed.times.join(' و ')} با موجودی ${newMed.stock} عدد اضافه شد!`
          : `Added ${newMed.name} (${newMed.dosage}) for ${prof ? prof.name : ''} at ${newMed.times.join(', ')} (${newMed.stock} ${newMed.unit}s in stock).`) + warnText,
        card: {
          danger: hasDanger,
          title: `${hasDanger ? '🚨 Safety Alert · ' : '💊 Added · '}${newMed.name} ${newMed.dosage}`,
          detail: `${prof ? prof.avatar + ' ' + prof.name : ''} · Active: ${newMed.activeIngredient} · ${newMed.times.join(', ')} · Stock: ${newMed.stock}`,
          viewTarget: 'meds',
          undo: () => {
            state.medications = state.medications.filter((x) => x.id !== newMed.id);
            bridge.saveAndRender();
          }
        }
      };
    }

    return { reply: action.reply || 'Done!' };
  }

  // =========================================================================
  // OFFLINE MULTILINGUAL LOCAL ACTION ENGINE (Zero API Key Needed!)
  // =========================================================================
  function runLocalEngine(rawText, photoDataUrl) {
    const bridge = B();
    const state = bridge.getState();
    const text = normalizeDigits(rawText || '').trim();
    const lower = text.toLowerCase();
    const fa = isFa() || RTL_RE.test(text);

    // 1. UI Controls by Voice/Text
    if (/senior mode|حالت سالمند|فونت درشت/i.test(lower)) {
      state.settings.seniorMode = !state.settings.seniorMode;
      bridge.saveAndRender();
      return { reply: fa ? (state.settings.seniorMode ? 'حالت سالمند (فونت درشت و خواندن صوتی) روشن شد.' : 'حالت عادی فعال شد.') : `Senior Mode is now ${state.settings.seniorMode ? 'ON' : 'OFF'}.` };
    }
    if (/dark mode|حالت شب|تم تیره/i.test(lower)) {
      state.settings.theme = state.settings.theme === 'dark' ? 'light' : 'dark';
      bridge.saveAndRender();
      return { reply: fa ? 'تم صفحه تغییر کرد.' : `Switched to ${state.settings.theme} mode.` };
    }
    if (/emergency card|کارت اورژانس|کارت اضطراری/i.test(lower)) {
      bridge.setView('emergency');
      return { reply: fa ? 'کارت اضطراری پزشکی و دامپزشکی باز شد.' : 'Opened Emergency Medical & Vet Card.' };
    }

    // 2. Pet Safety Question ("Can Milo / dog / cat eat Ibuprofen?")
    if (/(can|safe|toxic|danger|خطر|سمی|میتونه بخوره|مضر).*(dog|cat|pet|milo|max|سگ|گربه|میلو|مکس)|(dog|cat|pet|milo|max|سگ|گربه|میلو|مکس).*(ibuprofen|paracetamol|acetaminophen|panadol|tylenol|nurofen|advil|aspirin|ایبوپروفن|پانادول|تایلنول|استامینوفن|آسپرین)/i.test(lower)) {
      const matchedAlias = PERSIAN_DRUG_ALIASES.find((a) => a.re.test(lower));
      const dbEntry = matchedAlias
        ? window.AURACARE_DATA.DRUG_DB.find((d) => d.active === matchedAlias.active)
        : null;
      if (dbEntry && dbEntry.petToxic) {
        return {
          reply: fa
            ? `🚨 هشدار جدی: داروی ${dbEntry.active} برای ${dbEntry.petToxic.join(' و ')} به شدت سمی است و هرگز نباید مصرف شود! در صورت مصرف تصادفی فوراً با دامپزشک تماس بگیرید.`
            : `🚨 DANGER: ${dbEntry.active} is TOXIC to ${dbEntry.petToxic.join('s and ')}s! Never give human painkillers like ${dbEntry.brands[0]} to pets. Contact your vet immediately if ingested.`
        };
      }
    }

    // 3. Low Stock / Refill Inquiry
    if (/low stock|running low|refill|تموم|کمبود|موجودی کم|شارژ/i.test(lower) && !/add|اضافه|ثبت/.test(lower)) {
      const lows = state.medications.filter((m) => bridge.calcDaysRemaining(m) <= (m.lowStockDays || 7));
      if (!lows.length) {
        return { reply: fa ? 'عالیه! هیچ دارویی در وضعیت کمبود موجودی نیست.' : 'Great news — all household medications are well stocked right now.' };
      }
      const lines = lows.map((m) => {
        const p = bridge.getProfile(m.profileId);
        return `• ${m.name} (${p ? p.name : ''}): ${m.stock} ${m.unit} (~${bridge.calcDaysRemaining(m)}d left)`;
      });
      return {
        reply: (fa ? '📦 داروهای در حال اتمام:\n' : '📦 Medications running low:\n') + lines.join('\n'),
        card: { title: `📦 ${lows.length} Low Stock Item(s)`, detail: lows.map((x) => x.name).join(', '), viewTarget: 'refills' }
      };
    }

    // 4. Safety / Interaction Audit
    if (/interaction|safety|check.*med|تداخل|ایمنی|چک کن/i.test(lower)) {
      const alerts = bridge.analyzeSafety(state.medications);
      if (!alerts.length) {
        return { reply: fa ? '✅ هیچ تداخل دارویی، ژنریک تکراری یا خطر حیوان خانگی در داروهای فعلی دیده نشد.' : '✅ No drug interactions, duplicate generics, or pet toxicities detected across your household.' };
      }
      return {
        reply: alerts.map((a) => `⚠️ ${a.title}\n${a.detail}`).join('\n\n'),
        card: { danger: alerts.some((a) => a.severity === 'danger'), title: `🛡️ ${alerts.length} Safety Alert(s)`, detail: alerts[0].title, viewTarget: 'meds' }
      };
    }

    // 5. Today's Remaining Schedule Inquiry
    if (/what.*(take|meds|today)|امروز چه|چه قرصایی|لیست امروز/i.test(lower)) {
      const today = bridge.todayStr();
      const prof = detectProfileFromText(text);
      const pending = [];
      state.medications
        .filter((m) => !/all|همه/i.test(lower) ? (!prof || m.profileId === prof.id) : true)
        .forEach((m) => {
          (m.times || []).forEach((time) => {
            if (!state.doseLogs[`${today}_${m.id}_${time}`]) {
              const p = bridge.getProfile(m.profileId);
              pending.push(`• ${time} — ${m.name} ${m.dosage} (${p ? p.name : ''})`);
            }
          });
        });
      if (!pending.length) {
        return { reply: fa ? '🎉 تمام دوزهای امروز مصرف شده‌اند!' : '🎉 All scheduled doses for today are completed!' };
      }
      return { reply: (fa ? '☀️ داروهای باقی‌مانده امروز:\n' : '☀️ Remaining doses today:\n') + pending.join('\n') };
    }

    // 6. Add Pet or Family Profile
    if (/(add|new|create|اضافه|جدید|ثبت).*(cat|dog|pet|bird|rabbit|dad|father|son|daughter|child|kid|wife|husband|grandma|grandpa|گربه|سگ|پت|پدر|بابا|پسرم|دخترم|بچه|همسر|مادربزرگ|پدربزرگ)|(گربه|سگ|پت).*(اضافه|ثبت)/i.test(lower)) {
      const isPet = /cat|dog|pet|bird|rabbit|گربه|سگ|پت|طوطی|خرگوش/i.test(lower);
      const isSenior = /dad|father|mom|mother|grandma|grandpa|senior|پدر|بابا|مامان|مادربزرگ|پدربزرگ|سالمند/i.test(lower);
      const isChild = /child|kid|son|daughter|baby|بچه|کودک|پسرم|دخترم/i.test(lower);
      let species = 'dog';
      if (/cat|گربه/i.test(lower)) species = 'cat';
      else if (/bird|parrot|طوطی|پرنده/i.test(lower)) species = 'bird';
      else if (/rabbit|خرگوش/i.test(lower)) species = 'rabbit';

      const weightMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:kg|کیلو|lb)/i);
      const nameMatch =
        text.match(/(?:cat|dog|pet|dad|son|daughter|child|member|گربه‌ام|گربه|سگم|سگ|پدر|پسرم|دخترم)\s+(?:named\s+|called\s+|به نام\s+)?([A-Za-z\u0600-\u06FF]{2,18})/i) ||
        text.match(/add\s+([A-Za-z]{2,18})/i);
      const stopWords = ['my', 'a', 'new', 'the', 'senior', 'pet', 'رو', 'را', 'اضافه', 'کن'];
      let name = nameMatch ? nameMatch[1].trim() : '';
      if (!name || stopWords.includes(name.toLowerCase())) {
        name = isPet ? (species === 'cat' ? 'Luna' : 'Buddy') : isSenior ? 'Dad' : 'Family Member';
      }
      const breedMatch = text.match(/(persian|siamese|golden retriever|labrador|poodle|bulldog|beagle|husky|german shepherd|پرشین)/i);

      return executeAction({
        type: 'add_profile',
        _rawText: text,
        name,
        profileType: isPet ? 'pet' : isSenior ? 'senior' : isChild ? 'child' : 'adult',
        species,
        breed: breedMatch ? breedMatch[1] : '',
        weight: weightMatch ? `${weightMatch[1]} kg` : ''
      });
    }

    // 7. Log Vitals (Blood Pressure, Glucose, Weight, Temp)
    const bpMatch = text.match(/\b(\d{2,3})\s*(?:\/|over|روی)\s*(\d{2,3})\b/i);
    if (bpMatch || /blood pressure|\bbp\b|فشار\s*خون|فشار/i.test(lower)) {
      if (bpMatch) {
        return executeAction({
          type: 'log_vital',
          _rawText: text,
          vitalType: 'bp',
          value: `${bpMatch[1]}/${bpMatch[2]}`,
          unit: 'mmHg'
        });
      }
    }
    const u = bridge.getUnits ? bridge.getUnits() : { weight: 'kg', glucose: 'mmol/L', temp: '°C' };
    if (/glucose|blood sugar|قند\s*خون|قند/i.test(lower)) {
      const num = text.match(/(\d+(?:\.\d+)?)/);
      if (num) return executeAction({ type: 'log_vital', _rawText: text, vitalType: 'glucose', value: num[1], unit: u.glucose });
    }
    if (/weight|وزن|کیلو|kg|lbs?/i.test(lower) && !/(add|new|اضافه).*(cat|dog|pet|گربه|سگ)/i.test(lower)) {
      const num = text.match(/(\d+(?:\.\d+)?)\s*(?:kg|کیلو|lbs?)?/i);
      const explicitLbs = /\blbs?\b/i.test(lower);
      if (num) return executeAction({ type: 'log_vital', _rawText: text, vitalType: 'weight', value: num[1], unit: explicitLbs ? 'lbs' : u.weight });
    }
    if (/temp|fever|تب|دما/i.test(lower)) {
      const num = text.match(/(\d{2,3}(?:\.\d+)?)/);
      if (num) return executeAction({ type: 'log_vital', _rawText: text, vitalType: 'temp', value: num[1], unit: u.temp });
    }

    // 8. Log Pharmacy Price (Global Multi-Currency)
    const priceMatch = text.match(/(?:\$|a\$|c\$|nz\$|r\$|£|€|¥|₹|₺|aud|usd|gbp|eur|cad|aed|sar|try|inr|دلار|یورو|پوند|تومان)\s*(\d+(?:[.,]\d+)?)|(\d+(?:[.,]\d+)?)\s*(?:\$|£|€|¥|₹|₺|aed|sar|دلار|یورو|پوند|تومان)/i);
    if (priceMatch && /price|chemist|priceline|terrywhite|amcal|pharmacy|boots|cvs|walgreens|walmart|docmorris|darukade|nahdi|apollo|1mg|قیمت|داروخانه/i.test(lower)) {
      const val = String(priceMatch[1] || priceMatch[2]).replace(',', '.');
      const storeMatch = text.match(/(chemist warehouse|priceline|terrywhite|amcal|boots|superdrug|cvs|walgreens|walmart|goodrx|cost plus|shoppers|rexall|docmorris|shop apotheke|darukade|mosbatesabz|life pharmacy|nahdi|tata 1mg|apollo|drogasil|petbarn|chewy)/i);
      const medObj = state.medications.find(
        (m) => lower.includes(m.name.toLowerCase()) || lower.includes((m.activeIngredient || '').toLowerCase())
      );
      if (medObj) {
        return executeAction({
          type: 'log_price',
          _rawText: text,
          medName: medObj.name,
          store: storeMatch ? storeMatch[1] : (state.settings.defaultPharmacyName || 'Local Pharmacy'),
          price: Number(val)
        });
      }
    }

    // 9. Add Vaccine / Booster
    if (/vaccine|booster|flu shot|rabies|shingrix|واکسن|هاری|بوستر/i.test(lower)) {
      const dateMatch = text.match(/(\d{4}-\d{2}-\d{2})/);
      let vName = 'Annual Vaccine';
      if (/flu|آنفولانزا/i.test(lower)) vName = 'Annual Flu Vaccine';
      else if (/rabies|هاری/i.test(lower)) vName = 'Rabies Vaccine';
      else if (/c5/i.test(lower)) vName = 'C5 Dog Booster';
      else if (/covid|کرونا/i.test(lower)) vName = 'COVID-19 Booster';
      else if (/shing/i.test(lower)) vName = 'Shingrix Vaccine';
      return executeAction({
        type: 'add_vaccine',
        _rawText: text,
        name: vName,
        nextDue: dateMatch ? dateMatch[1] : ''
      });
    }

    // 10. Mark Dose Taken
    if (/(took|taken|mark.*taken|had my|had her|خوردم|خورد|مصرف شد|مصرف کرد)/i.test(lower) && !/(add|new|اضافه|ثبت کن)/i.test(lower)) {
      const matchedAlias = PERSIAN_DRUG_ALIASES.find((a) => a.re.test(lower));
      const directMed = state.medications.find(
        (m) => lower.includes(m.name.toLowerCase()) || lower.includes((m.activeIngredient || '').toLowerCase())
      );
      return executeAction({
        type: 'mark_taken',
        _rawText: text,
        medName: directMed ? directMed.name : (matchedAlias ? matchedAlias.active : '')
      });
    }

    // 11. Add Medication (Explicit command, known drug name, or photo upload!)
    const matchedAlias = PERSIAN_DRUG_ALIASES.find((a) => a.re.test(lower));
    const looksLikeMedAdd =
      !!photoDataUrl ||
      !!matchedAlias ||
      /(add|new|schedule|remind|script|escript|pill|tablet|capsule|mg|mcg|iu|اضافه|ثبت|قرص|دارو|کپسول|شربت|نسخه)/i.test(lower);

    if (looksLikeMedAdd) {
      const baseParsed = bridge.parseMedicationText(text || attachedPhotoName || 'Scanned Medication');
      if (matchedAlias) {
        const dbEntry = window.AURACARE_DATA.DRUG_DB.find((d) => d.active === matchedAlias.active);
        baseParsed.activeIngredient = matchedAlias.active;
        // Prefer exact brand mentioned in text if present
        const exactBrand = dbEntry?.brands.find((b) => lower.includes(b.toLowerCase()));
        baseParsed.name = exactBrand || matchedAlias.brand;
        if (dbEntry) {
          baseParsed.foodRule = dbEntry.foodRule;
          baseParsed.unit = dbEntry.defaultUnit;
          baseParsed.purpose = fa ? dbEntry.purposeFa : dbEntry.purpose;
          baseParsed.instructions = fa ? dbEntry.instructionFa : dbEntry.instruction;
        }
      } else if (!text && photoDataUrl) {
        baseParsed.name = attachedPhotoName ? attachedPhotoName.replace(/\.[^.]+$/, '').slice(0, 28) : 'Scanned Prescription';
        baseParsed.activeIngredient = 'Review from photo';
        baseParsed.instructions = fa
          ? 'تصویر جعبه/نسخه ضمیمه شد. برای تشخیص خودکار متن از روی عکس، کلید رایگان Gemini را در تنظیمات وارد کنید.'
          : 'Photo attached to medication card. Add a Gemini API key in ⚙️ AI settings for live Vision OCR on any photo.';
      }

      const dosageFa = text.match(/(\d+(?:\.\d+)?)\s*(?:mg|mcg|iu|ml|میلی\s*گرم|واحد)/i);
      if (dosageFa) baseParsed.dosage = dosageFa[0].replace(/میلی\s*گرم/i, 'mg').replace(/واحد/i, 'IU');

      const stockMatch = text.match(/(\d+)\s*(?:pills?|tablets?|tabs?|capsules?|chews?|pack|عدد|تا|قرص|کپسول)/i);
      if (stockMatch) baseParsed.stock = Number(stockMatch[1]);

      baseParsed.times = extractTimes(text);

      return executeAction(
        {
          type: 'add_medication',
          _rawText: text,
          ...baseParsed
        },
        photoDataUrl
      );
    }

    // Fallback helpful guide
    return {
      reply: fa
        ? 'متوجه شدم! می‌توانی هر چیزی به زبان ساده بگی یا عکس بفرستی تا خودکار ثبت کنم. مثلاً:\n• «برای مامان پانادول ۵۰۰ ساعت ۸ صبح ۲۴ تا اضافه کن»\n• «فشار مامان ۱۲۶ روی ۸۰ ثبت کن»\n• «گربه‌ام لونا ۴ کیلو اضافه کن»\n• «کدوم داروها داره تموم میشه؟»\n• یا عکس جعبه دارو / نسخه رو با دکمه 📷 بفرست!'
        : 'I can automatically add items or check safety for your household! Try saying or typing:\n• "Add Panadol 500mg for Mom at 8am and 8pm, 24 pills"\n• "Add my cat Luna, Persian, 4kg"\n• "Log Mom blood pressure 126/80"\n• "Mom took her morning Amlodipine"\n• "Can Milo take Ibuprofen?"\n• Or tap 📷 to attach a pill box / eScript photo!'
    };
  }

  // =========================================================================
  // LIVE GEMINI MULTIMODAL ENGINE (Cloudflare Worker /api/ai OR Personal BYOK)
  // =========================================================================
  async function tryGeminiMultimodal(userText, photoDataUrl) {
    const state = B().getState();
    const byokKey = (state.settings.aiApiKey || '').trim();

    const householdContext = {
      profiles: state.profiles.map((p) => ({ id: p.id, name: p.name, type: p.type, species: p.species })),
      medications: state.medications.map((m) => ({
        name: m.name,
        activeIngredient: m.activeIngredient,
        profileId: m.profileId,
        dosage: m.dosage,
        times: m.times,
        stock: m.stock
      })),
      lang: state.settings.lang
    };

    const systemInstruction = `You are AuraCare AI, a calm, accurate family, senior & pet medication assistant.
Household JSON: ${JSON.stringify(householdContext)}
Analyze the user's message (and attached photo if any: pill box, pharmacy label, eScript QR, vet prescription, or BP monitor).
Respond ONLY with valid JSON matching one of these shapes:
1) {"type":"add_medication","profileId":"...","name":"...","activeIngredient":"...","dosage":"...","unit":"tablet","qtyPerDose":1,"times":["08:00"],"frequency":"daily","foodRule":"any|with_food|before_food|empty_stomach","stock":30,"repeatsLeft":0,"scriptCode":"","purpose":"...","instructions":"..."}
2) {"type":"mark_taken","profileId":"...","medName":"..."}
3) {"type":"add_profile","name":"...","profileType":"adult|senior|child|pet","species":"dog|cat","breed":"...","weight":"..."}
4) {"type":"log_vital","profileId":"...","vitalType":"bp|glucose|weight|temp","value":"126/80","unit":"mmHg"}
5) {"type":"add_vaccine","profileId":"...","name":"...","nextDue":"YYYY-MM-DD"}
6) {"type":"log_price","medName":"...","store":"...","price":12.99}
7) {"type":"answer","reply":"concise helpful reply in the user's language"}`;

    let imageBase64 = '';
    let imageMime = 'image/jpeg';
    if (photoDataUrl) {
      const [meta, b64] = photoDataUrl.split(',');
      imageMime = (meta.match(/data:(.*?);/) || [])[1] || 'image/jpeg';
      imageBase64 = b64 || '';
    }

    const promptText = userText || 'Extract medication or health info from this photo and add it.';

    // Path A: Server-side Cloudflare Worker Gemini proxy (no key needed by user!)
    if (!byokKey && window.AuraCareCloud) {
      try {
        const res = await window.AuraCareCloud.callCloudGemini({
          prompt: promptText,
          systemInstruction,
          imageBase64: imageBase64 || undefined,
          imageMime: imageBase64 ? imageMime : undefined
        });
        if (res && res.ok && res.text) {
          const jsonMatch = res.text.match(/\{[\s\S]*\}/);
          if (jsonMatch) {
            const action = JSON.parse(jsonMatch[0]);
            action._rawText = userText;
            if (action.type === 'answer') return { reply: action.reply, engine: `✨ Gemini (${res.model || 'Cloud'})` };
            const out = executeAction(action, photoDataUrl);
            out.engine = `✨ Gemini (${res.model || 'Cloud'})`;
            return out;
          }
          return { reply: res.text, engine: '✨ Gemini' };
        }
      } catch (e) {
        console.warn('Cloud Gemini fallback to built-in engine:', e);
      }
      return null;
    }

    // Path B: User's own BYOK Gemini API key in Settings
    if (!byokKey) return null;
    const parts = [{ text: `${systemInstruction}\n\nUser message: ${promptText}` }];
    if (imageBase64) {
      parts.push({ inline_data: { mime_type: imageMime, data: imageBase64 } });
    }
    const models = ['gemini-2.5-flash-lite', 'gemini-2.5-flash', 'gemini-2.0-flash'];
    for (const model of models) {
      try {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(byokKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ contents: [{ parts }] })
          }
        );
        if (!res.ok) continue;
        const data = await res.json();
        const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
        const jsonMatch = raw.match(/\{[\s\S]*\}/);
        if (!jsonMatch) continue;
        const action = JSON.parse(jsonMatch[0]);
        action._rawText = userText;
        if (action.type === 'answer') return { reply: action.reply, engine: `✨ Gemini (${model})` };
        const out = executeAction(action, photoDataUrl);
        out.engine = `✨ Gemini (${model})`;
        return out;
      } catch (e) {
        console.warn(`BYOK ${model} failed:`, e);
      }
    }
    return null;
  }

  // =========================================================================
  // UI RENDERING & INTERACTION
  // =========================================================================
  function mountUI() {
    if (document.getElementById('aiDrawer')) return;

    const fab = document.createElement('button');
    fab.type = 'button';
    fab.id = 'aiFab';
    fab.className = 'ai-fab';
    fab.innerHTML = `<span class="ai-fab-pulse"></span><span>✨</span><span id="aiFabText">Aura AI</span>`;
    fab.onclick = openDrawer;
    document.body.appendChild(fab);

    const backdrop = document.createElement('div');
    backdrop.id = 'aiDrawerBackdrop';
    backdrop.className = 'ai-drawer-backdrop';
    backdrop.onclick = closeDrawer;
    document.body.appendChild(backdrop);

    const drawer = document.createElement('aside');
    drawer.id = 'aiDrawer';
    drawer.className = 'ai-drawer';
    drawer.innerHTML = `
      <div class="ai-head">
        <div class="ai-head-left">
          <div class="ai-avatar">✨</div>
          <div>
            <div class="ai-head-title" id="aiTitle">AuraCare AI</div>
            <div class="ai-head-sub" id="aiSubtitle">Voice · Photo · Auto-Add</div>
          </div>
        </div>
        <div class="ai-head-actions">
          <button type="button" class="ai-icon-btn active" id="aiBtnTts" title="Spoken voice replies">🔊</button>
          <button type="button" class="ai-icon-btn" id="aiBtnConfig" title="AI Vision Key">⚙️</button>
          <button type="button" class="ai-icon-btn" id="aiBtnClear" title="Clear chat">🧹</button>
          <button type="button" class="ai-icon-btn" id="aiBtnClose" title="Close">✕</button>
        </div>
      </div>

      <div class="ai-mode-bar">
        <div class="ai-mode-switch">
          <button type="button" class="ai-mode-btn" id="aiModeBuiltin" data-mode="builtin">⚡ Built-in (Offline)</button>
          <button type="button" class="ai-mode-btn" id="aiModeGemini" data-mode="gemini">✨ Gemini AI</button>
        </div>
        <span class="ai-mode-status" id="aiModeStatus">Auto-Fallback Ready</span>
      </div>

      <div class="ai-config-bar" id="aiConfigBar">
        <div style="font-weight:600">🤖 Live Gemini Vision &amp; Smart NLU (Optional)</div>
        <div style="color:var(--text-muted)">Offline Voice + Auto-Add works 100% free without a key. Add a Gemini API key to read real photos of pill boxes &amp; scripts:</div>
        <div style="display:flex; gap:0.4rem">
          <input type="password" class="input" id="aiKeyInput" placeholder="AIza... (stored locally)" style="padding:0.4rem 0.6rem; font-size:0.8rem" />
          <button type="button" class="btn btn-sm btn-primary" id="aiSaveKeyBtn">Save</button>
        </div>
      </div>

      <div class="ai-chips" id="aiChips"></div>

      <div class="ai-messages" id="aiMessages"></div>

      <div class="ai-composer-wrap">
        <div class="ai-voice-banner" id="aiVoiceBanner">
          <span>🎙️ Listening... Speak naturally</span>
          <button type="button" class="btn btn-sm btn-danger" id="aiStopVoiceBtn">Stop</button>
        </div>
        <div class="ai-attach-preview" id="aiAttachPreview">
          <img id="aiAttachImg" alt="Attached photo" />
          <span id="aiAttachName" style="flex:1; overflow:hidden; text-overflow:ellipsis; white-space:nowrap"></span>
          <button type="button" class="btn btn-sm btn-ghost" id="aiRemoveAttach">✕</button>
        </div>
        <div class="ai-composer">
          <label class="ai-composer-btn" for="aiPhotoInput" title="Attach photo or gallery screenshot">📷</label>
          <input type="file" id="aiPhotoInput" accept="image/*" style="display:none" />
          <button type="button" class="ai-composer-btn" id="aiMicBtn" title="Voice input">🎙️</button>
          <textarea id="aiInput" class="ai-input" rows="1" placeholder="Say or type anything... e.g. Add Panadol 500mg for Mom at 8am"></textarea>
          <button type="button" class="ai-send-btn" id="aiSendBtn" title="Send">↑</button>
        </div>
      </div>
    `;
    document.body.appendChild(drawer);

    // Wire top header AI button if present
    const topBtn = document.getElementById('btnTopAI');
    if (topBtn) topBtn.onclick = openDrawer;

    // Wire drawer controls
    document.getElementById('aiBtnClose').onclick = closeDrawer;
    const syncTtsBtn = () => {
      const on = isTtsOn();
      const b = document.getElementById('aiBtnTts');
      if (b) {
        b.classList.toggle('active', on);
        b.textContent = on ? '🔊' : '🔇';
      }
    };
    syncTtsBtn();
    document.getElementById('aiBtnTts').onclick = () => {
      ttsEnabled = !isTtsOn();
      syncTtsBtn();
      if (!ttsEnabled && 'speechSynthesis' in window) window.speechSynthesis.cancel();
    };
    document.getElementById('aiBtnConfig').onclick = () => {
      const bar = document.getElementById('aiConfigBar');
      bar.classList.toggle('open');
      document.getElementById('aiKeyInput').value = B().getState().settings.aiApiKey || '';
    };
    document.getElementById('aiSaveKeyBtn').onclick = () => {
      B().getState().settings.aiApiKey = document.getElementById('aiKeyInput').value.trim();
      B().saveAndRender();
      B().toast('AI Vision API key saved locally!');
      document.getElementById('aiConfigBar').classList.remove('open');
    };
    document.getElementById('aiBtnClear').onclick = () => {
      messages = [];
      seedWelcome();
      renderMessages();
    };

    // AI Engine Mode Switch (Built-in Offline vs Live Gemini)
    document.querySelectorAll('.ai-mode-btn').forEach((btn) => {
      btn.onclick = () => {
        aiEngineMode = btn.dataset.mode;
        localStorage.setItem('auracare_ai_mode', aiEngineMode);
        refreshChips();
        B().toast(aiEngineMode === 'gemini' ? '✨ Switched to Gemini AI (with offline fallback)' : '⚡ Switched to Built-in Offline AI');
      };
    });

    // Photo input (compressed to keep storage & cloud sync fast!)
    document.getElementById('aiPhotoInput').onchange = async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      attachedPhotoName = file.name;
      const compressed = B()?.compressImageFile ? await B().compressImageFile(file) : null;
      if (compressed) {
        attachedPhoto = compressed;
        document.getElementById('aiAttachImg').src = attachedPhoto;
        document.getElementById('aiAttachName').textContent = file.name;
        document.getElementById('aiAttachPreview').classList.add('show');
      } else {
        const r = new FileReader();
        r.onload = () => {
          attachedPhoto = r.result;
          document.getElementById('aiAttachImg').src = attachedPhoto;
          document.getElementById('aiAttachName').textContent = file.name;
          document.getElementById('aiAttachPreview').classList.add('show');
        };
        r.readAsDataURL(file);
      }
      e.target.value = '';
    };

    document.getElementById('aiRemoveAttach').onclick = clearAttachment;

    // Voice input
    document.getElementById('aiMicBtn').onclick = toggleVoiceInput;
    document.getElementById('aiStopVoiceBtn').onclick = stopVoiceInput;

    // Send message
    document.getElementById('aiSendBtn').onclick = handleSend;
    const input = document.getElementById('aiInput');
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        handleSend();
      }
    });

    seedWelcome();
    refreshChips();
    renderMessages();
  }

  function clearAttachment() {
    attachedPhoto = '';
    attachedPhotoName = '';
    document.getElementById('aiAttachPreview')?.classList.remove('show');
  }

  function seedWelcome() {
    const fa = isFa();
    messages.push({
      role: 'bot',
      text: fa
        ? 'سلام! من دستیار هوشمند AuraCare هستم ✨\nبا صدا (🎙️)، عکس (📷) یا متن هر چی بخوای بگو تا خودکار ثبتش کنم — دارو، پت یا عضو جدید، فشار خون، واکسن، یا چک کردن تداخل و موجودی!'
        : 'Hi! I’m AuraCare AI ✨\nSpeak (🎙️), snap a photo (📷), or type anything — I’ll automatically add medications, family/pets, vitals, vaccines, check generic duplicates, or answer safety questions.'
    });
  }

  function refreshChips() {
    const chipsEl = document.getElementById('aiChips');
    if (!chipsEl) return;
    const fa = isFa();
    const fabText = document.getElementById('aiFabText');
    if (fabText) fabText.textContent = fa ? 'دستیار هوشمند' : 'Aura AI';
    const titleEl = document.getElementById('aiTitle');
    if (titleEl) titleEl.textContent = fa ? 'دستیار هوشمند AuraCare' : 'AuraCare AI';
    const subEl = document.getElementById('aiSubtitle');
    if (subEl) subEl.textContent = fa ? 'صدا · عکس · ثبت خودکار' : 'Voice · Photo · Auto-Add';
    const inputEl = document.getElementById('aiInput');
    if (inputEl) {
      inputEl.placeholder = fa
        ? 'بگو، عکس بفرست یا بنویس... (دارو، پت، فشار خون)'
        : 'Say, snap photo, or type... (med, pet, BP)';
    }

    const bBtn = document.getElementById('aiModeBuiltin');
    const gBtn = document.getElementById('aiModeGemini');
    const stEl = document.getElementById('aiModeStatus');
    if (bBtn) bBtn.classList.toggle('active', aiEngineMode === 'builtin');
    if (gBtn) gBtn.classList.toggle('active', aiEngineMode === 'gemini');
    if (stEl) {
      const serverReady = window.AuraCareCloud?.isGeminiServerReady?.();
      const hasByok = !!(B()?.getState()?.settings?.aiApiKey || '').trim();
      if (aiEngineMode === 'builtin') {
        stEl.textContent = fa ? 'آفلاین و آنی' : 'Offline · Instant';
      } else if (serverReady || hasByok) {
        stEl.textContent = fa ? '🟢 Gemini متصل' : '🟢 Gemini Live';
      } else {
        stEl.textContent = fa ? '⚡ آماده (خودکار)' : '⚡ Auto-Fallback';
      }
    }

    const isUS = (B()?.getState()?.settings?.region || window.AURACARE_EDITION) === 'US';
    const presets = fa
      ? [
          { label: '💊 افزودن دارو', text: isUS ? 'برای مامان تایلنول ۵۰۰ ساعت ۸ صبح و ۸ شب ۲۴ تا اضافه کن' : 'برای مامان پانادول ۵۰۰ ساعت ۸ صبح و ۸ شب ۲۴ تا اضافه کن' },
          { label: '🐾 افزودن پت', text: 'گربه‌ام لونا پرشین ۴ کیلو اضافه کن' },
          { label: '🩺 ثبت فشار خون', text: 'فشار خون مامان ۱۲۶ روی ۸۰ ثبت کن' },
          { label: '⚠️ چک تداخل و ژنریک', text: 'تداخل دارویی چک کن' },
          { label: '📦 کمبود موجودی', text: 'کدوم داروها داره تموم میشه؟' },
          { label: '🐶 ایمنی دارو برای پت', text: 'آیا ایبوپروفن برای سگ خطرناکه؟' }
        ]
      : isUS
        ? [
            { label: '💊 Add Med', text: 'Add Tylenol 500mg for Mom at 8am and 8pm, 24 pills' },
            { label: '🐾 Add Pet', text: 'Add my cat Luna, Persian cat, 9 lbs' },
            { label: '🩺 Log BP', text: 'Log Mom blood pressure 126/80' },
            { label: '✅ Mark Taken', text: 'Mom took her morning Glucophage' },
            { label: '📦 Low Stock', text: "What's running low?" },
            { label: '🐶 Pet Safety', text: 'Can Max take Advil Ibuprofen?' }
          ]
        : [
            { label: '💊 Add Med', text: 'Add Panadol 500mg for Mom at 8am and 8pm, 24 pills' },
            { label: '🐾 Add Pet', text: 'Add my cat Luna, Persian cat, 4kg' },
            { label: '🩺 Log BP', text: 'Log Mom blood pressure 126/80' },
            { label: '✅ Mark Taken', text: 'Mom took her morning Diabex' },
            { label: '📦 Low Stock', text: "What's running low?" },
            { label: '🐶 Pet Safety', text: 'Can Milo take Ibuprofen?' }
          ];

    chipsEl.innerHTML = presets
      .map((p, i) => `<button type="button" class="ai-chip" data-chip-idx="${i}">${B().esc(p.label)}</button>`)
      .join('');
    chipsEl.querySelectorAll('.ai-chip').forEach((btn) => {
      btn.onclick = () => {
        document.getElementById('aiInput').value = presets[Number(btn.dataset.chipIdx)].text;
        handleSend();
      };
    });
  }

  function renderMessages() {
    const wrap = document.getElementById('aiMessages');
    if (!wrap) return;
    const esc = B().esc;
    wrap.innerHTML = messages
      .map((m, idx) => {
        const rtl = RTL_RE.test(m.text || '');
        const dirAttr = rtl ? 'dir="rtl" style="text-align:right"' : 'dir="ltr" style="text-align:left"';
        return `
          <div class="ai-msg ${m.role}">
            <div class="ai-bubble" ${dirAttr}>${m.photo ? `<img src="${m.photo}" class="ai-msg-img" alt="Attached" />` : ''}${esc(m.text)}</div>
            ${m.card ? `
              <div class="ai-action-card ${m.card.danger ? 'danger' : ''}">
                <div class="ai-action-head"><span>${esc(m.card.title)}</span></div>
                <div style="color:var(--text-secondary)">${esc(m.card.detail)}</div>
                <div class="ai-action-btns">
                  ${m.card.viewTarget ? `<button type="button" class="btn btn-sm" data-ai-goto="${m.card.viewTarget}">Open →</button>` : ''}
                  ${m.card.undo && !m.card.undone ? `<button type="button" class="btn btn-sm btn-ghost" data-ai-undo="${idx}">↩ Undo</button>` : ''}
                  ${m.card.undone ? `<span class="pill-chip">Undone</span>` : ''}
                </div>
              </div>
            ` : ''}
          </div>
        `;
      })
      .join('');

    wrap.querySelectorAll('[data-ai-goto]').forEach((btn) => {
      btn.onclick = () => {
        B().setView(btn.dataset.aiGoto);
        closeDrawer();
      };
    });
    wrap.querySelectorAll('[data-ai-undo]').forEach((btn) => {
      btn.onclick = () => {
        const item = messages[Number(btn.dataset.aiUndo)];
        if (item?.card?.undo && !item.card.undone) {
          item.card.undo();
          item.card.undone = true;
          B().toast('Action undone.');
          renderMessages();
        }
      };
    });

    wrap.scrollTop = wrap.scrollHeight;
  }

  async function handleSend() {
    if (isSending) return;
    const input = document.getElementById('aiInput');
    const sendBtn = document.getElementById('aiSendBtn');
    const text = (input.value || '').trim();
    const photo = attachedPhoto;
    if (!text && !photo) return;

    isSending = true;
    if (sendBtn) { sendBtn.disabled = true; sendBtn.textContent = '…'; }
    messages.push({ role: 'user', text: text || '📷 Sent a photo', photo });
    input.value = '';
    clearAttachment();
    const thinkingIdx = messages.push({ role: 'bot', text: isFa() ? '⏳ در حال بررسی...' : '⏳ Analyzing...' }) - 1;
    renderMessages();

    try {
      // Dual AI Routing: Built-in Offline OR Live Gemini (Cloudflare Worker / BYOK) with seamless fallback
      let result = null;
      if (aiEngineMode === 'gemini') {
        result = await tryGeminiMultimodal(text, photo);
      }
      if (!result) {
        result = runLocalEngine(text, photo);
      }
      messages[thinkingIdx] = { role: 'bot', text: result.reply, card: result.card || null };
      renderMessages();
      speakIfEnabled(result.reply);
    } finally {
      isSending = false;
      if (sendBtn) { sendBtn.disabled = false; sendBtn.textContent = '↑'; }
    }
  }

  // =========================================================================
  // VOICE INPUT (Web Speech API)
  // =========================================================================
  function toggleVoiceInput() {
    if (isRecording) {
      stopVoiceInput();
      return;
    }
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      B().toast('Voice recognition requires Chrome, Edge, or Safari.');
      return;
    }
    try {
      recognition = new SpeechRec();
      const lang = B().getState().settings.lang || 'en';
      recognition.lang = SPEECH_LOCALES[lang] || 'en-AU';
      recognition.interimResults = true;
      recognition.continuous = false;

      isRecording = true;
      document.getElementById('aiMicBtn').classList.add('recording');
      document.getElementById('aiVoiceBanner').classList.add('recording');

      let finalTranscript = '';
      recognition.onresult = (event) => {
        let interim = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const chunk = event.results[i][0].transcript;
          if (event.results[i].isFinal) finalTranscript += chunk;
          else interim += chunk;
        }
        document.getElementById('aiInput').value = (finalTranscript + interim).trim();
      };

      recognition.onerror = (event) => {
        const err = event && event.error ? String(event.error) : '';
        stopVoiceInput();
        if (err === 'not-allowed' || err === 'service-not-allowed') {
          B().toast('🎙️ Microphone permission denied. Allow Microphone for AuraCare in Settings.');
        } else if (err === 'no-speech') {
          B().toast('🎙️ No speech detected. Please speak clearly and try again.');
        } else {
          B().toast('Could not capture voice' + (err ? ` (${err})` : '') + '. Check microphone permission.');
        }
      };

      recognition.onend = () => {
        const hadText = (document.getElementById('aiInput').value || '').trim();
        stopVoiceInput();
        if (hadText) handleSend();
      };

      recognition.start();
    } catch (_) {
      stopVoiceInput();
    }
  }

  function stopVoiceInput() {
    isRecording = false;
    try { recognition?.stop(); } catch (_) {}
    document.getElementById('aiMicBtn')?.classList.remove('recording');
    document.getElementById('aiVoiceBanner')?.classList.remove('recording');
  }

  function openDrawer() {
    isOpen = true;
    refreshChips();
    document.getElementById('aiDrawer')?.classList.add('open');
    document.getElementById('aiDrawerBackdrop')?.classList.add('open');
    document.getElementById('aiFab')?.classList.add('hidden');
    setTimeout(() => document.getElementById('aiInput')?.focus(), 200);
  }

  function closeDrawer() {
    isOpen = false;
    stopVoiceInput();
    document.getElementById('aiDrawer')?.classList.remove('open');
    document.getElementById('aiDrawerBackdrop')?.classList.remove('open');
    document.getElementById('aiFab')?.classList.remove('hidden');
  }

  window.AuraCareAI = {
    open: openDrawer,
    close: closeDrawer,
    refresh: refreshChips
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mountUI);
  } else {
    mountUI();
  }
})();
