/* ─────────────────────────────────────────
   LAUREN LAMBOY — script.js
   ───────────────────────────────────────── */

// ─── Page Transition ───

window.addEventListener('DOMContentLoaded', () => {
  requestAnimationFrame(() => {
    document.body.classList.add('loaded');
  });
});

window.addEventListener('pageshow', (e) => {
  if (e.persisted) document.body.classList.add('loaded');
});

document.addEventListener('click', (e) => {
  const link = e.target.closest('a[href]');
  if (!link) return;

  const href = link.getAttribute('href');
  const isInternal = href &&
    !href.startsWith('#') &&
    !href.startsWith('mailto:') &&
    !href.startsWith('tel:') &&
    !href.startsWith('http') &&
    !href.startsWith('//');

  if (isInternal) {
    e.preventDefault();
    document.body.classList.add('leaving');
    setTimeout(() => { window.location.href = href; }, 420);
  }
}, true);

// ─── Custom Cursor — single ring ───

const ring = document.querySelector('.cursor-ring');

if (ring) {
  let mx = -100, my = -100;
  let rx = -100, ry = -100;

  document.addEventListener('mousemove', (e) => {
    mx = e.clientX;
    my = e.clientY;
  }, { passive: true });

  const lerp = () => {
    rx += (mx - rx) * 0.2;
    ry += (my - ry) * 0.2;
    ring.style.transform =
      'translate3d(' + rx + 'px, ' + ry + 'px, 0) translate(-50%, -50%)';
    requestAnimationFrame(lerp);
  };
  lerp();

  const hoverTargets = 'a, button, .masonry-item, .video-item, .work-item, .hero-img, .goodie';
  document.querySelectorAll(hoverTargets).forEach(el => {
    el.addEventListener('mouseenter', () => ring.classList.add('expand'));
    el.addEventListener('mouseleave', () => ring.classList.remove('expand'));
  });
}

// ─── Nav scroll state ───

const nav = document.querySelector('.nav');
if (nav) {
  window.addEventListener('scroll', () => {
    nav.classList.toggle('scrolled', window.scrollY > 40);
  }, { passive: true });
}

// ─── Mobile Menu ───

const toggle = document.querySelector('.nav-toggle');
const navLinks = document.querySelector('.nav-links');

if (toggle && navLinks) {
  toggle.addEventListener('click', () => {
    const open = toggle.classList.toggle('open');
    navLinks.classList.toggle('open', open);
    document.body.style.overflow = open ? 'hidden' : '';
  });

  navLinks.querySelectorAll('a').forEach(a => {
    a.addEventListener('click', () => {
      toggle.classList.remove('open');
      navLinks.classList.remove('open');
      document.body.style.overflow = '';
    });
  });
}

// ─── Scroll Reveal ───

if ('IntersectionObserver' in window) {
  const revealEls = document.querySelectorAll(
    '.masonry-item, .work-item, .section-header, ' +
    '.page-meta, .contact-heading, .contact-details, .marquee'
  );

  if (revealEls.length) {
    revealEls.forEach((el, i) => {
      el.classList.add('reveal');

      // Stagger siblings in the same grid
      // (Photo grid items get their delay when they scroll in, below,
      // so photos far down the page don't wait seconds to appear.)
      const parent = el.parentElement;
      if (parent && (parent.classList.contains('work-grid') ||
                     parent.classList.contains('video-grid'))) {
        const siblings = Array.from(parent.children);
        const idx = siblings.indexOf(el);
        if (idx > 0) el.style.transitionDelay = `${idx * 0.07}s`;
      }
    });

    const io = new IntersectionObserver((entries) => {
      let batch = 0;
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          const el = entry.target;
          // Photos arriving together fade in one after another,
          // counted from this batch only (max ~0.3s wait)
          if (el.classList.contains('masonry-item')) {
            el.style.transitionDelay = Math.min(batch++, 4) * 0.07 + 's';
          }
          entry.target.classList.add('in-view');
          io.unobserve(entry.target);
        }
      });
    }, { threshold: 0.06, rootMargin: '0px 0px -30px 0px' });

    revealEls.forEach(el => io.observe(el));
  }
}

