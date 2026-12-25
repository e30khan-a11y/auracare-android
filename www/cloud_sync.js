/* ==========================================================================
   AuraCare — Gmail (Google OAuth) Sign-In, Cloudflare D1 Cloud Sync & Gemini API
   ========================================================================== */

(function () {
  'use strict';

  // Bridge Google OAuth callback from system browser back into standalone AuraCare Android app
  if (
    window.location.search.includes('app_auth=1') &&
    (window.location.hash.includes('access_token=') || window.location.search.includes('code='))
  ) {
    window.location.replace('app.auracare.global://auth-callback' + window.location.search + window.location.hash);
    return;
  }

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
    const isNativeApp = !!(window.Capacitor && typeof window.Capacitor.isNativePlatform === 'function' && window.Capacitor.isNativePlatform());
    if (isNativeApp && window.Capacitor.Plugins && window.Capacitor.Plugins.App && sb) {
      window.Capacitor.Plugins.App.addListener('appUrlOpen', async (event) => {
        const url = (event && event.url) || '';
        if (!url.startsWith('app.auracare.global://')) return;
        try {
          const hashPart = url.split('#')[1] || '';
          const hashParams = new URLSearchParams(hashPart);
          const access_token = hashParams.get('access_token');
          const refresh_token = hashParams.get('refresh_token');
          if (access_token && refresh_token) {
            const { data } = await sb.auth.setSession({ access_token, refresh_token });
            if (data && data.session) await handleSession(data.session, true);
            return;
          }
          const queryPart = (url.split('?')[1] || '').split('#')[0];
          const code = new URLSearchParams(queryPart).get('code');
          if (code && typeof sb.auth.exchangeCodeForSession === 'function') {
            const { data } = await sb.auth.exchangeCodeForSession(code);
            if (data && data.session) await handleSession(data.session, true);
          }
        } catch (_) {}
      });
    }
  }

  const CARE_GOOGLE_SVG = '<svg width="15" height="15" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>';

  function updateSyncBadgeUI() {
    const btn = document.getElementById('btnAccountTop');
    const syncPill = document.getElementById('syncStatusPill');
    const lang = B()?.getState()?.settings?.lang || 'en';
    const isFa = lang === 'fa';

    if (currentSession && currentSession.user) {
      const email = currentSession.user.email || '';
      const meta = currentSession.user.user_metadata || {};
      const name = meta.full_name || meta.name || email.split('@')[0];
      const pic = meta.avatar_url || meta.picture || '';
      const initials = name.split(/[\s._-]+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('') || email.slice(0, 2).toUpperCase();
      if (btn) {
        btn.classList.add('signed-in');
        const avatarHtml = pic
          ? `<img src="${pic}" alt="${initials}" style="width:22px;height:22px;border-radius:50%;object-fit:cover;display:block;" onerror="this.outerHTML='<span style=\\'width:22px;height:22px;border-radius:50%;background:var(--accent);color:#fff;display:inline-flex;align-items:center;justify-content:center;font-weight:800;font-size:0.7rem;\\'>${initials}</span>'" />`
          : `<span style="width:22px;height:22px;border-radius:50%;background:var(--accent);color:#fff;display:inline-flex;align-items:center;justify-content:center;font-weight:800;font-size:0.7rem;">${initials}</span>`;
        btn.innerHTML = `${avatarHtml} <span class="hide-xs" id="accountTopLabel">${name.slice(0, 12)}</span>`;
      }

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
      if (btn) {
        btn.classList.remove('signed-in');
        btn.innerHTML = `${CARE_GOOGLE_SVG} <span class="hide-xs" id="accountTopLabel">${isFa ? 'ورود با Google' : 'Sign In'}</span>`;
      }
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
    const isNativeApp = !!(window.Capacitor && typeof window.Capacitor.isNativePlatform === 'function' && window.Capacitor.isNativePlatform());
    if (isNativeApp) {
      const redirectTo = 'app.auracare.global://auth-callback';
      const { data, error } = await sb.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo, skipBrowserRedirect: true }
      });
      if (error) {
        B().toast(`Google sign-in error: ${error.message}`);
        return { error: error.message };
      }
      if (data && data.url) {
        window.open(data.url, '_system');
      }
      return { ok: true };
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
