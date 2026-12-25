/* ==========================================================================
   AuraCare — Gmail (Google OAuth) Sign-In, Cloudflare D1 Cloud Sync & Gemini API
   ========================================================================== */

(function () {
  'use strict';

  const SUPABASE_URL = 'https://zhpypstnadeqqhffkehl.supabase.co';
  const SUPABASE_ANON_KEY = 'sb_publishable_u92G31bcbp32yJPkVpE2-Q_FAWo3aNX';
  const WORKER_URL = 'https://auracare-api.aurafinance.workers.dev';

  let sb = null;
  let currentSession = null;
  let syncStatus = 'local'; // 'local' | 'syncing' | 'synced' | 'error'
  let lastSyncedAt = null;
  let pushTimer = null;
  let geminiServerReady = null;

  function B() {
    return window.AuraCareBridge;
  }

  function initSupabase() {
    if (window.supabase && typeof window.supabase.createClient === 'function') {
      sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
    }
  }

  function updateSyncBadgeUI() {
    const lbl = document.getElementById('accountTopLabel');
    const btn = document.getElementById('btnAccountTop');
    const syncPill = document.getElementById('syncStatusPill');
    const lang = B()?.getState()?.settings?.lang || 'en';
    const isFa = lang === 'fa';

    if (currentSession && currentSession.user) {
      const email = currentSession.user.email || '';
      const meta = currentSession.user.user_metadata || {};
      const name = meta.full_name || meta.name || email.split('@')[0];
      if (lbl) lbl.textContent = name.slice(0, 14);
      if (btn) btn.classList.add('signed-in');

      if (syncPill) {
        syncPill.style.display = 'inline-flex';
        if (syncStatus === 'syncing') {
          syncPill.textContent = isFa ? '☁️ همگام‌سازی...' : '☁️ Syncing...';
        } else if (syncStatus === 'synced') {
          syncPill.textContent = isFa ? '☁️ سینک شد' : '☁️ Synced';
        } else if (syncStatus === 'error') {
          syncPill.textContent = isFa ? '⚠️ آفلاین' : '⚠️ Offline';
        }
      }
    } else {
      if (lbl) lbl.textContent = isFa ? 'ورود با Gmail' : 'Gmail Sync';
      if (btn) btn.classList.remove('signed-in');
      if (syncPill) syncPill.style.display = 'none';
    }
  }

  async function pullFromCloud() {
    if (!currentSession?.access_token) return false;
    syncStatus = 'syncing';
    updateSyncBadgeUI();
    try {
      const res = await fetch(`${WORKER_URL}/api/sync`, {
        headers: { Authorization: `Bearer ${currentSession.access_token}` }
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (data.found && data.payload && data.payload.profiles && data.payload.medications) {
        const localState = B().getState();
        const localKey = localState?.settings?.aiApiKey || '';
        const merged = data.payload;
        if (merged.settings) {
          merged.settings.aiApiKey = localKey;
          merged.settings.accountEmail = currentSession.user.email || '';
        }
        B().replaceState(merged, true);
        lastSyncedAt = data.updatedAt || new Date().toISOString();
        syncStatus = 'synced';
        updateSyncBadgeUI();
        B().toast(`☁️ Cloud synced (${currentSession.user.email})`);
        return true;
      } else {
        // First sign-in on this account -> push current local household to cloud
        await pushToCloudNow();
        return true;
      }
    } catch (e) {
      console.warn('AuraCare cloud pull error:', e);
      syncStatus = 'error';
      updateSyncBadgeUI();
      return false;
    }
  }

  async function pushToCloudNow() {
    if (!currentSession?.access_token) return false;
    syncStatus = 'syncing';
    updateSyncBadgeUI();
    try {
      const payload = B().getState();
      const res = await fetch(`${WORKER_URL}/api/sync`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${currentSession.access_token}`
        },
        body: JSON.stringify({ payload })
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      lastSyncedAt = data.updatedAt || new Date().toISOString();
      syncStatus = 'synced';
      updateSyncBadgeUI();
      return true;
    } catch (e) {
      console.warn('AuraCare cloud push error:', e);
      syncStatus = 'error';
      updateSyncBadgeUI();
      return false;
    }
  }

  function schedulePush() {
    if (!currentSession?.access_token) return;
    clearTimeout(pushTimer);
    pushTimer = setTimeout(() => {
      pushToCloudNow();
    }, 1400);
  }

  async function signInWithGoogle() {
    if (!sb) {
      B().toast('Auth SDK is loading. Please try again in a moment.');
      return { error: 'SDK_NOT_READY' };
    }
    const redirectTo = window.location.origin + window.location.pathname;
    const { error } = await sb.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo }
    });
    if (error) {
      B().toast(`Google sign-in error: ${error.message}`);
      return { error: error.message };
    }
    return { ok: true };
  }

  async function signInWithEmail(email, password) {
    if (!sb) return { error: 'Auth SDK not ready' };
    const { data: signInData, error: signInErr } = await sb.auth.signInWithPassword({ email, password });
    if (!signInErr && signInData.session) {
      await handleSession(signInData.session, true);
      return { ok: true };
    }
    const { data: signUpData, error: signUpErr } = await sb.auth.signUp({
      email,
      password,
      options: { emailRedirectTo: window.location.origin + window.location.pathname }
    });
    if (signUpErr) return { error: signUpErr.message || signInErr?.message || 'Sign in failed' };
    if (signUpData.session) {
      await handleSession(signUpData.session, true);
      return { ok: true };
    }
    return { ok: true, confirmEmail: true };
  }

  async function signOut() {
    if (sb) await sb.auth.signOut().catch(() => {});
    currentSession = null;
    syncStatus = 'local';
    lastSyncedAt = null;
    if (B()) {
      B().getState().settings.accountEmail = '';
      B().saveOnlyLocal();
      B().render();
    }
    updateSyncBadgeUI();
    B()?.toast('Signed out. Local data remains safe on this device.');
  }

  async function syncSubscriptionStatus() {
    if (!currentSession?.access_token) return;
    try {
      const res = await fetch(`${WORKER_URL}/api/me`, {
        headers: { Authorization: `Bearer ${currentSession.access_token}` }
      });
      if (!res.ok) return;
      const data = await res.json();
      if (data && typeof data.isPro === 'boolean' && B()) {
        const st = B().getState();
        if (data.isPro && !st.settings.isPro) {
          st.settings.isPro = true;
          B().saveOnlyLocal();
          B().render();
        }
      }
    } catch (_) {}
  }

  async function handleSession(session, shouldPull = false) {
    const prevId = currentSession?.user?.id || null;
    currentSession = session || null;
    if (currentSession?.user?.email && B()) {
      B().getState().settings.accountEmail = currentSession.user.email;
      B().saveOnlyLocal();
    }
    updateSyncBadgeUI();
    if (currentSession && (shouldPull || currentSession.user.id !== prevId)) {
      await pullFromCloud();
      await syncSubscriptionStatus();
    }
  }

  async function checkServerHealth() {
    try {
      const res = await fetch(`${WORKER_URL}/api/health`);
      if (res.ok) {
        const data = await res.json();
        geminiServerReady = !!data.geminiConfigured;
        window.AuraCareAI?.refresh?.();
      }
    } catch (_) {
      geminiServerReady = false;
    }
  }

  async function callCloudGemini({ prompt, systemInstruction, imageBase64, imageMime, audioBase64, audioMime }) {
    const headers = { 'Content-Type': 'application/json' };
    if (currentSession?.access_token) {
      headers.Authorization = `Bearer ${currentSession.access_token}`;
    }
    const res = await fetch(`${WORKER_URL}/api/ai`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ prompt, systemInstruction, imageBase64, imageMime, audioBase64, audioMime })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return { ok: false, error: data.error || `HTTP_${res.status}`, message: data.message || '' };
    }
    return { ok: true, text: data.text || '', model: data.model || 'gemini' };
  }

  async function sendFeedback(rating, message) {
    try {
      await fetch(`${WORKER_URL}/api/feedback`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rating,
          message,
          email: currentSession?.user?.email || B()?.getState()?.settings?.accountEmail || 'guest'
        })
      });
    } catch (_) {}
  }

  window.AuraCareCloud = {
    WORKER_URL,
    signInWithGoogle,
    signInWithEmail,
    signOut,
    pullFromCloud,
    pushToCloudNow,
    schedulePush,
    callCloudGemini,
    sendFeedback,
    updateSyncBadgeUI,
    isGeminiServerReady: () => geminiServerReady,
    getInfo: () => ({
      signedIn: !!(currentSession && currentSession.user),
      email: currentSession?.user?.email || '',
      name: currentSession?.user?.user_metadata?.full_name || currentSession?.user?.email?.split('@')[0] || '',
      syncStatus,
      lastSyncedAt
    })
  };

  function boot() {
    initSupabase();
    checkServerHealth();
    if (!sb) {
      updateSyncBadgeUI();
      return;
    }
    sb.auth.getSession().then(({ data }) => {
      if (data?.session) handleSession(data.session, true);
      else updateSyncBadgeUI();
    });
    sb.auth.onAuthStateChange((_event, session) => {
      handleSession(session, true);
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