// ─── Masonry row-span layout ───

(function () {
  const GAP = 5; // px — matches the grid's column gap (rows are 1px)

  // Read the aspect ratio from the <img>'s width/height attributes so
  // the span can be set immediately, without waiting for the (possibly
  // lazy, below-the-fold) image to load.
  function dims(img) {
    const w = parseInt(img.getAttribute('width'), 10) || img.naturalWidth;
    const h = parseInt(img.getAttribute('height'), 10) || img.naturalHeight;
    return (w && h) ? { w, h } : null;
  }

  function spanItem(item, size) {
    const w = item.getBoundingClientRect().width;
    if (!w) return;
    const h = w * (size.h / size.w) + GAP;
    item.style.gridRowEnd = 'span ' + Math.round(h);
  }

  function initMasonry() {
    const grid = document.querySelector('.masonry');
    if (!grid) return;
    grid.querySelectorAll('.masonry-item').forEach(item => {
      const img = item.querySelector('img');
      if (!img) return;
      const size = dims(img);
      if (size) {
        spanItem(item, size);
      } else {
        img.addEventListener('load', () => {
          const loaded = dims(img);
          if (loaded) spanItem(item, loaded);
        }, { once: true });
      }
    });
  }

  let resizeTimer;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(initMasonry, 100);
  }, { passive: true });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initMasonry);
  } else {
    initMasonry();
  }
})();

// ─── Photo grid — load photos ahead of the scroll, further when fast ───
// Keeps loading="lazy" in the markup, then starts each photo early:
// always ~1000px (about a screen) ahead, and when the visitor scrolls
// quickly, as far as they'll travel in the next ~1.5s (up to ~5000px),
// in whichever direction they're scrolling.

(function () {
  const pending = Array.from(document.querySelectorAll('.masonry-item img[loading="lazy"]'));
  if (!pending.length) return;

  const BASE  = 1000;  // px always loaded ahead (and behind)
  const MAX   = 5000;  // px cap for fast scrolling
  const AHEAD = 1500;  // ms of travel to look ahead at current speed

  let lastY = window.scrollY, lastT = performance.now();
  let speed = 0;       // px per ms, smoothed; + is down, − is up
  let ticking = false;

  function start(img) {
    img.loading = 'eager'; // lets the browser fetch it right away
  }

  function check() {
    ticking = false;
    const now = performance.now(), y = window.scrollY;
    const dt = Math.max(now - lastT, 1);
    speed = speed * 0.6 + ((y - lastY) / dt) * 0.4;
    lastY = y; lastT = now;

    const extra = Math.min(Math.abs(speed) * AHEAD, MAX);
    const below = BASE + (speed > 0 ? extra : 0);
    const above = BASE + (speed < 0 ? extra : 0);
    const vh = window.innerHeight;

    for (let i = pending.length - 1; i >= 0; i--) {
      const img = pending[i];
      const item = img.closest('.masonry-item');
      if (item.classList.contains('is-hidden')) continue;
      const r = item.getBoundingClientRect();
      if (r.top < vh + below && r.bottom > -above) {
        start(img);
        pending.splice(i, 1);
      }
    }
    if (!pending.length) {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    }
  }

  function onScroll() {
    if (!ticking) { ticking = true; requestAnimationFrame(check); }
  }

  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll, { passive: true });
  // Filters re-run the layout with a resize event, so they're covered too
  onScroll();
})();

// ─── Video page — click to play/pause ───

document.querySelectorAll('.video-page .video-thumb').forEach(thumb => {
  const video = thumb.querySelector('video');
  const item  = thumb.closest('.video-item');
  if (!video || !item) return;

  thumb.style.cursor = 'pointer';

  thumb.addEventListener('click', () => {
    if (video.paused) {
      video.play();
      item.classList.add('playing');
    } else {
      video.pause();
      item.classList.remove('playing');
    }
  });

  video.addEventListener('ended', () => item.classList.remove('playing'));
});

// ─── Home video reel — play only while in view ───

