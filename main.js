/**
 * UmbraOS Landing Page — Interactive Controller
 * Vanilla JS, Zero Framework, High Performance
 */

document.addEventListener('DOMContentLoaded', () => {
  // ----------------------------------------------------
  // 1. Elements Selection
  // ----------------------------------------------------
  const navLinks = document.querySelectorAll('.nav-link');
  const showcaseSections = document.querySelectorAll('.module-showcase');

  const statusOrb = document.getElementById('statusOrb');
  const dockInput = document.getElementById('dockInput');
  const dockSend = document.getElementById('dockSend');
  const chipMention = document.getElementById('chipMention');
  const chipAgent = document.getElementById('chipAgent');
  const chipAuto = document.getElementById('chipAuto');
  const chipScan = document.getElementById('chipScan');

  const aiBubble = document.getElementById('aiBubble');
  const aiBubbleTitle = document.getElementById('aiBubbleTitle');
  const aiBubbleBadge = document.getElementById('aiBubbleBadge');
  const aiBubbleBody = document.getElementById('aiBubbleBody');
  const aiBubbleClose = document.getElementById('aiBubbleClose');

  const signInBtn = document.getElementById('signInBtn');
  const signInModal = document.getElementById('signInModal');
  const modalClose = document.getElementById('modalClose');
  const signInForm = document.getElementById('signInForm');

  const downloadBtn = document.getElementById('downloadBtn');
  const downloadModal = document.getElementById('downloadModal');
  const downloadModalClose = document.getElementById('downloadModalClose');
  const downloadItems = document.querySelectorAll('.download-item');

  const demoBtn = document.getElementById('demoBtn');
  const demoModal = document.getElementById('demoModal');
  const demoModalClose = document.getElementById('demoModalClose');
  const modalVideo = document.getElementById('modalVideo');
  const bgVideo = document.getElementById('bgVideo');

  const startChatHeroBtn = document.getElementById('startChatHeroBtn');
  const promptChips = document.querySelectorAll('.prompt-chip');

  // ----------------------------------------------------
  // Supabase auth — clean, single-backend setup
  // Config: supabase-config.js  •  Schema: supabase/schema.sql  •  Docs: SUPABASE.md
  // ----------------------------------------------------
  const umbraSupabase = window.UMBRA_SUPABASE || {};
  const supabaseClient = (window.supabase && umbraSupabase.url && umbraSupabase.anonKey)
    ? window.supabase.createClient(umbraSupabase.url, umbraSupabase.anonKey, {
        auth: {
          flowType: 'pkce',
          detectSessionInUrl: true,
          persistSession: true,
          autoRefreshToken: true,
        }
      })
    : null;

  const signInErrorEl = document.getElementById('signInError');
  const modalSubmitBtn = document.getElementById('modalSubmitBtn');
  let signedInUser = null;
  let pendingVerifyEmail = null;
  let pendingVerifyType = 'email';

  function setSignedInState(email) {
    signedInUser = email;
    if (!signInBtn) return;
    signInBtn.innerHTML = `<i class="fa-solid fa-user-check"></i><span>${escapeHtml(email)}</span>`;
    signInBtn.title = 'Click to sign out';
  }
  function setSignedOutState() {
    signedInUser = null;
    if (!signInBtn) return;
    signInBtn.innerHTML = '<i class="fa-solid fa-arrow-right-to-bracket"></i><span>Sign In</span>';
    signInBtn.title = 'Sign in to UmbraOS';
  }
  function clearAuthCallbackParams() {
    try {
      const url = new URL(window.location.href);
      let changed = false;
      ['code','error','error_code','error_description'].forEach(k => {
        if (url.searchParams.has(k)) { url.searchParams.delete(k); changed = true; }
      });
      if (url.hash && (url.hash.includes('access_token') || url.hash.includes('error'))) {
        history.replaceState(null, '', url.pathname + url.search);
        return;
      }
      if (changed) history.replaceState(null, '', url.pathname + url.search + url.hash);
    } catch {}
  }
  if (supabaseClient) {
    supabaseClient.auth.getSession().then(({ data }) => {
      const u = data.session?.user;
      if (u) setSignedInState(u.email || u.phone || u.id);
    });
    supabaseClient.auth.onAuthStateChange((event, session) => {
      if (session?.user) {
        setSignedInState(session.user.email || session.user.phone || session.user.id);
        if (event === 'PASSWORD_RECOVERY') {
          // User clicked recovery link — show update password panel
          closeAllModals();
          signInModal.classList.add('open');
          setVerifyMode('update');
          showAiBubble('Reset password', 'Enter your new password below.', 'Recovery');
          clearAuthCallbackParams();
        } else if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') {
          // Check if this is a recovery session (has recovery type in URL)
          try {
            const url = new URL(window.location.href);
            const isRecovery = url.searchParams.get('type') === 'recovery' || url.hash.includes('type=recovery');
            if (isRecovery) {
              closeAllModals();
              signInModal.classList.add('open');
              setVerifyMode('update');
              showAiBubble('Reset password', 'Enter your new password below.', 'Recovery');
              clearAuthCallbackParams();
              return;
            }
          } catch {}
          closeAllModals();
          const alreadyShown = sessionStorage.getItem('umbra-welcome-shown');
          if (!alreadyShown && event === 'SIGNED_IN') {
            sessionStorage.setItem('umbra-welcome-shown', '1');
            showAiBubble('Welcome!', `Signed in as <strong>${escapeHtml(session.user.email || session.user.phone || 'user')}</strong>.`, 'Verified');
          }
          clearAuthCallbackParams();
        }
      } else if (event === 'SIGNED_OUT') {
        setSignedOutState();
        sessionStorage.removeItem('umbra-welcome-shown');
      } else if (!session) {
        // check if we had a session before but now lost (e.g., after signOut)
        supabaseClient.auth.getSession().then(({ data }) => {
          if (!data.session) setSignedOutState();
        });
      }
    });
    // Handle PKCE / magic-link / recovery callback
    try {
      const url = new URL(window.location.href);
      const err = url.searchParams.get('error_description') || url.searchParams.get('error');
      const isRecovery = url.searchParams.get('type') === 'recovery' || url.hash.includes('type=recovery') || url.searchParams.get('type') === 'recovery';
      if (err) {
        showAuthError(decodeURIComponent(err));
        clearAuthCallbackParams();
      } else if (isRecovery) {
        // Recovery link — show update password panel after Supabase exchanges code
        showAiBubble('Recovery link detected', 'Please set your new password below.', 'Recovery');
        setTimeout(() => {
          signInModal.classList.add('open');
          setVerifyMode('update');
          if (window.renderTurnstile) window.renderTurnstile();
        }, 800);
      } else if (url.searchParams.get('code') || (url.hash && url.hash.includes('access_token'))) {
        // Let supabase-js exchange the code; show loading state
        showAiBubble('Verifying…', 'Completing sign-in, please wait…', 'Auth');
      }
      // Also detect supabase-js hash fragment session
      if (url.hash && url.hash.includes('access_token')) {
        // onAuthStateChange will fire once session is stored; also trigger getSession to force
        supabaseClient.auth.getSession().then(({ data }) => {
          if (data.session?.user) {
            const isRecoverySession = url.hash.includes('type=recovery') || url.searchParams.get('type') === 'recovery';
            if (isRecoverySession) {
              signInModal.classList.add('open');
              setVerifyMode('update');
            } else {
              setSignedInState(data.session.user.email || data.session.user.phone || data.session.user.id);
              showAiBubble('Verified!', `Email verified — signed in as <strong>${escapeHtml(data.session.user.email || '')}</strong>.`, 'Verified');
            }
            clearAuthCallbackParams();
          }
        });
      }
    } catch {}
  } else {
    // Local mock persistence — no backend needed
    try {
      const mock = localStorage.getItem('umbra-mock-user');
      if (mock) setSignedInState(mock);
    } catch {}
  }

  // Mobile App elements
  const mobileWebBtn = document.getElementById('mobileWebBtn');
  const mobileInstallBtn = document.getElementById('mobileInstallBtn');
  const installProgress = document.getElementById('installProgress');
  const installProgressFill = document.getElementById('installProgressFill');
  const installProgressLabel = document.getElementById('installProgressLabel');
  const installGuideModal = document.getElementById('installGuideModal');
  const installGuideModalClose = document.getElementById('installGuideModalClose');

  // Captured PWA install prompt (fires when the site becomes installable)
  let deferredInstallPrompt = null;
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
  });

  // ----------------------------------------------------
  // Cloudflare Turnstile — captcha handling (explicit render)
  // ----------------------------------------------------
  window.turnstileToken = window.turnstileToken || null;
  window.turnstileWidgetId = null;
  window.onTurnstileSuccess = function (token) {
    window.turnstileToken = token;
    if (signInErrorEl) { signInErrorEl.hidden = true; signInErrorEl.textContent = ''; }
  };
  window.onTurnstileExpired = function () { window.turnstileToken = null; };
  window.onTurnstileError = function () { window.turnstileToken = null; };
  function renderTurnstile() {
    const wrap = document.getElementById('turnstileWrap');
    const widgetEl = document.getElementById('cfTurnstileWidget');
    if (!wrap || !widgetEl) return;
    const sitekey = (wrap.dataset.sitekey || widgetEl.dataset.sitekey || '').trim();
    if (!sitekey || sitekey === 'YOUR_SITEKEY_HERE' || sitekey === '') {
      wrap.hidden = true;
      return;
    }
    wrap.hidden = false;
    const placeholder = document.getElementById('turnstilePlaceholder');
    if (placeholder) placeholder.hidden = true;
    if (!window.turnstile) return;
    try {
      if (window.turnstileWidgetId !== null) {
        try { window.turnstile.reset(window.turnstileWidgetId); } catch {}
        return;
      }
      widgetEl.dataset.sitekey = sitekey;
      // Clear any previous content
      widgetEl.innerHTML = '';
      window.turnstileWidgetId = window.turnstile.render(widgetEl, {
        sitekey,
        callback: window.onTurnstileSuccess,
        'expired-callback': window.onTurnstileExpired,
        'error-callback': window.onTurnstileError,
        theme: 'dark',
        size: 'normal',
      });
    } catch (e) {
      console.warn('Turnstile render failed', e);
    }
  }
  function resetTurnstile() {
    window.turnstileToken = null;
    try {
      if (window.turnstile && window.turnstileWidgetId !== null) window.turnstile.reset(window.turnstileWidgetId);
      else {
        const input = document.querySelector('[name="cf-turnstile-response"]');
        if (input) input.value = '';
      }
    } catch {}
  }
  // Poll for Turnstile API (loaded async) then render
  let turnstilePoll = setInterval(() => {
    if (window.turnstile) {
      clearInterval(turnstilePoll);
      renderTurnstile();
    }
  }, 400);
  setTimeout(() => clearInterval(turnstilePoll), 12000);
  // Expose for modal open hook
  window.renderTurnstile = renderTurnstile;
  window.resetTurnstile = resetTurnstile;

  // ----------------------------------------------------
  // 2. Direct Smooth Scrolling for Top Navigation Tabs
  // ----------------------------------------------------
  navLinks.forEach((link) => {
    link.addEventListener('click', (e) => {
      e.preventDefault();

      const targetId = link.dataset.target;
      const targetSection = document.getElementById(targetId);

      if (targetSection) {
        // Update active class on nav
        navLinks.forEach((l) => l.classList.remove('active'));
        link.classList.add('active');

        // Scroll directly to the related section
        targetSection.scrollIntoView({ behavior: 'smooth', block: 'start' });

        // Highlight the module card with a brief cyan glow
        const card = targetSection.querySelector('.module-card');
        if (card) {
          document.querySelectorAll('.module-card').forEach((c) => c.classList.remove('section-focused'));
          card.classList.add('section-focused');
          setTimeout(() => card.classList.remove('section-focused'), 2000);
        }
      }
    });
  });

  // Automatically update active nav tab as user scrolls through sections
  const observerOptions = {
    root: null,
    rootMargin: '-20% 0px -60% 0px',
    threshold: 0.1
  };

  const sectionObserver = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        const id = entry.target.id;
        navLinks.forEach((link) => {
          if (link.dataset.target === id) {
            navLinks.forEach((l) => l.classList.remove('active'));
            link.classList.add('active');
          }
        });
      }
    });
  }, observerOptions);

  showcaseSections.forEach((sec) => sectionObserver.observe(sec));

  // ----------------------------------------------------
  // 4. AI State Machine (idle -> listening -> processing -> speaking)
  // ----------------------------------------------------
  const states = ['idle', 'listening', 'processing', 'speaking'];
  let currentStateIndex = 0;

  function setAgentState(state) {
    statusOrb.className = 'status-orb-wrap';
    if (state !== 'idle') {
      statusOrb.classList.add(`state-${state}`);
    }
    const cap = state.charAt(0).toUpperCase() + state.slice(1);
    statusOrb.setAttribute('title', `Umbra Agent State: ${cap} (Click to cycle)`);
  }

  statusOrb?.addEventListener('click', () => {
    currentStateIndex = (currentStateIndex + 1) % states.length;
    setAgentState(states[currentStateIndex]);
  });

  // ----------------------------------------------------
  // 6. Umbra Bar Input & AI Interaction
  // ----------------------------------------------------
  function showAiBubble(title, message, badge = 'Umbra AI') {
    aiBubbleTitle.textContent = title;
    aiBubbleBadge.textContent = badge;
    aiBubbleBody.innerHTML = message;
    aiBubble.classList.add('show');

    clearTimeout(window.bubbleTimer);
    window.bubbleTimer = setTimeout(() => {
      aiBubble.classList.remove('show');
    }, 7000);
  }

  aiBubbleClose?.addEventListener('click', () => {
    aiBubble.classList.remove('show');
  });

  function handlePromptSubmit() {
    const text = dockInput.value.trim();
    if (!text) return;

    dockInput.value = '';
    dockSend.classList.remove('active');

    // Transition state: processing -> speaking -> idle
    setAgentState('processing');
    showAiBubble('Processing Query…', `"${escapeHtml(text)}"`, 'Analyzing Screen & Context');

    setTimeout(() => {
      setAgentState('speaking');
      
      let reply = `I've processed "<strong>${escapeHtml(text)}</strong>". `;
      if (text.toLowerCase().includes('screen') || text.toLowerCase().includes('analyze')) {
        reply += `I analyzed your active workspace: Found 4 open panels and a clean build state with your recent context.`;
      } else if (text.toLowerCase().includes('brain') || text.toLowerCase().includes('memory')) {
        reply += `Querying local memory graph... Extracted 42 connected knowledge nodes from your journal.`;
      } else if (text.toLowerCase().includes('hello') || text.toLowerCase().includes('hi')) {
        reply += `Hello! UmbraOS is running at full speed with local-first privacy. How can I assist your workflow today?`;
      } else if (text.toLowerCase().includes('download') || text.toLowerCase().includes('install')) {
        reply += `Opening the installer selector for your operating system.`;
        downloadModal.classList.add('open');
      } else {
        reply += `Task scheduled and executed locally. Memory updated in your personal vault.`;
      }

      showAiBubble('Umbra Response', reply, 'Ready');

      setTimeout(() => {
        setAgentState('idle');
      }, 3500);
    }, 1200);
  }

  dockInput?.addEventListener('input', () => {
    if (dockInput.value.trim().length > 0) {
      dockSend.classList.add('active');
    } else {
      dockSend.classList.remove('active');
    }
  });

  dockInput?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handlePromptSubmit();
    }
    if (e.key === 'Escape') {
      dockInput.value = '';
      dockInput.blur();
      dockSend.classList.remove('active');
    }
  });

  dockSend?.addEventListener('click', handlePromptSubmit);

  // Chip Interactions
  chipMention?.addEventListener('click', () => {
    dockInput.value += '@';
    dockInput.focus();
    dockSend.classList.add('active');
  });

  chipAgent?.addEventListener('click', () => {
    showAiBubble('Agent Profile', `Active persona: <strong>Umbra Assistant</strong><br>Local-first, private by design.`);
  });

  chipAuto?.addEventListener('click', () => {
    chipAuto.classList.toggle('active');
    const isAuto = chipAuto.classList.contains('active');
    showAiBubble(
      'Voice Mode',
      isAuto
        ? `Hands-free voice mode <strong>ENABLED</strong>. Say <em>"Umbra"</em> or your custom wake-word anytime.`
        : `Hands-free voice mode <strong>DISABLED</strong>.`
    );
  });

  chipScan?.addEventListener('click', () => {
    setAgentState('processing');
    showAiBubble('Screen Analyzer', 'Scanning current desktop display with vision AI…', 'Vision Model');
    setTimeout(() => {
      setAgentState('idle');
      showAiBubble('Screen Scan Complete', 'Identified active windows, code terminals, and workspace context. Stored in memory graph.');
    }, 1500);
  });

  // Hero Start Chat & Prompt Chips
  startChatHeroBtn?.addEventListener('click', () => {
    dockInput.focus();
    dockInput.scrollIntoView({ behavior: 'smooth', block: 'center' });
    showAiBubble('Umbra Chat Ready', 'Type any request below or click a suggested prompt to begin!', 'Chat Active');
  });

  promptChips.forEach((chip) => {
    chip.addEventListener('click', () => {
      const promptText = chip.dataset.prompt;
      if (promptText) {
        dockInput.value = promptText;
        dockSend.classList.add('active');
        dockInput.scrollIntoView({ behavior: 'smooth', block: 'center' });
        handlePromptSubmit();
      }
    });
  });

  // ----------------------------------------------------
  // 7. Modals: Sign In, Download, Demo Video
  // ---------- Anti-fake / verification config ----------
  function resetVerifyPanels() {
    const e = document.getElementById('emailVerifyPanel'); if (e) e.hidden = true;
    const fp = document.getElementById('forgotPasswordPanel'); if (fp) fp.hidden = true;
    const up = document.getElementById('updatePasswordPanel'); if (up) up.hidden = true;
    const form = document.getElementById('signInForm'); if (form) form.hidden = false;
    const oauthRow = document.querySelector('.oauth-row'); if (oauthRow) oauthRow.style.display = '';
    const divider = document.querySelector('.auth-divider'); if (divider) divider.style.display = '';
  }

  // ----------------------------------------------------
  function closeAllModals() {
    signInModal?.classList.remove('open');
    downloadModal?.classList.remove('open');
    demoModal?.classList.remove('open');
    installGuideModal?.classList.remove('open');
    if (modalVideo) modalVideo.pause();
    resetVerifyPanels();
    // Reset captcha token when modal closes so next open requires fresh check
    if (window.resetTurnstile) {
      try { window.resetTurnstile(); } catch {}
    }
  }

  // ---------- Anti-fake helpers ----------
  const DISPOSABLE_DOMAINS = new Set(['mailinator.com','tempmail.com','10minutemail.com','guerrillamail.com','yopmail.com','trashmail.com','temp-mail.org','disposable.com','throwawaymail.com','fakeinbox.com','getnada.com','maildrop.cc','harakirimail.com','sharklasers.com','mintemail.com']);
  function isDisposableEmail(email) {
    const domain = (email.split('@')[1] || '').toLowerCase();
    return DISPOSABLE_DOMAINS.has(domain);
  }
  function checkHoneypot() {
    const hp = document.getElementById('hpWebsite');
    return hp && hp.value.trim().length > 0;
  }
  function checkRateLimit() {
    try {
      const key = 'umbra-auth-attempts';
      const now = Date.now();
      const arr = JSON.parse(localStorage.getItem(key) || '[]').filter(t => now - t < 10*60*1000);
      if (arr.length >= 5) return false;
      arr.push(now);
      localStorage.setItem(key, JSON.stringify(arr));
      return true;
    } catch { return true; }
  }
  function showAuthError(msg) {
    if (signInErrorEl) { signInErrorEl.textContent = msg; signInErrorEl.hidden = false; }
    else showAiBubble('Sign-in Failed', escapeHtml(msg), 'Error');
  }
  function setVerifyMode(which) {
    // which: 'email' | 'forgot' | 'update' | null (back to form)
    const emailPanel = document.getElementById('emailVerifyPanel');
    const forgotPanel = document.getElementById('forgotPasswordPanel');
    const updatePanel = document.getElementById('updatePasswordPanel');
    const form = document.getElementById('signInForm');
    const oauthRow = document.querySelector('.oauth-row');
    const divider = document.querySelector('.auth-divider');
    if (which === 'email') {
      if (form) form.hidden = true;
      if (oauthRow) oauthRow.style.display = 'none';
      if (divider) divider.style.display = 'none';
      if (emailPanel) emailPanel.hidden = false;
      if (forgotPanel) forgotPanel.hidden = true;
      if (updatePanel) updatePanel.hidden = true;
    } else if (which === 'forgot') {
      if (form) form.hidden = true;
      if (oauthRow) oauthRow.style.display = 'none';
      if (divider) divider.style.display = 'none';
      if (forgotPanel) forgotPanel.hidden = false;
      if (emailPanel) emailPanel.hidden = true;
      if (updatePanel) updatePanel.hidden = true;
    } else if (which === 'update') {
      if (form) form.hidden = true;
      if (oauthRow) oauthRow.style.display = 'none';
      if (divider) divider.style.display = 'none';
      if (updatePanel) updatePanel.hidden = false;
      if (emailPanel) emailPanel.hidden = true;
      if (forgotPanel) forgotPanel.hidden = true;
    } else {
      if (form) form.hidden = false;
      if (oauthRow) oauthRow.style.display = '';
      if (divider) divider.style.display = '';
      if (emailPanel) emailPanel.hidden = true;
      if (forgotPanel) forgotPanel.hidden = true;
      if (updatePanel) updatePanel.hidden = true;
    }
  }

  // Sign In Modal — Supabase email/password (first sign-in creates account) + OAuth + OTP
  signInBtn?.addEventListener('click', () => {
    closeAllModals();
    if (signedInUser && supabaseClient) {
      supabaseClient.auth.signOut();
      showAiBubble('Signed Out', `Signed out of <strong>${escapeHtml(signedInUser)}</strong>.`, 'Session Ended');
      return;
    }
    if (signedInUser && !supabaseClient) {
      try { localStorage.removeItem('umbra-mock-user'); } catch {}
      setSignedOutState();
      showAiBubble('Signed Out', 'Session cleared.', 'Session Ended');
      return;
    }
    setVerifyMode(null);
    signInModal.classList.add('open');
    document.getElementById('emailInput')?.focus();
    // Render Turnstile captcha when modal opens (visible widget)
    setTimeout(() => { if (window.renderTurnstile) window.renderTurnstile(); }, 150);
    // Proactive hints: Google OFF + email autoconfirm status
    if (supabaseClient && !sessionStorage.getItem('umbra-oauth-hint-shown')) {
      fetch(`${umbraSupabase.url}/auth/v1/settings`, { headers: { apikey: umbraSupabase.anonKey } })
        .then(r => r.json()).then(j => {
          const ext = j?.external || {};
          const googleOff = !ext.google;
          if (googleOff) {
            const hintHost = document.querySelector('.oauth-row');
            if (hintHost && !document.getElementById('oauthHint')) {
              const hint = document.createElement('div');
              hint.id = 'oauthHint';
              hint.style.cssText = 'font-size:11px;line-height:1.4;color:rgba(255,255,255,0.55);text-align:center;padding:6px 0 0;';
              hint.innerHTML = 'Google sign-in is <b style="color:#ff8a8c">OFF</b> in Supabase — enable it in Dashboard → Auth → Providers → Google (see <code>SUPABASE.md §4b</code>). Email sign-in works now.';
              hintHost.insertAdjacentElement('afterend', hint);
            }
          }
          if (j?.mailer_autoconfirm === true) {
            const emailPanel = document.getElementById('authEmailPanel');
            if (emailPanel && !document.getElementById('emailAutoconfirmHint')) {
              const h = document.createElement('div');
              h.id = 'emailAutoconfirmHint';
              h.style.cssText = 'font-size:11px;line-height:1.4;color:rgba(230,199,106,0.9);background:rgba(230,199,106,0.08);border:1px solid rgba(230,199,106,0.22);border-radius:8px;padding:7px 9px;margin-top:8px;';
              h.innerHTML = 'Email verification is <b>OFF</b> (autoconfirm ON) — new accounts sign in instantly without email confirmation. To require verification, set Dashboard → Auth → Providers → Email → <b>Confirm email ON</b> (SUPABASE.md §4a).';
              emailPanel.appendChild(h);
            }
          }
          sessionStorage.setItem('umbra-oauth-hint-shown','1');
        }).catch(()=>{});
    }
  });
  modalClose?.addEventListener('click', () => { setVerifyMode(null); closeAllModals(); });

  // OAuth — Google (verified identities block fakes)
  async function oauth(provider) {
    if (checkHoneypot()) { showAuthError('Bot detected.'); return; }
    if (!checkRateLimit()) { showAuthError('Too many attempts — wait 10 minutes.'); return; }
    // Cloudflare Turnstile — require captcha if configured
    {
      const tsWrap = document.getElementById('turnstileWrap');
      const sitekey = tsWrap?.dataset.sitekey?.trim() || '';
      if (sitekey && sitekey !== 'YOUR_SITEKEY_HERE') {
        const token = window.turnstileToken || document.querySelector('[name="cf-turnstile-response"]')?.value || '';
        if (!token) { showAuthError('Please complete the Cloudflare captcha to continue.'); return; }
      }
    }
    if (!supabaseClient) {
      showAuthError('OAuth requires Supabase. Configure Project Settings → Auth → Providers → ' + provider + ' (see SUPABASE.md).');
      return;
    }
    const btn = document.querySelector(`[data-provider="${provider}"]`);
    if (btn) btn.disabled = true;
    if (signInErrorEl) { signInErrorEl.hidden = true; signInErrorEl.textContent = ''; }
    try {
      const redirectTo = window.location.origin + window.location.pathname;
      const { data, error } = await supabaseClient.auth.signInWithOAuth({
        provider,
        options: {
          redirectTo,
          queryParams: provider === 'google' ? { access_type: 'offline', prompt: 'consent' } : undefined,
        }
      });
      if (error) {
        let msg = error.message || 'OAuth failed';
        if (/provider.*disabled|not enabled|unsupported provider/i.test(msg)) {
          msg += ' — Enable Google in Supabase Dashboard → Authentication → Providers → Google (see SUPABASE.md §4b).';
        }
        if (/redirect.*not allowed|redirect_uri_mismatch/i.test(msg)) {
          msg += ' — Add ' + redirectTo + ' to Supabase Dashboard → Authentication → URL Configuration → Redirect URLs.';
        }
        showAuthError(msg);
        return;
      }
      if (data?.url) {
        showAiBubble('Redirecting…', `Opening <strong>${escapeHtml(provider)}</strong> sign-in…`, 'OAuth');
        window.location.href = data.url;
      }
    } catch (err) {
      showAuthError(err instanceof Error ? err.message : 'OAuth failed');
    } finally {
      if (btn) btn.disabled = false;
    }
  }
  document.getElementById('oauthGoogle')?.addEventListener('click', () => oauth('google'));

  // Email OTP — send
  document.getElementById('sendEmailOtpBtn')?.addEventListener('click', async () => {
    const email = (document.getElementById('emailInput')?.value || '').trim();
    if (checkHoneypot()) { showAuthError('Bot detected.'); return; }
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { showAuthError('Enter a valid email address.'); return; }
    if (isDisposableEmail(email)) { showAuthError('Disposable email addresses are not allowed. Use your real email.'); return; }
    if (!checkRateLimit()) { showAuthError('Too many attempts — wait 10 minutes.'); return; }
    if (!supabaseClient) { showAuthError('Email code requires Supabase. Enable Auth → Email in Dashboard, or use password sign-in (local mock).'); return; }
    // Turnstile captcha check
    {
      const tsWrap = document.getElementById('turnstileWrap');
      const sitekey = tsWrap?.dataset.sitekey?.trim() || '';
      if (sitekey && sitekey !== 'YOUR_SITEKEY_HERE') {
        const token = window.turnstileToken || document.querySelector('[name="cf-turnstile-response"]')?.value || '';
        if (!token) { showAuthError('Please complete the captcha to continue.'); return; }
      }
    }
    if (signInErrorEl) { signInErrorEl.hidden = true; }
    const btn = document.getElementById('sendEmailOtpBtn'); if (btn) btn.disabled = true;
    try {
      const captchaToken = window.turnstileToken || undefined;
      const { error } = await supabaseClient.auth.signInWithOtp({
        email,
        options: { shouldCreateUser: true, emailRedirectTo: window.location.origin + window.location.pathname, captchaToken }
      });
      if (error) { showAuthError(error.message); return; }
      pendingVerifyEmail = email;
      pendingVerifyType = 'email';
      const addrEl = document.getElementById('emailVerifyAddr'); if (addrEl) addrEl.textContent = email;
      const hintEl = document.getElementById('emailVerifyHint'); if (hintEl) hintEl.textContent = 'We sent a 6-digit code — enter it below. It expires in ~10 min. You can also use the magic link in the same email.';
      setVerifyMode('email');
      showAiBubble('Code Sent', `6-digit code sent to <strong>${escapeHtml(email)}</strong>. Enter it to verify.`, 'Check Email');
      document.getElementById('emailOtpCode')?.focus();
    } catch (err) {
      showAuthError(err instanceof Error ? err.message : 'Failed to send code');
    } finally { if (btn) btn.disabled = false; }
  });
  // Email OTP — verify (handles both signInWithOtp[type=email] and signUp[type=signup])
  document.getElementById('verifyEmailOtpBtn')?.addEventListener('click', async () => {
    const email = (pendingVerifyEmail || document.getElementById('emailVerifyAddr')?.textContent || document.getElementById('emailInput')?.value || '').trim();
    const token = (document.getElementById('emailOtpCode')?.value || '').trim().replace(/\s/g,'');
    const errEl = document.getElementById('emailVerifyError');
    if (errEl) { errEl.hidden = true; }
    if (!/^\d{6}$/.test(token)) { if (errEl) { errEl.textContent = 'Enter the 6-digit code from your email.'; errEl.hidden = false; } return; }
    if (!supabaseClient) { if (errEl) { errEl.textContent = 'Supabase not configured.'; errEl.hidden = false; } return; }
    const btn = document.getElementById('verifyEmailOtpBtn'); if (btn) btn.disabled = true;
    try {
      let lastError = null;
      const typesToTry = pendingVerifyType === 'signup' ? ['signup','email'] : ['email','signup','recovery'];
      for (const t of typesToTry) {
        const { data, error } = await supabaseClient.auth.verifyOtp({ email, token, type: t });
        if (!error) {
          pendingVerifyEmail = null;
          setVerifyMode(null); closeAllModals();
          if (data?.session) showAiBubble('Verified!', `Email <strong>${escapeHtml(email)}</strong> verified — you are signed in.`, 'Verified');
          else showAiBubble('Verified!', `Email <strong>${escapeHtml(email)}</strong> verified — you can now sign in.`, 'Verified');
          return;
        }
        lastError = error;
        if (!/invalid|expired|not found/i.test(error.message)) break;
      }
      if (errEl) { errEl.textContent = lastError ? lastError.message : 'Verification failed'; errEl.hidden = false; }
    } catch (err) {
      if (errEl) { errEl.textContent = err instanceof Error ? err.message : 'Verification failed'; errEl.hidden = false; }
    } finally { if (btn) btn.disabled = false; }
  });
  document.getElementById('backToEmailBtn')?.addEventListener('click', () => { setVerifyMode(null); pendingVerifyEmail = null; if (signInErrorEl) signInErrorEl.hidden = true; });
  document.getElementById('emailOtpCode')?.addEventListener('keydown', (e) => { if (e.key === 'Enter') document.getElementById('verifyEmailOtpBtn')?.click(); });
  // Resend helpers
  document.getElementById('resendEmailCodeBtn')?.addEventListener('click', async () => {
    const email = pendingVerifyEmail || (document.getElementById('emailVerifyAddr')?.textContent || '').trim();
    if (!email || !supabaseClient) return;
    if (!checkRateLimit()) { const el = document.getElementById('emailVerifyError'); if (el) { el.textContent = 'Too many attempts — wait 10 minutes.'; el.hidden = false; } return; }
    const btn = document.getElementById('resendEmailCodeBtn'); if (btn) btn.disabled = true;
    // Turnstile check for resend
    const captchaTokenResend = window.turnstileToken || document.querySelector('[name="cf-turnstile-response"]')?.value || '';
    try {
      if (pendingVerifyType === 'signup') {
        const { error } = await supabaseClient.auth.resend({ type: 'signup', email, options: { emailRedirectTo: window.location.origin + window.location.pathname, captchaToken: captchaTokenResend || undefined } });
        if (error) throw error;
      } else {
        const { error } = await supabaseClient.auth.signInWithOtp({ email, options: { shouldCreateUser: true, captchaToken: captchaTokenResend || undefined } });
        if (error) throw error;
      }
      showAiBubble('Resent', `New code sent to <strong>${escapeHtml(email)}</strong>.`, 'Check Email');
    } catch (err) {
      const el = document.getElementById('emailVerifyError'); if (el) { el.textContent = err instanceof Error ? err.message : 'Resend failed'; el.hidden = false; }
    } finally { if (btn) btn.disabled = false; }
  });

  // Forgot password handlers
  document.getElementById('forgotPasswordLink')?.addEventListener('click', () => {
    setVerifyMode('forgot');
    const curEmail = document.getElementById('emailInput')?.value?.trim() || '';
    if (curEmail) {
      const fe = document.getElementById('forgotEmailInput');
      if (fe) fe.value = curEmail;
    }
    document.getElementById('forgotEmailInput')?.focus();
  });
  document.getElementById('backToSignInBtn')?.addEventListener('click', () => {
    setVerifyMode(null);
    const errEl = document.getElementById('forgotError'); if (errEl) errEl.hidden = true;
    const successEl = document.getElementById('forgotSuccess'); if (successEl) successEl.hidden = true;
  });
  document.getElementById('sendResetBtn')?.addEventListener('click', async () => {
    const email = document.getElementById('forgotEmailInput')?.value?.trim() || '';
    const errEl = document.getElementById('forgotError');
    const successEl = document.getElementById('forgotSuccess');
    if (errEl) errEl.hidden = true;
    if (successEl) successEl.hidden = true;
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      if (errEl) { errEl.textContent = 'Enter a valid email address.'; errEl.hidden = false; }
      return;
    }
    if (isDisposableEmail(email)) {
      if (errEl) { errEl.textContent = 'Disposable emails are not allowed.'; errEl.hidden = false; }
      return;
    }
    if (!checkRateLimit()) {
      if (errEl) { errEl.textContent = 'Too many attempts — wait 10 minutes.'; errEl.hidden = false; }
      return;
    }
    const tsWrap = document.getElementById('turnstileWrap');
    const sitekey = tsWrap?.dataset.sitekey?.trim() || '';
    const captchaToken = window.turnstileToken || document.querySelector('[name="cf-turnstile-response"]')?.value || '';
    if (sitekey && sitekey !== 'YOUR_SITEKEY_HERE' && sitekey !== '' && !captchaToken) {
      if (errEl) { errEl.textContent = 'Please complete the captcha.'; errEl.hidden = false; }
      return;
    }
    if (!supabaseClient) {
      if (errEl) { errEl.textContent = 'Supabase not configured.'; errEl.hidden = false; }
      return;
    }
    const btn = document.getElementById('sendResetBtn');
    if (btn) btn.disabled = true;
    try {
      const { error } = await supabaseClient.auth.resetPasswordForEmail(email, {
        redirectTo: window.location.origin + window.location.pathname,
        captchaToken: captchaToken || undefined
      });
      if (error) throw error;
      if (successEl) {
        successEl.textContent = `Reset link sent to ${email}. Check your inbox (and spam) — link expires in 1 hour.`;
        successEl.hidden = false;
      }
      if (errEl) errEl.hidden = true;
    } catch (err) {
      if (errEl) { errEl.textContent = err instanceof Error ? err.message : 'Failed to send reset link'; errEl.hidden = false; }
    } finally {
      if (btn) btn.disabled = false;
      if (window.resetTurnstile) try { window.resetTurnstile(); } catch {}
    }
  });
  document.getElementById('updatePasswordBtn')?.addEventListener('click', async () => {
    const newPass = document.getElementById('newPasswordInput')?.value || '';
    const confirmPass = document.getElementById('confirmPasswordInput')?.value || '';
    const errEl = document.getElementById('updatePasswordError');
    if (errEl) errEl.hidden = true;
    if (!newPass || newPass.length < 6) {
      if (errEl) { errEl.textContent = 'Password must be at least 6 characters.'; errEl.hidden = false; }
      return;
    }
    if (newPass !== confirmPass) {
      if (errEl) { errEl.textContent = 'Passwords do not match.'; errEl.hidden = false; }
      return;
    }
    if (!supabaseClient) {
      if (errEl) { errEl.textContent = 'Supabase not configured.'; errEl.hidden = false; }
      return;
    }
    const btn = document.getElementById('updatePasswordBtn');
    if (btn) btn.disabled = true;
    try {
      const { error } = await supabaseClient.auth.updateUser({ password: newPass });
      if (error) throw error;
      setVerifyMode(null);
      closeAllModals();
      showAiBubble('Password updated', 'Your password has been updated — you can now sign in with the new password.', 'Success');
    } catch (err) {
      if (errEl) { errEl.textContent = err instanceof Error ? err.message : 'Failed to update password'; errEl.hidden = false; }
    } finally {
      if (btn) btn.disabled = false;
    }
  });

  signInForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const emailInput = document.getElementById('emailInput');
    const passwordInput = document.getElementById('passwordInput');
    const email = (emailInput?.value || '').trim();
    const password = passwordInput?.value || '';
    if (signInErrorEl) { signInErrorEl.textContent = ''; signInErrorEl.hidden = true; }
    if (checkHoneypot()) { showAuthError('Bot detected.'); return; }
    if (!email || !password) { showAuthError('Enter email and password.'); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { showAuthError('Enter a valid email address.'); return; }
    if (isDisposableEmail(email)) { showAuthError('Disposable email addresses are not allowed. Use your real email.'); return; }
    if (password.length < 6) { showAuthError('Password must be at least 6 characters.'); return; }
    if (!checkRateLimit()) { showAuthError('Too many attempts — wait 10 minutes.'); return; }
    // Cloudflare Turnstile — require token if sitekey configured
    const tsWrap = document.getElementById('turnstileWrap');
    const sitekey = (tsWrap?.dataset.sitekey || '').trim();
    const captchaToken = window.turnstileToken || document.querySelector('[name="cf-turnstile-response"]')?.value || '';
    if (sitekey && sitekey !== 'YOUR_SITEKEY_HERE' && sitekey !== '') {
      if (!captchaToken) { showAuthError('Please complete the Cloudflare captcha to continue.'); return; }
    }
    if (!supabaseClient) {
      // Local-only fallback — no Supabase required. Stores session locally.
      try { localStorage.setItem('umbra-mock-user', email); } catch {}
      setSignedInState(email);
      closeAllModals();
      showAiBubble('Welcome!', `Signed in as <strong>${escapeHtml(email)}</strong> (local mode).`, 'Signed In');
      return;
    }
    if (modalSubmitBtn) modalSubmitBtn.disabled = true;
    const labelEl = modalSubmitBtn?.querySelector('span');
    const originalLabel = labelEl?.textContent || 'Sign In';
    if (labelEl) labelEl.textContent = 'Signing in…';
    try {
      let { data, error } = await supabaseClient.auth.signInWithPassword({ email, password, options: { captchaToken: captchaToken || undefined } });
      if (error && /invalid login credentials/i.test(error.message || '')) {
        const signup = await supabaseClient.auth.signUp({
          email, password,
          options: { emailRedirectTo: window.location.origin + window.location.pathname, captchaToken: captchaToken || undefined }
        });
        error = signup.error; data = signup.data;
        if (!error) {
          if (data.session) {
            closeAllModals();
            showAiBubble('Account Created', `Welcome, <strong>${escapeHtml(email)}</strong>!`, 'Account Ready');
          } else {
            // Email confirmation ON — Supabase sent a confirmation link/code, no session yet
            pendingVerifyEmail = email;
            pendingVerifyType = 'signup';
            const addrEl = document.getElementById('emailVerifyAddr'); if (addrEl) addrEl.textContent = email;
            const hintEl = document.getElementById('emailVerifyHint'); if (hintEl) hintEl.textContent = 'Click the link in your email to verify, then return here — or enter the 6-digit code if your template sends one.';
            setVerifyMode('email');
            signInModal.classList.add('open');
            showAiBubble('Check Your Email', `We sent a verification email to <strong>${escapeHtml(email)}</strong>. Click the link inside (or enter the code below).`, 'Verify Email');
            // Also offer to switch to OTP code if link doesn't arrive: hint already covers both
          }
          return;
        }
        if (error && /already registered|already exists|User already registered/i.test(error.message)) {
          // Race: user exists but password wrong — surface the original sign-in error
          showAuthError('Invalid password for this email. Try again or use Forgot Password.');
          return;
        }
      }
      if (error) {
        if (/email not confirmed/i.test(error.message)) {
          // User signed up previously but never clicked the link — resend
          try { await supabaseClient.auth.resend({ type: 'signup', email, options: { emailRedirectTo: window.location.origin + window.location.pathname, captchaToken: captchaToken || undefined } }); } catch {}
          pendingVerifyEmail = email;
          pendingVerifyType = 'signup';
          const addrEl = document.getElementById('emailVerifyAddr'); if (addrEl) addrEl.textContent = email;
          const hintEl = document.getElementById('emailVerifyHint'); if (hintEl) hintEl.textContent = 'Your email is not confirmed yet — we resent the link/code. Check your inbox (and spam).';
          setVerifyMode('email');
          signInModal.classList.add('open');
          showAuthError('Email not confirmed — we resent the verification. Check your inbox and click the link or enter the code.');
          return;
        }
        showAuthError(error.message);
        return;
      }
      // Success — session exists
      pendingVerifyEmail = null;
      closeAllModals();
      showAiBubble('Welcome Back!', `Signed in as <strong>${escapeHtml(email)}</strong>.`, 'Auth Verified');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in failed. Please try again.';
      showAuthError(msg);
    } finally {
      if (modalSubmitBtn) modalSubmitBtn.disabled = false;
      if (labelEl) labelEl.textContent = originalLabel;
      // Reset captcha for next attempt (tokens are single-use)
      if (window.resetTurnstile) try { window.resetTurnstile(); } catch {}
    }
  });

  // Download Modal
  downloadBtn?.addEventListener('click', () => {
    closeAllModals();
    downloadModal.classList.add('open');
  });
  downloadModalClose?.addEventListener('click', closeAllModals);

  downloadItems.forEach((btn) => {
    btn.addEventListener('click', () => {
      const os = btn.dataset.os?.toUpperCase() || 'DESKTOP';
      closeAllModals();
      showAiBubble('Download Started', `Downloading <strong>UmbraOS for ${os}</strong> (v1.4.0 Public Beta). Setup will start automatically!`, 'Installer');
    });
  });

  // Demo Video Modal
  demoBtn?.addEventListener('click', () => {
    closeAllModals();
    demoModal.classList.add('open');
    if (modalVideo) {
      modalVideo.currentTime = 0;
      modalVideo.play().catch(() => {});
    }
  });
  demoModalClose?.addEventListener('click', closeAllModals);

  // Open Web Version → launch the working Umbra Mobile web app
  mobileWebBtn?.addEventListener('click', () => {
    window.open('app.html', '_blank');
  });

  // Get Native App → run a real install flow: progress → PWA prompt / download
  mobileInstallBtn?.addEventListener('click', () => {
    const steps = [
      { pct: 18, label: 'Connecting to Umbra hub…' },
      { pct: 42, label: 'Downloading package…' },
      { pct: 72, label: 'Installing on your device…' },
      { pct: 100, label: 'Finalizing…' }
    ];

    mobileInstallBtn.disabled = true;
    installProgress.hidden = false;

    let i = 0;
    const tick = () => {
      if (i >= steps.length) {
        finishInstall();
        return;
      }
      const s = steps[i];
      installProgressFill.style.width = s.pct + '%';
      installProgressLabel.textContent = s.label;
      i++;
      setTimeout(tick, 850);
    };
    tick();
  });

  function finishInstall() {
    installProgressFill.style.width = '100%';
    installProgressLabel.textContent = 'Installed ✓';

    setTimeout(() => {
      // Path 1: browser supports PWA install → fire the real app install prompt
      if (deferredInstallPrompt) {
        deferredInstallPrompt.prompt();
        deferredInstallPrompt.userChoice.then(() => { deferredInstallPrompt = null; });
        showAiBubble('Umbra Mobile Installed', 'Umbra Mobile is now installed on your device — launch it from your home screen like any native app!', 'Installer');
      } else {
        // Path 2: show the guided install (Add to Home Screen on iOS/Android,
        // or the native Android wrapper build) — an app install, not a website download
        closeAllModals();
        installGuideModal?.classList.add('open');
      }

      setTimeout(() => {
        installProgress.hidden = true;
        installProgressFill.style.width = '0%';
        mobileInstallBtn.disabled = false;
      }, 2000);
    }, 700);
  }
  installGuideModalClose?.addEventListener('click', closeAllModals);

  // Close when clicking outside modal card
  [signInModal, downloadModal, demoModal, installGuideModal].forEach((backdrop) => {
    backdrop?.addEventListener('click', (e) => {
      if (e.target === backdrop) closeAllModals();
    });
  });

  // ----------------------------------------------------
  // 8. Global Keyboard Shortcuts
  // ----------------------------------------------------
  document.addEventListener('keydown', (e) => {
    // Cmd/Ctrl + K focuses Umbra Bar
    if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
      e.preventDefault();
      dockInput?.focus();
      dockInput?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    // Escape closes modals
    if (e.key === 'Escape') {
      closeAllModals();
      aiBubble.classList.remove('show');
    }
  });

  // ----------------------------------------------------
  // 9. Service Worker (PWA offline + installable) 
  // ----------------------------------------------------
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }

  // ----------------------------------------------------
  // 10. Video Error Fallback & Auto-play recovery
  // ----------------------------------------------------
  if (bgVideo) {
    bgVideo.play().catch(() => {
      document.addEventListener('click', () => bgVideo.play(), { once: true });
    });
  }

  // ----------------------------------------------------
  // Utility: Escape HTML
  // ----------------------------------------------------
  function escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }
});
