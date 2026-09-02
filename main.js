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

  const promptChips = document.querySelectorAll('.prompt-chip');

  // ----------------------------------------------------
  // Supabase auth — simple email + password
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
  const emailStep = document.getElementById('emailStep');
  const otpStep = document.getElementById('otpStep');
  const otpInput = document.getElementById('otpInput');
  const verifyOtpBtn = document.getElementById('verifyOtpBtn');
  const resendOtpBtn = document.getElementById('resendOtpBtn');
  let signedInUser = null;
  let pendingOtpEmail = '';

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
          closeAllModals();
          showAiBubble('Reset password', 'Use the form to set your new password.', 'Recovery');
          clearAuthCallbackParams();
        } else if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') {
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
      }
    });
    try {
      const url = new URL(window.location.href);
      const err = url.searchParams.get('error_description') || url.searchParams.get('error');
      if (err) {
        showAuthError(decodeURIComponent(err));
        clearAuthCallbackParams();
      } else if (url.searchParams.get('code') || (url.hash && url.hash.includes('access_token'))) {
        showAiBubble('Verifying…', 'Completing sign-in, please wait…', 'Auth');
      }
      if (url.hash && url.hash.includes('access_token')) {
        supabaseClient.auth.getSession().then(({ data }) => {
          if (data.session?.user) {
            setSignedInState(data.session.user.email || data.session.user.phone || data.session.user.id);
            showAiBubble('Verified!', `Signed in as <strong>${escapeHtml(data.session.user.email || '')}</strong>.`, 'Verified');
            clearAuthCallbackParams();
          }
        });
      }
    } catch {}
  } else {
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

  let deferredInstallPrompt = null;
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
  });

  // ----------------------------------------------------
  // 2. Direct Smooth Scrolling for Top Navigation Tabs
  // ----------------------------------------------------
  navLinks.forEach((link) => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      const targetId = link.dataset.target;
      const targetSection = document.getElementById(targetId);
      if (targetSection) {
        navLinks.forEach((l) => l.classList.remove('active'));
        link.classList.add('active');
        targetSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
        const card = targetSection.querySelector('.module-card');
        if (card) {
          document.querySelectorAll('.module-card').forEach((c) => c.classList.remove('section-focused'));
          card.classList.add('section-focused');
          setTimeout(() => card.classList.remove('section-focused'), 2000);
        }
      }
    });
  });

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
    if (state !== 'idle') statusOrb.classList.add(`state-${state}`);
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
    window.bubbleTimer = setTimeout(() => aiBubble.classList.remove('show'), 7000);
  }

  aiBubbleClose?.addEventListener('click', () => aiBubble.classList.remove('show'));

  function handlePromptSubmit() {
    const text = dockInput.value.trim();
    if (!text) return;
    dockInput.value = '';
    dockSend.classList.remove('active');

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
      setTimeout(() => setAgentState('idle'), 3500);
    }, 1200);
  }

  dockInput?.addEventListener('input', () => {
    dockSend.classList.toggle('active', dockInput.value.trim().length > 0);
  });

  dockInput?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); handlePromptSubmit(); }
    if (e.key === 'Escape') { dockInput.value = ''; dockInput.blur(); dockSend.classList.remove('active'); }
  });

  dockSend?.addEventListener('click', handlePromptSubmit);

  chipMention?.addEventListener('click', () => { dockInput.value += '@'; dockInput.focus(); dockSend.classList.add('active'); });
  chipAgent?.addEventListener('click', () => showAiBubble('Agent Profile', `Active persona: <strong>Umbra Assistant</strong><br>Local-first, private by design.`));
  chipAuto?.addEventListener('click', () => {
    chipAuto.classList.toggle('active');
    showAiBubble('Voice Mode', chipAuto.classList.contains('active')
      ? `Hands-free voice mode <strong>ENABLED</strong>.`
      : `Hands-free voice mode <strong>DISABLED</strong>.`);
  });
  chipScan?.addEventListener('click', () => {
    setAgentState('processing');
    showAiBubble('Screen Analyzer', 'Scanning current desktop display with vision AI…', 'Vision Model');
    setTimeout(() => { setAgentState('idle'); showAiBubble('Screen Scan Complete', 'Identified active windows, code terminals, and workspace context. Stored in memory graph.'); }, 1500);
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
  // ----------------------------------------------------
  function resetVerifyPanels() {
    const fp = document.getElementById('forgotPasswordPanel'); if (fp) fp.hidden = true;
    const form = document.getElementById('signInForm'); if (form) form.hidden = false;
    if (emailStep) emailStep.hidden = false;
    if (otpStep) otpStep.hidden = true;
    if (otpInput) otpInput.value = '';
    pendingOtpEmail = '';
  }

  function closeAllModals() {
    signInModal?.classList.remove('open');
    downloadModal?.classList.remove('open');
    demoModal?.classList.remove('open');
    installGuideModal?.classList.remove('open');
    if (modalVideo) modalVideo.pause();
    resetVerifyPanels();
  }

  function showAuthError(msg) {
    if (signInErrorEl) { signInErrorEl.textContent = msg; signInErrorEl.hidden = false; }
    else showAiBubble('Sign-in Failed', escapeHtml(msg), 'Error');
  }

  function setVerifyMode(which) {
    const forgotPanel = document.getElementById('forgotPasswordPanel');
    const form = document.getElementById('signInForm');
    if (which === 'forgot') {
      if (form) form.hidden = true;
      if (forgotPanel) forgotPanel.hidden = false;
    } else {
      if (form) form.hidden = false;
      if (forgotPanel) forgotPanel.hidden = true;
    }
  }

  // Sign In Modal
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
  });
  modalClose?.addEventListener('click', () => { setVerifyMode(null); closeAllModals(); });

  // Google OAuth — supports multiple accounts via account selector
  document.getElementById('oauthGoogle')?.addEventListener('click', async () => {
    if (!supabaseClient) {
      showAiBubble('Google Sign-In', 'Supabase not configured. Add keys to supabase-config.js.', 'Setup Required');
      return;
    }
    try {
      const { error } = await supabaseClient.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: window.location.origin + window.location.pathname,
          queryParams: {
            access_type: 'offline',
            prompt: 'select_account'
          }
        }
      });
      if (error) throw error;
      showAiBubble('Redirecting…', 'Opening Google sign-in page…', 'OAuth');
    } catch (err) {
      showAiBubble('Google Sign-In Failed', err?.message || 'Could not start Google sign-in. Check Supabase dashboard settings.', 'Error');
    }
  });

  // Forgot password
  document.getElementById('forgotPasswordLink')?.addEventListener('click', () => {
    setVerifyMode('forgot');
    const curEmail = document.getElementById('emailInput')?.value?.trim() || '';
    if (curEmail) { const fe = document.getElementById('forgotEmailInput'); if (fe) fe.value = curEmail; }
    document.getElementById('forgotEmailInput')?.focus();
  });
  document.getElementById('backToSignInBtn')?.addEventListener('click', () => {
    setVerifyMode(null);
    const errEl = document.getElementById('forgotError'); if (errEl) errEl.hidden = true;
  });
  document.getElementById('sendResetBtn')?.addEventListener('click', async () => {
    const email = document.getElementById('forgotEmailInput')?.value?.trim() || '';
    const errEl = document.getElementById('forgotError');
    if (errEl) errEl.hidden = true;
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      if (errEl) { errEl.textContent = 'Enter a valid email address.'; errEl.hidden = false; }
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
        redirectTo: window.location.origin + window.location.pathname
      });
      if (error) throw error;
      showAiBubble('Reset Link Sent', `Check <strong>${escapeHtml(email)}</strong> for the reset link.`, 'Email Sent');
      if (errEl) errEl.hidden = true;
    } catch (err) {
      if (errEl) { errEl.textContent = err instanceof Error ? err.message : 'Failed to send reset link'; errEl.hidden = false; }
    } finally { if (btn) btn.disabled = false; }
  });

  // Rate limiting: max 5 attempts per 60s per email
  const authAttempts = {};
  function checkRateLimit(email) {
    const now = Date.now();
    const key = email.toLowerCase();
    if (!authAttempts[key]) authAttempts[key] = [];
    authAttempts[key] = authAttempts[key].filter(t => now - t < 60000);
    if (authAttempts[key].length >= 5) {
      const oldest = authAttempts[key][0];
      const waitSec = Math.ceil((60000 - (now - oldest)) / 1000);
      showAuthError(`Too many attempts. Please wait ${waitSec}s before trying again.`);
      return false;
    }
    authAttempts[key].push(now);
    return true;
  }

  // Send OTP code to email
  async function sendOtp(email) {
    if (!supabaseClient) {
      // Mock mode: skip OTP
      try { localStorage.setItem('umbra-mock-user', email); } catch {}
      setSignedInState(email);
      closeAllModals();
      showAiBubble('Welcome!', `Signed in as <strong>${escapeHtml(email)}</strong> (local mode).`, 'Signed In');
      return;
    }
    if (!checkRateLimit(email)) return;

    if (modalSubmitBtn) modalSubmitBtn.disabled = true;
    const labelEl = modalSubmitBtn?.querySelector('span');
    const originalLabel = labelEl?.textContent || 'Send Verification Link';
    if (labelEl) labelEl.textContent = 'Sending…';
    try {
      const { error } = await supabaseClient.auth.signInWithOtp({
        email: email,
        options: { emailRedirectTo: window.location.origin + window.location.pathname }
      });
      if (error) throw error;
      pendingOtpEmail = email;
      if (emailStep) emailStep.hidden = true;
      if (otpStep) otpStep.hidden = false;
      if (otpInput) otpInput.focus();
      showAiBubble('Code Sent', `Check <strong>${escapeHtml(email)}</strong> for your verification code.`, 'Email Sent');
    } catch (err) {
      showAuthError('Failed to send verification code. Please try again.');
    } finally {
      if (modalSubmitBtn) modalSubmitBtn.disabled = false;
      if (labelEl) labelEl.textContent = originalLabel;
    }
  }

  // Verify OTP code
  async function verifyOtp() {
    const code = (otpInput?.value || '').trim();
    if (!code || code.length !== 6) {
      showAuthError('Enter the 6-digit code from your email.');
      return;
    }
    if (!supabaseClient || !pendingOtpEmail) return;

    if (verifyOtpBtn) verifyOtpBtn.disabled = true;
    const labelEl = verifyOtpBtn?.querySelector('span');
    const originalLabel = labelEl?.textContent || 'Verify & Sign In';
    if (labelEl) labelEl.textContent = 'Verifying…';
    try {
      const { data, error } = await supabaseClient.auth.verifyOtp({
        email: pendingOtpEmail,
        token: code,
        type: 'email'
      });
      if (error) throw error;
      closeAllModals();
      showAiBubble('Welcome!', `Signed in as <strong>${escapeHtml(pendingOtpEmail)}</strong>.`, 'Verified');
    } catch (err) {
      showAuthError('Invalid or expired code. Please try again.');
    } finally {
      if (verifyOtpBtn) verifyOtpBtn.disabled = false;
      if (labelEl) labelEl.textContent = originalLabel;
    }
  }

  // Sign In Form Submit — send OTP to email
  signInForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const emailInput = document.getElementById('emailInput');
    const email = (emailInput?.value || '').trim();
    if (signInErrorEl) { signInErrorEl.textContent = ''; signInErrorEl.hidden = true; }
    if (!email) { showAuthError('Enter your email address.'); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { showAuthError('Enter a valid email address.'); return; }
    await sendOtp(email);
  });

  // Verify OTP button
  verifyOtpBtn?.addEventListener('click', verifyOtp);
  otpInput?.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); verifyOtp(); } });

  // Resend OTP
  resendOtpBtn?.addEventListener('click', async () => {
    if (pendingOtpEmail) await sendOtp(pendingOtpEmail);
  });

  // Download Modal
  downloadBtn?.addEventListener('click', () => { closeAllModals(); downloadModal.classList.add('open'); });
  downloadModalClose?.addEventListener('click', closeAllModals);
  downloadItems.forEach((btn) => {
    btn.addEventListener('click', (e) => {
      const os = btn.dataset.os?.toUpperCase() || 'DESKTOP';
      showAiBubble('Download Started', `Opening <strong>UmbraOS for ${os}</strong> download page (v1.4.0 Public Beta).`, 'Installer');
    });
  });

  // Demo Video Modal
  demoBtn?.addEventListener('click', () => {
    closeAllModals();
    demoModal.classList.add('open');
    if (modalVideo) { modalVideo.currentTime = 0; modalVideo.play().catch(() => {}); }
  });
  demoModalClose?.addEventListener('click', closeAllModals);

  // Mobile App
  mobileWebBtn?.addEventListener('click', () => window.open('app.html', '_blank'));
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
      if (i >= steps.length) { finishInstall(); return; }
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
      if (deferredInstallPrompt) {
        deferredInstallPrompt.prompt();
        deferredInstallPrompt.userChoice.then(() => { deferredInstallPrompt = null; });
        showAiBubble('Umbra Mobile Installed', 'Launch it from your home screen like any native app!', 'Installer');
      } else {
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

  // Close modals on backdrop click
  [signInModal, downloadModal, demoModal, installGuideModal].forEach((backdrop) => {
    backdrop?.addEventListener('click', (e) => {
      if (e.target === backdrop) closeAllModals();
    });
  });

  // ----------------------------------------------------
  // 8. Global Keyboard Shortcuts & Focus Trap
  // ----------------------------------------------------
  function getFocusableElements(container) {
    return container.querySelectorAll(
      'button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])'
    );
  }

  function trapFocus(e, modal) {
    const focusable = getFocusableElements(modal);
    if (focusable.length === 0) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  }

  document.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
      e.preventDefault();
      dockInput?.focus();
      dockInput?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    if (e.key === 'Escape') {
      closeAllModals();
      aiBubble.classList.remove('show');
    }
    // Focus trap for open modals
    const openModal = document.querySelector('.modal-backdrop.open');
    if (openModal && e.key === 'Tab') {
      trapFocus(e, openModal);
    }
  });

  // ----------------------------------------------------
  // 9. Service Worker (PWA)
  // ----------------------------------------------------
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }

  // ----------------------------------------------------
  // 10. Video Error Fallback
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
