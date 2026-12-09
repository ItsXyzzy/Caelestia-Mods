(() => {
  const root = document.documentElement;
  root.classList.add('js');
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');

  /* ------------------------------------------------------------------
     Shapes. Polar approximations of shapes from the M3 shape library
     (Cookie9Sided, Cookie6Sided, Clover4Leaf, Sunny, Flower, Circle).
     Each returns a radius for angle t, normalised so the max is 1.
     ------------------------------------------------------------------ */
  const lobed = (n, depth) => t => (1 - depth + depth * Math.cos(n * t));
  const SHAPES = {
    circle:  () => 1,
    cookie9: lobed(9, 0.085),
    cookie6: lobed(6, 0.11),
    clover4: lobed(4, 0.17),
    sunny:   lobed(8, 0.07),
    flower:  lobed(8, 0.18),
  };
  const N = 180;
  const sample = name => Array.from({ length: N }, (_, i) => SHAPES[name]((i / N) * Math.PI * 2));

  function pathFrom(radii, size, rot = 0) {
    const c = size / 2;
    let d = '';
    for (let i = 0; i < N; i++) {
      const t = (i / N) * Math.PI * 2 + rot;
      const r = Math.max(0, radii[i]) * c * 0.96;
      d += (i ? 'L' : 'M') + (c + r * Math.cos(t)).toFixed(4) + ' ' + (c + r * Math.sin(t)).toFixed(4);
    }
    return d + 'Z';
  }

  // Static decorative shapes
  document.querySelectorAll('path[data-shape]').forEach(p => {
    p.setAttribute('d', pathFrom(sample(p.dataset.shape), +p.dataset.size || 100, -Math.PI / 2));
  });

  /* ------------------------------------------------------------------
     Hero shape morph, driven by a real spring:
     M3 Expressive slow spatial — stiffness 200, damping ratio 0.8.
     ------------------------------------------------------------------ */
  const morphPath = document.getElementById('morph-path');
  const morphBtn = document.getElementById('hero-morph');
  if (morphPath) {
    const cycle = ['cookie9', 'clover4', 'sunny', 'cookie6', 'flower'].map(sample);
    const STIFF = 200, ZETA = 0.8, DAMP = 2 * ZETA * Math.sqrt(STIFF);
    const HOLD = 2600; // ms between morphs — design decision
    let from = 0, to = 0, p = 1, v = 0, rot = 0, rotV = 0, rotTarget = 0;
    let last = 0, settledAt = 0, visible = true;

    const draw = () => {
      const a = cycle[from], b = cycle[to];
      const r = a.map((x, i) => x + (b[i] - x) * p);
      morphPath.setAttribute('d', pathFrom(r, 1, rot - Math.PI / 2));
    };
    // Mod slides: each morph also moves to the next mod's screenshot
    const slides = [...document.querySelectorAll('.hero-slide')];
    const dots = [...document.querySelectorAll('.hero-dot')];
    const badgeIcon = document.getElementById('hero-badge-icon');
    const badgeText = document.getElementById('hero-badge-text');
    let slide = 0;
    const show = i => {
      slide = i;
      slides.forEach((s, j) => s.classList.toggle('is-on', j === i));
      dots.forEach((d, j) => d.setAttribute('aria-pressed', String(j === i)));
      badgeIcon.textContent = dots[i].dataset.icon;
      badgeText.textContent = dots[i].dataset.label;
    };

    const next = (target = (slide + 1) % slides.length) => {
      from = to; to = (to + 1) % cycle.length;
      p = 0; v = 0;
      rotTarget += Math.PI / 4; // a quarter-turn-ish spin with each morph
      show(target);
    };
    dots.forEach((d, i) => d.addEventListener('click', () => {
      if (i !== slide) { next(i); settledAt = 0; }
    }));
    const tick = now => {
      const dt = Math.min((now - (last || now)) / 1000, 1 / 30);
      last = now;
      if (visible && !document.hidden) {
        // morph spring
        const a = -STIFF * (p - 1) - DAMP * v;
        v += a * dt; p += v * dt;
        // rotation spring (same tokens)
        const ra = -STIFF * (rot - rotTarget) - DAMP * rotV;
        rotV += ra * dt; rot += rotV * dt;
        const settled = Math.abs(p - 1) < 0.0005 && Math.abs(v) < 0.0005;
        if (settled) {
          if (!settledAt) settledAt = now;
          else if (now - settledAt > HOLD && !reduceMotion.matches && !paused) { next(); settledAt = 0; }
        } else settledAt = 0;
        draw();
      }
      requestAnimationFrame(tick);
    };
    draw();
    requestAnimationFrame(tick);
    morphBtn.addEventListener('click', () => { next(); settledAt = 0; });
    // Hovering or focusing the dots pauses the auto-advance
    let paused = false;
    const dotRow = document.querySelector('.hero-dots');
    ['pointerenter', 'focusin'].forEach(e => dotRow.addEventListener(e, () => { paused = true; }));
    ['pointerleave', 'focusout'].forEach(e => dotRow.addEventListener(e, () => { paused = false; settledAt = 0; }));
    new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(morphBtn);
  }

  /* ------------------------------------------------------------------
     Theme toggle with a circular reveal from the button
     ------------------------------------------------------------------ */
  const toggle = document.getElementById('theme-toggle');
  const syncToggle = () => {
    const dark = root.dataset.theme === 'dark';
    toggle.setAttribute('aria-pressed', String(dark));
  };
  syncToggle();
  toggle.addEventListener('click', () => {
    const nextTheme = root.dataset.theme === 'dark' ? 'light' : 'dark';
    const apply = () => {
      root.dataset.theme = nextTheme;
      localStorage.setItem('theme', nextTheme);
      syncToggle();
    };
    if (!document.startViewTransition || reduceMotion.matches) { apply(); return; }
    const b = toggle.getBoundingClientRect();
    const x = b.left + b.width / 2, y = b.top + b.height / 2;
    const r = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    document.startViewTransition(apply).ready.then(() => {
      root.animate(
        { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${r}px at ${x}px ${y}px)`] },
        // Expressive slow spatial (web fallback curve)
        { duration: 650, easing: 'cubic-bezier(0.39, 1.29, 0.35, 0.98)', pseudoElement: '::view-transition-new(root)' }
      );
    });
  });
  // Follow the OS setting until the user picks one
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', e => {
    if (localStorage.getItem('theme')) return;
    root.dataset.theme = e.matches ? 'dark' : 'light';
    syncToggle();
  });

  /* ------------------------------------------------------------------
     Contact card link. Hover morphs cookie9 → clover4 with a spin, on the
     M3 Expressive fast spatial spring (stiffness 800, damping ratio 0.6).
     Clicking grows the current shape over the page in craigdowdall.dev's
     background, so its own entry animation picks up where this one ends.
     ------------------------------------------------------------------ */
  const meBtn = document.getElementById('me-btn');
  const mePath = document.getElementById('me-path');
  const meRest = sample('cookie9'), meHover = sample('clover4');
  const meShape = p => meRest.map((x, i) => x + (meHover[i] - x) * p);
  {
    const STIFF = 800, DAMP = 2 * 0.6 * Math.sqrt(STIFF);
    let p = 0, v = 0, target = 0, rot = 0, rotV = 0, rotTarget = 0, last = 0, running = false;
    const tick = now => {
      const dt = Math.min((now - (last || now)) / 1000, 1 / 30);
      last = now;
      v += (-STIFF * (p - target) - DAMP * v) * dt; p += v * dt;
      rotV += (-STIFF * (rot - rotTarget) - DAMP * rotV) * dt; rot += rotV * dt;
      mePath.setAttribute('d', pathFrom(meShape(p), 1, rot - Math.PI / 2));
      const settled = Math.abs(p - target) < 0.001 && Math.abs(v) < 0.001 && Math.abs(rot - rotTarget) < 0.001;
      if (settled) { running = false; last = 0; } else requestAnimationFrame(tick);
    };
    const go = on => {
      if (reduceMotion.matches) return;
      target = on ? 1 : 0;
      rotTarget = on ? Math.PI / 4 : 0;
      if (!running) { running = true; requestAnimationFrame(tick); }
    };
    ['pointerenter', 'focus'].forEach(e => meBtn.addEventListener(e, () => go(true)));
    ['pointerleave', 'blur'].forEach(e => meBtn.addEventListener(e, () => go(false)));

    meBtn.addEventListener('click', e => {
      if (reduceMotion.matches || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      const b = meBtn.querySelector('svg').getBoundingClientRect();
      const x = b.left + b.width / 2, y = b.top + b.height / 2;
      const R = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
      // The cookie's valleys must still clear the far corner at full size
      const D = Math.ceil(2.6 * R);
      const wipe = document.createElement('div');
      wipe.className = 'me-wipe';
      Object.assign(wipe.style, { width: D + 'px', height: D + 'px', left: x - D / 2 + 'px', top: y - D / 2 + 'px' });
      document.body.append(wipe);
      const clip = r => `path('${pathFrom(r, D, -Math.PI / 2)}')`;
      const s0 = b.width / D;
      wipe.animate({
        clipPath: [clip(meShape(p)), clip(meRest)],
        transform: [`scale(${s0}) rotate(${rot}rad)`, `scale(1) rotate(${rot + Math.PI / 3}rad)`],
      }, { duration: 650, easing: 'cubic-bezier(0.39, 1.29, 0.35, 0.98)', fill: 'forwards' });
      // The screen is covered by ~250ms; start loading while the spin settles
      setTimeout(() => { location.href = meBtn.href; }, 400);
      // Back button restores this page from the bfcache: drop the wipe
      addEventListener('pageshow', () => wipe.remove(), { once: true });
    });
  }

  /* ------------------------------------------------------------------
     Scroll reveal
     ------------------------------------------------------------------ */
  const io = new IntersectionObserver(entries => {
    entries.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } });
  }, { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });
  document.querySelectorAll('.reveal').forEach(el => io.observe(el));

  /* ------------------------------------------------------------------
     App bar: surface-container on scroll + active section link
     ------------------------------------------------------------------ */
  const bar = document.querySelector('.app-bar');
  const onScroll = () => bar.classList.toggle('scrolled', scrollY > 8);
  addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  // App bar links (wide screens) and the bottom navigation bar (phones)
  const navLinks = [...document.querySelectorAll('.app-bar-links a, .nav-bar a')];
  const setActive = id => navLinks.forEach(a => {
    const on = a.hash.slice(1) === id;
    a.classList.toggle('active', on);
    if (on) a.setAttribute('aria-current', 'location'); else a.removeAttribute('aria-current');
  });
  const sectionIO = new IntersectionObserver(entries => {
    entries.forEach(e => { if (e.isIntersecting) setActive(e.target.id); });
  }, { rootMargin: '-45% 0px -50% 0px' });
  // Clear the highlight once the hero is back in the middle of the screen
  const firstMod = document.querySelector('.mod');
  addEventListener('scroll', () => {
    if (firstMod.getBoundingClientRect().top > innerHeight * 0.5) setActive(null);
  }, { passive: true });
  document.querySelectorAll('.mod').forEach(m => sectionIO.observe(m));

  /* ------------------------------------------------------------------
     Connected button groups switch the screenshot
     ------------------------------------------------------------------ */
  document.querySelectorAll('.cbg').forEach(group => {
    const shot = group.closest('.mod-media').querySelector('.shot');
    group.addEventListener('click', e => {
      const btn = e.target.closest('.cbg-btn');
      if (!btn) return;
      group.querySelectorAll('.cbg-btn').forEach(b => b.setAttribute('aria-pressed', String(b === btn)));
      shot.querySelectorAll('img').forEach(img => img.classList.toggle('is-on', img.dataset.view === btn.dataset.target));
    });
  });

  /* ------------------------------------------------------------------
     Lightbox
     ------------------------------------------------------------------ */
  const box = document.getElementById('lightbox');
  const boxImg = box.querySelector('img');
  document.querySelectorAll('.shot-open').forEach(btn => {
    btn.addEventListener('click', () => {
      const img = btn.querySelector('img.is-on');
      boxImg.src = img.dataset.full || img.src;
      boxImg.alt = img.alt + ' Full desktop screenshot.';
      box.showModal();
    });
  });
  box.querySelector('.lightbox-close').addEventListener('click', () => box.close());
  box.addEventListener('click', e => { if (e.target === box) box.close(); });
})();