const reelVideos = document.querySelectorAll('.video-reel-track video');

if (reelVideos.length && 'IntersectionObserver' in window) {
  const playReelVideo = (v) => {
    const p = v.play();
    if (p && typeof p.then === 'function') {
      p.catch(err => {
        console.error(
          '[video-reel] playback failed:',
          v.getAttribute('src'),
          err && err.name ? err.name + ' — ' + err.message : err
        );
      });
    }
  };

  const reelIO = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      const v = entry.target;
      if (entry.isIntersecting) {
        playReelVideo(v);
      } else {
        v.pause();
      }
    });
  }, {
    // Start playback a bit before the clip is actually on screen so it
    // has time to buffer; fire as soon as any part crosses that margin.
    threshold: 0,
    rootMargin: '300px 0px 300px 0px'
  });

  reelVideos.forEach(v => reelIO.observe(v));
}

// ─── Photo page filters ───

(function () {
  const buttons = document.querySelectorAll('.photo-filter');
  const items   = document.querySelectorAll('.masonry-item');
  const count   = document.querySelector('.photo-count');
  if (!buttons.length || !items.length) return;

  // Works count always matches the number of photos on the page
  if (count) count.textContent = items.length;

  // "Filter" dropdown: open/close
  const menu   = document.querySelector('.photo-filters');
  const toggle = document.querySelector('.photo-filter-toggle');
  const setMenu = (open) => {
    menu.classList.toggle('open', open);
    toggle.setAttribute('aria-expanded', open);
  };
  if (menu && toggle) {
    toggle.addEventListener('click', (e) => {
      e.stopPropagation();
      setMenu(!menu.classList.contains('open'));
    });
    document.addEventListener('click', (e) => {
      if (!menu.contains(e.target)) setMenu(false);
    });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') setMenu(false); });
  }

  const applyFilter = (filter) => {
    buttons.forEach(b => {
      const on = b.dataset.filter === filter;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-pressed', on);
    });

    let shown = 0;
    items.forEach(item => {
      const match = filter === 'all' || item.dataset.cat === filter;
      item.classList.toggle('is-hidden', !match);
      if (match) {
        // Quick staggered fade-in instead of the long page-load stagger
        item.style.transitionDelay = Math.min(shown, 9) * 0.04 + 's';
        item.classList.remove('in-view');
        shown++;
      }
    });
    if (count) count.textContent = shown;

    // Re-measure row spans for photos that were hidden, then fade in
    window.dispatchEvent(new Event('resize'));
    requestAnimationFrame(() => requestAnimationFrame(() => {
      items.forEach(item => {
        if (!item.classList.contains('is-hidden')) item.classList.add('in-view');
      });
    }));
  };

  buttons.forEach(btn => {
    btn.addEventListener('click', () => {
      const filter = btn.dataset.filter;
      if (menu) setMenu(false);
      applyFilter(filter);

      // Keep the address in sync, e.g. /photo?filter=live-music
      const url = new URL(window.location.href);
      if (filter === 'all') url.searchParams.delete('filter');
      else url.searchParams.set('filter', filter);
      history.replaceState(null, '', url);
    });
  });

  // Open straight to a category from a link like /photo?filter=event
  const fromLink = new URLSearchParams(window.location.search).get('filter');
  if (fromLink && fromLink !== 'all' &&
      Array.from(buttons).some(b => b.dataset.filter === fromLink)) {
    applyFilter(fromLink);
  }
})();

// ─── Reduced motion ───

if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
  const track = document.querySelector('.marquee-track');
  if (track) track.style.animationPlayState = 'paused';
}

// ─── Lightbox ───

const masonryItems = document.querySelectorAll('.masonry-item');

