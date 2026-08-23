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

  const avatarMicrosoft = document.getElementById('avatarMicrosoft');
  const avatarAmazon = document.getElementById('avatarAmazon');
  const avatarGoogle = document.getElementById('avatarGoogle');
  const reactionPills = document.querySelectorAll('.reaction-pill');
  const particleCanvas = document.getElementById('particleCanvas');

  const startChatHeroBtn = document.getElementById('startChatHeroBtn');
  const promptChips = document.querySelectorAll('.prompt-chip');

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
  // 3. Community Reaction Buttons & Particle Burst Effect
  // ----------------------------------------------------
  function spawnParticle(x, y, emoji) {
    const p = document.createElement('div');
    p.className = 'floating-particle';
    p.textContent = emoji;
    p.style.left = `${x}px`;
    p.style.top = `${y}px`;
    particleCanvas.appendChild(p);
    setTimeout(() => p.remove(), 1200);
  }

  reactionPills.forEach((pill) => {
    pill.addEventListener('click', () => {
      const rect = pill.getBoundingClientRect();
      const emoji = pill.querySelector('.reaction-emoji')?.textContent || '🔥';
      const countElem = pill.querySelector('.reaction-count');
      
      // Increment count
      if (countElem) {
        let count = parseInt(countElem.textContent.replace(/,/g, ''), 10) || 0;
        count += 1;
        countElem.textContent = count.toLocaleString();
      }

      pill.classList.toggle('reacted');

      // Spawn burst particles
      for (let i = 0; i < 5; i++) {
        const randomX = rect.left + rect.width / 2 + (Math.random() * 40 - 20);
        const randomY = rect.top + (Math.random() * 20 - 10);
        setTimeout(() => spawnParticle(randomX, randomY, emoji), i * 80);
      }
    });
  });

  // ----------------------------------------------------
  // 4. Trust Avatars Testimonial Popovers
  // ----------------------------------------------------
  const testimonials = {
    microsoft: {
      name: 'Elena Rostova',
      role: 'Principal Engineer at Microsoft',
      quote: '"UmbraOS is the first desktop AI assistant where speech-to-speech feels instantaneous and truly remembers my codebase context without sending data to third parties."'
    },
    amazon: {
      name: 'David Chen',
      role: 'Staff Architect at AWS',
      quote: '"The local memory graph in Umbra is a game changer. It indexes meeting transcripts, terminal logs, and project vaults in sub-12ms local queries."'
    },
    google: {
      name: 'Siddharth Patel',
      role: 'AI Research Lead at Google',
      quote: '"Switching seamlessly between Gemini 2.0 Flash and local voice engines gives me uncompromised speed with total local privacy."'
    }
  };

  function showTestimonial(key) {
    const t = testimonials[key];
    if (t) {
      showAiBubble(t.name, `<em>"${t.quote}"</em><br><small style="color:#00D4FF;">— ${t.role}</small>`, 'Verified Engineer');
    }
  }

  avatarMicrosoft?.addEventListener('click', () => showTestimonial('microsoft'));
  avatarAmazon?.addEventListener('click', () => showTestimonial('amazon'));
  avatarGoogle?.addEventListener('click', () => showTestimonial('google'));

  // ----------------------------------------------------
  // 5. AI State Machine (idle -> listening -> processing -> speaking)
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
  function showAiBubble(title, message, badge = 'Local Gemini 2.0') {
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
        reply += `I analyzed your active workspace: Found 4 open panels, code editor active, and voice engine connected on port 3900.`;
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

      showAiBubble('Umbra Response', reply, 'Voice Synthesized');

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
    showAiBubble('Agent Profile', `Active persona: <strong>Dev & Research Assistant</strong><br>Using local Gemini Flash with quota-resilient failover.`);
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
  // ----------------------------------------------------
  function closeAllModals() {
    signInModal?.classList.remove('open');
    downloadModal?.classList.remove('open');
    demoModal?.classList.remove('open');
    if (modalVideo) {
      modalVideo.pause();
    }
  }

  // Sign In Modal
  signInBtn?.addEventListener('click', () => {
    closeAllModals();
    signInModal.classList.add('open');
    document.getElementById('emailInput')?.focus();
  });
  modalClose?.addEventListener('click', closeAllModals);

  signInForm?.addEventListener('submit', (e) => {
    e.preventDefault();
    const email = document.getElementById('emailInput')?.value;
    closeAllModals();
    showAiBubble('Welcome Back!', `Signed in as <strong>${escapeHtml(email)}</strong>. Local vault synchronizing with cloud session.`, 'Auth Verified');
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

  // Close when clicking outside modal card
  [signInModal, downloadModal, demoModal].forEach((backdrop) => {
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
  // 9. Video Error Fallback & Auto-play recovery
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
