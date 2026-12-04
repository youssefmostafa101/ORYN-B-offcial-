// ORYN-B homepage interactions: scroll reveal, product pop-ups and the scratch-card pop-up.
// The email sign-up is the one real EmailOctopus embed inside the scratch pop-up.
// Never post emails anywhere else and never put API keys in this file.
(() => {
  'use strict';
  window.orynReady = true;

  const doc = document;
  const root = doc.documentElement;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const SEEN_KEY = 'orynb-scratch-seen-v3';
  const AUTO_OPEN_DELAY = 5000;
  const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), iframe, [tabindex]:not([tabindex="-1"])';

  /* ---------- Fade up on scroll ---------- */
  const revealEls = [...doc.querySelectorAll('.reveal')];
  if (reducedMotion.matches || !('IntersectionObserver' in window)) {
    revealEls.forEach(el => el.classList.add('is-in'));
  } else {
    const io = new IntersectionObserver(entries => {
      let order = 0;
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.style.setProperty('--delay', `${Math.min(order++, 3) * 0.1}s`);
        entry.target.classList.add('is-in');
        io.unobserve(entry.target);
      }
    }, {rootMargin: '0px 0px -8% 0px', threshold: 0.12});
    revealEls.forEach(el => io.observe(el));
  }

  /* ---------- Pop-up basics (native <dialog>) ---------- */
  const dialogs = [...doc.querySelectorAll('dialog')];

  function visibleFocusables(dialog) {
    return [...dialog.querySelectorAll(FOCUSABLE)]
      .filter(el => el.getClientRects().length > 0 && !el.closest('[hidden]'));
  }

  function openDialog(dialog, opener) {
    if (!dialog || dialog.open) return;
    dialog.returnFocusTo = opener || doc.activeElement;
    // Locking the page hides a desktop scrollbar. Pad by its width so the page doesn't jump sideways.
    if (!root.classList.contains('modal-open')) {
      root.style.setProperty('--scrollbar', `${Math.max(0, window.innerWidth - root.clientWidth)}px`);
    }
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.setAttribute('open', '');
    root.classList.add('modal-open');
    // Start on the pop-up itself, not on ×: screen readers read the pop-up's name first,
    // and no focus ring flashes on × when the scratch card opens on its own.
    dialog.focus({preventScroll: true});
  }

  function closeDialog(dialog, {restoreFocus = true} = {}) {
    if (!dialog || !dialog.open) return;
    dialog.skipFocusRestore = !restoreFocus;
    if (typeof dialog.close === 'function') dialog.close();
    else { dialog.removeAttribute('open'); dialog.dispatchEvent(new Event('close')); }
    if (!doc.querySelector('dialog[open]')) root.classList.remove('modal-open');
  }

  dialogs.forEach(dialog => {
    dialog.addEventListener('close', () => {
      if (!doc.querySelector('dialog[open]')) root.classList.remove('modal-open');
      const target = dialog.returnFocusTo;
      dialog.returnFocusTo = null;
      if (!dialog.skipFocusRestore && target && target.isConnected && typeof target.focus === 'function') {
        target.focus({preventScroll: true});
      }
      dialog.skipFocusRestore = false;
    });

    // Backdrop click: the press and the release must both land outside the pop-up box.
    let pressedOnBackdrop = false;
    dialog.addEventListener('pointerdown', event => { pressedOnBackdrop = event.target === dialog; });
    dialog.addEventListener('click', event => {
      if (event.target === dialog && pressedOnBackdrop) closeDialog(dialog);
      pressedOnBackdrop = false;
    });

    // Esc closes (native "cancel"), and Tab stays inside the pop-up.
    dialog.addEventListener('cancel', event => { event.preventDefault(); closeDialog(dialog); });
    dialog.addEventListener('keydown', event => {
      if (event.key === 'Escape') { event.preventDefault(); closeDialog(dialog); return; }
      if (event.key !== 'Tab') return;
      const items = visibleFocusables(dialog);
      if (!items.length) { event.preventDefault(); return; }
      const first = items[0];
      const last = items[items.length - 1];
      const active = doc.activeElement;
      if (event.shiftKey && (active === first || !dialog.contains(active) || active === dialog)) {
        event.preventDefault(); last.focus();
      } else if (!event.shiftKey && (active === last || !dialog.contains(active))) {
        event.preventDefault(); first.focus();
      }
    });

    dialog.querySelectorAll('[data-close]').forEach(button => {
      button.addEventListener('click', () => closeDialog(dialog));
    });
  });

  /* ---------- Product pop-ups ---------- */
  doc.querySelectorAll('[data-open-product]').forEach(button => {
    const dialog = doc.getElementById(button.dataset.openProduct);
    if (!dialog) return;
    const main = dialog.querySelector('.pmodal-main');
    // Start loading the first photo as soon as someone shows interest in the panel.
    const warm = () => { if (main) main.loading = 'eager'; };
    button.addEventListener('pointerenter', warm, {once: true});
    button.addEventListener('focus', warm, {once: true});
    button.addEventListener('click', () => openDialog(dialog, button));
  });

  doc.querySelectorAll('.pmodal').forEach(dialog => {
    const main = dialog.querySelector('.pmodal-main');
    const thumbs = [...dialog.querySelectorAll('.thumb')];
    let swapToken = 0;

    const sources = base => ({
      src: `${base}-600.webp`,
      srcset: `${base}-600.webp 600w, ${base}-1200.webp 1200w`
    });

    thumbs.forEach(thumb => {
      thumb.addEventListener('click', async () => {
        thumbs.forEach(other => other.setAttribute('aria-pressed', String(other === thumb)));
        const token = ++swapToken;
        const next = sources(thumb.dataset.photo);
        // Decode the new photo first so the swap doesn't flash an empty frame.
        const preload = new Image();
        preload.sizes = main.sizes;
        preload.srcset = next.srcset;
        preload.src = next.src;
        try { await preload.decode(); } catch (error) { /* swap anyway */ }
        if (token !== swapToken) return;
        main.srcset = next.srcset;
        main.src = next.src;
        main.alt = thumb.dataset.alt;
      });
    });

    // Warm the other gallery photos once the pop-up is open, so thumbnail clicks feel instant.
    dialog.addEventListener('pointerover', () => {
      if (dialog.dataset.warmed) return;
      dialog.dataset.warmed = '1';
      thumbs.slice(1).forEach(thumb => {
        const img = new Image();
        img.sizes = main.sizes;
        img.srcset = sources(thumb.dataset.photo).srcset;
      });
    });
  });

  /* ---------- Scratch-card pop-up ---------- */
  const offer = doc.getElementById('offer-modal');
  if (!offer) return;

  const canvas = offer.querySelector('.scratch-canvas');
  const revealButton = offer.querySelector('[data-reveal]');
  const formPanel = offer.querySelector('.offer-form');
  const formLabel = offer.querySelector('.offer-form-label');
  const donePanel = offer.querySelector('.done');
  const doneTitle = offer.querySelector('.done-title');
  const status = offer.querySelector('[data-status]');
  const emailHost = doc.getElementById('eo-form-host');
  const W = canvas.width;
  const H = canvas.height;
  const BRUSH = 48;

  let ctx = null;
  let revealed = false;
  let scratched = false;
  let drawing = false;
  let lastPoint = null;
  let lastCheck = 0;
  let fontsRequested = false;

  const hasSeen = () => { try { return sessionStorage.getItem(SEEN_KEY) === '1'; } catch (error) { return false; } };
  const markSeen = () => { try { sessionStorage.setItem(SEEN_KEY, '1'); } catch (error) { /* private mode */ } };

  function paintCover() {
    ctx.globalCompositeOperation = 'source-over';
    const gradient = ctx.createLinearGradient(0, 0, W, H);
    gradient.addColorStop(0, '#D9D3C1');
    gradient.addColorStop(0.5, '#EFEADB');
    gradient.addColorStop(1, '#CFC8B3');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(11,20,15,0.08)';
    ctx.lineWidth = 2;
    for (let i = -400; i < W; i += 16) {
      ctx.beginPath(); ctx.moveTo(i, H); ctx.lineTo(i + 400, 0); ctx.stroke();
    }
    ctx.fillStyle = '#0B140F';
    ctx.textAlign = 'center';
    ctx.font = '104px Anton, Impact, sans-serif';
    ctx.fillText('SCRATCH HERE', W / 2, 225);
    ctx.font = '700 24px Inter, sans-serif';
    ctx.fillText('DRAG ACROSS THE CARD', W / 2, 285);
  }

  function prepareCard() {
    if (revealed || scratched) return; // keep any scratching already done
    if (!ctx) ctx = canvas.getContext('2d', {willReadFrequently: true});
    if (!ctx) { reveal(); return; }
    paintCover();
    if (!fontsRequested && doc.fonts && doc.fonts.load) {
      fontsRequested = true;
      Promise.all([doc.fonts.load('104px Anton'), doc.fonts.load('700 24px Inter')])
        .then(() => { if (!scratched && !revealed) paintCover(); })
        .catch(() => {});
    }
  }

  function pointFrom(event) {
    const box = canvas.getBoundingClientRect();
    return {
      x: (event.clientX - box.left) * (W / box.width),
      y: (event.clientY - box.top) * (H / box.height)
    };
  }

  function scratchTo(point) {
    ctx.globalCompositeOperation = 'destination-out';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = BRUSH * 2;
    if (lastPoint) {
      ctx.beginPath(); ctx.moveTo(lastPoint.x, lastPoint.y); ctx.lineTo(point.x, point.y); ctx.stroke();
    }
    ctx.beginPath(); ctx.arc(point.x, point.y, BRUSH, 0, Math.PI * 2); ctx.fill();
    lastPoint = point;
    scratched = true;
  }

  // Reveal once about half of the card is scratched off.
  function checkScratched() {
    if (revealed || !ctx) return;
    const pixels = ctx.getImageData(0, 0, W, H).data;
    let clear = 0;
    let total = 0;
    for (let i = 3; i < pixels.length; i += 64) { total++; if (pixels[i] === 0) clear++; }
    if (clear / total > 0.5) reveal();
  }

  canvas.addEventListener('pointerdown', event => {
    if (revealed || !ctx) return;
    event.preventDefault();
    drawing = true;
    lastPoint = null;
    if (canvas.setPointerCapture) canvas.setPointerCapture(event.pointerId);
    scratchTo(pointFrom(event));
  });
  canvas.addEventListener('pointermove', event => {
    if (!drawing || revealed) return;
    const events = event.getCoalescedEvents ? event.getCoalescedEvents() : [];
    (events.length ? events : [event]).forEach(e => scratchTo(pointFrom(e)));
    const now = performance.now();
    if (now - lastCheck > 160) { lastCheck = now; checkScratched(); }
  });
  const stopDrawing = () => {
    if (!drawing) return;
    drawing = false;
    lastPoint = null;
    checkScratched();
  };
  canvas.addEventListener('pointerup', stopDrawing);
  canvas.addEventListener('pointercancel', stopDrawing);
  canvas.addEventListener('lostpointercapture', stopDrawing);

  function reveal() {
    if (revealed) return;
    revealed = true;
    drawing = false;
    const focusWasOnButton = doc.activeElement === revealButton;
    canvas.classList.add('is-gone');
    if (reducedMotion.matches) canvas.hidden = true;
    else window.setTimeout(() => { canvas.hidden = true; }, 500);
    revealButton.hidden = true;
    formPanel.hidden = false;
    status.textContent = 'Buy 1, get 1 free when we launch.';
    if (focusWasOnButton || !offer.contains(doc.activeElement)) formLabel.focus({preventScroll: true});
  }
  revealButton.addEventListener('click', reveal);

  function showSaved(note) {
    if (!donePanel.hidden) return;
    if (note) {
      const line = doc.createElement('p');
      line.className = 'done-note';
      line.textContent = note;
      donePanel.querySelector('[data-close]').before(line);
    }
    formPanel.hidden = true;
    donePanel.hidden = false;
    doneTitle.focus({preventScroll: true});
  }

  function openOffer(opener) {
    markSeen();
    openDialog(offer, opener);
    prepareCard();
  }

  doc.querySelectorAll('[data-open-offer]').forEach(button => {
    button.addEventListener('click', () => openOffer(button));
  });

  // "Scratch to get 1 free when we launch" in a product pop-up: close it, then open the scratch card.
  doc.querySelectorAll('[data-product-to-offer]').forEach(button => {
    button.addEventListener('click', () => {
      const product = button.closest('dialog');
      const opener = product && product.returnFocusTo;
      closeDialog(product, {restoreFocus: false});
      openOffer(opener);
    });
  });

  /* ---------- EmailOctopus embed ---------- */
  if (emailHost) {
    // Use the approved design words on the real embedded form once EmailOctopus has drawn it.
    const adaptEmbed = () => {
      const input = emailHost.querySelector('input[type="email"]');
      if (input && !input.dataset.oryn) {
        input.dataset.oryn = '1';
        input.placeholder = 'you@email.com';
        // If EmailOctopus left the field without a label, name it with the design's question.
        const named = (input.labels && input.labels.length) || input.hasAttribute('aria-label') || input.hasAttribute('aria-labelledby');
        if (!named) input.setAttribute('aria-labelledby', 'offer-form-label');
      }
      const submit = emailHost.querySelector('form button[type="submit"], form button:not([type]), form input[type="submit"]');
      if (submit && !submit.dataset.oryn) {
        submit.dataset.oryn = '1';
        if (submit.tagName === 'INPUT') submit.value = 'Save my offer';
        else if (!submit.children.length) submit.textContent = 'Save my offer';
      }
    };
    new MutationObserver(adaptEmbed).observe(emailHost, {childList: true, subtree: true});
    adaptEmbed();

    // EmailOctopus shows its own message after a good sign-up and hides its form.
    // When that happens, show the design's "SAVED." screen instead.
    emailHost.addEventListener('submit', () => {
      const started = Date.now();
      const formShowing = () => {
        const form = emailHost.querySelector('form');
        return !!form && form.getClientRects().length > 0 && getComputedStyle(form).visibility !== 'hidden';
      };
      const watcher = new MutationObserver(() => {
        if (!formShowing()) {
          watcher.disconnect();
          // If the list uses double opt-in, EmailOctopus asks people to confirm their email.
          // Keep that instruction on the "SAVED." screen so nobody misses it.
          const message = (emailHost.innerText || '').trim();
          showSaved(/confirm|inbox|check your e-?mail/i.test(message) ? message : '');
        }
        else if (Date.now() - started > 30000) watcher.disconnect();
      });
      watcher.observe(emailHost, {childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'style', 'hidden']});
    }, true);
  }

  /* ---------- Open on its own 5 seconds after the page loads, once per session ---------- */
  const scheduleAutoOpen = () => {
    window.setTimeout(() => {
      if (hasSeen() || doc.querySelector('dialog[open]')) return;
      openOffer(null);
    }, AUTO_OPEN_DELAY);
  };
  if (doc.readyState === 'complete') scheduleAutoOpen();
  else window.addEventListener('load', scheduleAutoOpen, {once: true});
})();