if (masonryItems.length) {
  const lb     = document.createElement('div');
  lb.className = 'lightbox';
  lb.setAttribute('role', 'dialog');
  lb.setAttribute('aria-modal', 'true');
  lb.innerHTML = `
    <button class="lightbox-close" aria-label="Close">&#215;</button>
    <button class="lightbox-prev"  aria-label="Previous">&#8592;</button>
    <button class="lightbox-next"  aria-label="Next">&#8594;</button>
    <img class="lightbox-img" src="" alt="">
  `;
  document.body.appendChild(lb);

  const lbImg   = lb.querySelector('.lightbox-img');
  const lbClose = lb.querySelector('.lightbox-close');
  const lbPrev  = lb.querySelector('.lightbox-prev');
  const lbNext  = lb.querySelector('.lightbox-next');

  const imgs = Array.from(masonryItems).map(i => i.querySelector('img'));
  // Photos the lightbox steps through: only those shown by the current filter
  let list = imgs;
  let idx = 0;

  // The grid shows a lighter copy; show it straight away in the lightbox,
  // then swap in the full-size original (data-full) once it has loaded.
  const setLbImg = (img) => {
    const full = img.dataset.full;
    lbImg.src = img.currentSrc || img.src;
    lbImg.alt = img.alt || '';
    if (!full) return;
    const hi = new Image();
    hi.decoding = 'async';
    hi.onload = () => { if (list[idx] === img) lbImg.src = full; };
    hi.src = full;
  };

  const showImg = (n) => {
    idx = (n + list.length) % list.length;
    lbImg.style.opacity = '0';
    setTimeout(() => {
      setLbImg(list[idx]);
      lbImg.style.opacity = '1';
    }, 160);
  };

  const openLb = (n) => {
    list = imgs.filter(img => !img.closest('.masonry-item').classList.contains('is-hidden'));
    idx = Math.max(0, list.indexOf(imgs[n]));
    setLbImg(list[idx]);
    lb.classList.add('open');
    document.body.style.overflow = 'hidden';
  };

  const closeLb = () => {
    lb.classList.remove('open');
    document.body.style.overflow = '';
  };

  masonryItems.forEach((item, i) => {
    item.addEventListener('click', () => openLb(i));
  });

  lbClose.addEventListener('click', (e) => { e.stopPropagation(); closeLb(); });
  lbPrev.addEventListener('click',  (e) => { e.stopPropagation(); showImg(idx - 1); });
  lbNext.addEventListener('click',  (e) => { e.stopPropagation(); showImg(idx + 1); });

  lb.addEventListener('click', (e) => { if (e.target === lb) closeLb(); });

  // Swipe navigation
  let touchStartX = 0;
  lb.addEventListener('touchstart', (e) => {
    touchStartX = e.changedTouches[0].clientX;
  }, { passive: true });
  lb.addEventListener('touchend', (e) => {
    const dx = e.changedTouches[0].clientX - touchStartX;
    if (Math.abs(dx) > 44) dx < 0 ? showImg(idx + 1) : showImg(idx - 1);
  }, { passive: true });

  document.addEventListener('keydown', (e) => {
    if (!lb.classList.contains('open')) return;
    if (e.key === 'Escape')     closeLb();
    if (e.key === 'ArrowLeft')  showImg(idx - 1);
    if (e.key === 'ArrowRight') showImg(idx + 1);
  });

  if (ring) {
    [lbClose, lbPrev, lbNext, lbImg].forEach(el => {
      el.addEventListener('mouseenter', () => ring.classList.add('expand'));
      el.addEventListener('mouseleave', () => ring.classList.remove('expand'));
    });
  }
}

// ─── My goodies: camera fan (contact page) ───

const goodies = document.querySelector('.goodies');
if (goodies) {
  const goodiesToggle = goodies.querySelector('.goodies-toggle');
  const goodiesFan = goodies.querySelector('.goodies-fan');
  // Live on <body> so the full-screen overlay isn't affected by the
  // scroll-reveal transform on the contact column
  document.body.appendChild(goodiesFan);

  const setGoodies = (open) => {
    goodies.classList.toggle('open', open);
    goodiesFan.classList.toggle('open', open);
    goodiesToggle.setAttribute('aria-expanded', open);
  };
  goodiesToggle.addEventListener('click', () => setGoodies(!goodiesFan.classList.contains('open')));
  // Click anywhere (backdrop or a camera) to close
  goodiesFan.addEventListener('click', () => setGoodies(false));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') setGoodies(false); });
}
