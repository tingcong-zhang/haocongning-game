// 练习区和看板共用同一播放器与计时条。
function createTimeline(video) {
  const box = $('#video-timer'),
    canvas = $('#vt-canvas'),
    ctx = canvas.getContext('2d');
  const nowEl = $('#vt-now'),
    durEl = $('#vt-dur'),
    rateEl = $('#vt-rate'),
    playBtn = $('#vt-play'),
    muteBtn = $('#vt-mute'),
    follow = $('#vt-follow');
  const speedSel = $('#vt-speed'),
    viewLabel = $('#vt-view-label'),
    over = $('#vt-over'),
    tip = $('#vt-tip'),
    win = $('#vt-win'),
    ph = $('#vt-ph');
  const SPEEDS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2];
  const STEPS = [0.1, 0.2, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600];
  const MIN_SPAN = 1;
  let dur = 0,
    view = [0, 0],
    hover = null,
    dirty = true,
    scrub = false,
    resume = false,
    ovDrag = null;
  speedSel.innerHTML = SPEEDS.map(
    (r) => '<option value="' + r + '"' + (r === 1 ? ' selected' : '') + '>' + r + '×</option>',
  ).join('');
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v)),
    snap = (t) => Math.round(t * 10) / 10;
  function fmt(t) {
    const n = Math.floor(Math.max(0, t) * 10 + 1e-6),
      d = n % 10,
      s = Math.floor(n / 10) % 60,
      m = Math.floor(n / 600) % 60,
      h = Math.floor(n / 36000),
      ss = String(s).padStart(2, '0');
    return h ? h + ':' + String(m).padStart(2, '0') + ':' + ss + '.' + d : m + ':' + ss + '.' + d;
  }
  function fmtTick(t, step) {
    if (step < 1) return fmt(t);
    const n = Math.round(t),
      s = n % 60,
      m = Math.floor(n / 60) % 60,
      h = Math.floor(n / 3600),
      ss = String(s).padStart(2, '0');
    return h ? h + ':' + String(m).padStart(2, '0') + ':' + ss : m + ':' + ss;
  }
  function parse(str) {
    const parts = str.trim().replace(/[：]/g, ':').split(':');
    if (!parts.length || parts.length > 3 || parts.some((x) => x === '' || isNaN(x))) return null;
    return parts.reduce((a, x) => a * 60 + parseFloat(x), 0);
  }
  function pick(pps) {
    const major = STEPS.find((s) => s * pps >= 64) ?? STEPS[STEPS.length - 1];
    const minor = [major / 10, major / 5, major / 2].find((s) => s >= 0.1 - 1e-9 && s * pps >= 6) ?? null;
    return { major, minor };
  }
  const x2t = (x) => view[0] + (x / canvas.clientWidth) * (view[1] - view[0]);
  const t2x = (t) => {
    const span = view[1] - view[0];
    return span > 0 ? ((t - view[0]) / span) * canvas.clientWidth : 0;
  };
  function setView(a, b) {
    if (!dur) return;
    const span = clamp(b - a, Math.min(MIN_SPAN, dur), dur);
    a = clamp(a, 0, dur - span);
    view = [a, a + span];
    dirty = true;
  }
  function zoom(f, at) {
    if (!dur) return;
    const a = view[0],
      b = view[1],
      anchor = at ?? (video.currentTime >= a && video.currentTime <= b ? video.currentTime : (a + b) / 2);
    const span = (b - a) * f,
      ratio = (anchor - a) / (b - a);
    setView(anchor - span * ratio, anchor - span * ratio + span);
  }
  function ensureVisible(t) {
    const span = view[1] - view[0];
    if (t < view[0] || t > view[1]) setView(t - span * 0.1, t - span * 0.1 + span);
  }
  function seek(t) {
    if (!dur) return;
    video.currentTime = clamp(t, 0, dur);
    dirty = true;
  }
  function stepBy(delta) {
    if (!dur) return;
    video.pause();
    const base = Math.floor(video.currentTime * 10 + 1e-6) / 10; /* 以当前显示值为基准，避免误差累积 */
    seek(snap(base + delta));
    ensureVisible(video.currentTime);
  }
  function toggle() {
    if (!dur) return;
    video.paused || video.ended ? video.play().catch(() => {}) : video.pause();
  }
  function setRate(r) {
    video.playbackRate = r;
    sync();
    dirty = true;
  }
  function sync() {
    playBtn.textContent = video.paused || video.ended ? '▶' : '❚❚';
    rateEl.textContent = video.playbackRate + '×';
    muteBtn.textContent = video.muted ? '🔇' : '🔊';
    const rate = String(video.playbackRate);
    if (Array.prototype.some.call(speedSel.options, (o) => o.value === rate)) speedSel.value = rate;
  }
  function setDur() {
    const d = video.duration;
    if (!isFinite(d) || d <= 0) {
      dirty = true;
      return;
    }
    const first = dur < 0.001;
    dur = d;
    if (first) view = [0, d];
    else {
      const span = Math.min(view[1] - view[0] || d, d),
        a = clamp(view[0], 0, d - span);
      view = [a, a + span];
    }
    durEl.textContent = '/ ' + fmt(d);
    dirty = true;
  }
  function resize() {
    const dpr = window.devicePixelRatio || 1,
      W = canvas.clientWidth,
      H = canvas.clientHeight;
    if (!W || !H) return;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    dirty = true;
  }
  function roundRect(x, y, w, h, r) {
    if (w <= 0 || h <= 0) return;
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(x, y, w, h, Math.min(r, w / 2)) : ctx.rect(x, y, w, h);
    ctx.fill();
  }
  function draw() {
    const W = canvas.clientWidth,
      H = canvas.clientHeight;
    if (!W || !H) return;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, W, H);
    if (!dur) return;
    const RULER = 22,
      TY = RULER + 4,
      TH = Math.max(8, H - TY - 4);
    const a = view[0],
      b = view[1],
      pps = W / (b - a),
      { major, minor } = pick(pps),
      unit = minor || major;
    ctx.font = '11px Consolas,"Microsoft YaHei UI",monospace';
    ctx.textBaseline = 'top';
    for (let i = Math.ceil(a / unit - 1e-9); i * unit <= b + 1e-9; i++) {
      const t = i * unit,
        x = Math.round(t2x(t)) + 0.5,
        isMajor = Math.abs(t / major - Math.round(t / major)) < 1e-6;
      ctx.strokeStyle = isMajor ? '#9db0c2' : '#d6e1ec';
      ctx.beginPath();
      ctx.moveTo(x, RULER);
      ctx.lineTo(x, RULER - (isMajor ? 9 : 5));
      ctx.stroke();
      if (isMajor) {
        ctx.fillStyle = '#6c8299';
        const label = fmtTick(t, major),
          w = ctx.measureText(label).width;
        ctx.fillText(label, clamp(x - w / 2, 2, W - w - 2), 3);
      }
    }
    const x0 = t2x(0),
      x1 = t2x(dur);
    ctx.fillStyle = '#e6eef6';
    roundRect(Math.max(0, x0), TY, Math.min(W, x1) - Math.max(0, x0), TH, 5);
    const cx = t2x(video.currentTime);
    if (cx > 0) {
      ctx.fillStyle = '#c3d9ee';
      roundRect(Math.max(0, x0), TY, clamp(cx, 0, W) - Math.max(0, x0), TH, 5);
    }
    if (minor && minor <= 0.2) {
      ctx.strokeStyle = '#ffffff99';
      for (let i = Math.ceil(a / major); i * major <= b; i++) {
        const x = Math.round(t2x(i * major)) + 0.5;
        ctx.beginPath();
        ctx.moveTo(x, TY);
        ctx.lineTo(x, TY + TH);
        ctx.stroke();
      }
    }
    if (hover != null && !scrub) {
      const hx = Math.round(t2x(snap(x2t(hover)))) + 0.5;
      ctx.strokeStyle = '#142e4855';
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(hx, RULER);
      ctx.lineTo(hx, H);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    if (cx >= -1 && cx <= W + 1) {
      const px = Math.round(cx) + 0.5;
      ctx.strokeStyle = '#d0453b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(px, RULER - 3);
      ctx.lineTo(px, H);
      ctx.stroke();
      ctx.lineWidth = 1;
      ctx.fillStyle = '#d0453b';
      ctx.beginPath();
      ctx.moveTo(px - 4, RULER - 8);
      ctx.lineTo(px + 4, RULER - 8);
      ctx.lineTo(px, RULER - 3);
      ctx.fill();
    }
  }
  function chrome() {
    nowEl.textContent = fmt(video.currentTime);
    const a = view[0],
      b = view[1],
      zoomed = !!dur && b - a < dur - 1e-6;
    viewLabel.textContent = zoomed ? fmt(a) + ' – ' + fmt(b) : '';
    viewLabel.title = zoomed ? (b - a).toFixed(1) + ' 秒窗口' : '';
    viewLabel.hidden = !zoomed;
    over.hidden = !zoomed;
    if (zoomed) {
      win.style.left = (a / dur) * 100 + '%';
      win.style.width = ((b - a) / dur) * 100 + '%';
      ph.style.left = (video.currentTime / dur) * 100 + '%';
    }
    if (hover != null && dur) {
      const t = scrub ? video.currentTime : clamp(snap(x2t(hover)), 0, dur);
      tip.textContent = fmt(t);
      tip.style.left = clamp(t2x(t), 0, canvas.clientWidth) + 'px';
      tip.hidden = false;
    } else tip.hidden = true;
  }
  function loop() {
    if (dur && (!video.paused || dirty)) {
      if (!video.paused && follow.checked && !scrub && !ovDrag) {
        const span = view[1] - view[0],
          t = video.currentTime;
        if (t > view[1] || t < view[0]) setView(t - span * 0.05, t - span * 0.05 + span);
      }
      draw();
      chrome();
      dirty = false;
    }
    requestAnimationFrame(loop);
  }

  ['loadedmetadata', 'durationchange'].forEach((ev) =>
    video.addEventListener(ev, () => {
      setDur();
      sync();
    }),
  );
  video.addEventListener('emptied', () => {
    dur = 0;
    view = [0, 0];
    hover = null;
    scrub = false;
    durEl.textContent = '/ 0:00.0';
    dirty = true;
    sync();
  });
  ['play', 'pause', 'seeked', 'ratechange', 'volumechange', 'ended'].forEach((ev) =>
    video.addEventListener(ev, () => {
      sync();
      dirty = true;
    }),
  );
  video.addEventListener('timeupdate', () => {
    dirty = true;
  });

  function scrubTo(e) {
    const rect = canvas.getBoundingClientRect();
    hover = clamp(e.clientX - rect.left, 0, canvas.clientWidth);
    seek(snap(x2t(hover)));
  }
  canvas.addEventListener('pointerdown', (e) => {
    if (!dur) return;
    scrub = true;
    resume = !video.paused;
    video.pause();
    canvas.setPointerCapture(e.pointerId);
    scrubTo(e);
  });
  canvas.addEventListener('pointermove', (e) => {
    const rect = canvas.getBoundingClientRect();
    hover = clamp(e.clientX - rect.left, 0, canvas.clientWidth);
    if (scrub) scrubTo(e);
    dirty = true;
  });
  canvas.addEventListener('pointerup', () => {
    if (scrub && resume) video.play().catch(() => {});
    scrub = false;
    dirty = true;
  });
  canvas.addEventListener('pointercancel', () => {
    scrub = false;
    dirty = true;
  });
  canvas.addEventListener('pointerleave', () => {
    if (!scrub) {
      hover = null;
      dirty = true;
    }
  });

  canvas.addEventListener(
    'wheel',
    (e) => {
      if (!dur) return;
      e.preventDefault();
      const span = view[1] - view[0];
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY) || e.shiftKey) {
        const d = e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX;
        setView(view[0] + (d / canvas.clientWidth) * span, view[1] + (d / canvas.clientWidth) * span);
      } else {
        const rect = canvas.getBoundingClientRect();
        zoom(Math.exp(e.deltaY * 0.0025), x2t(e.clientX - rect.left));
      }
    },
    { passive: false },
  );

  over.addEventListener('pointerdown', (e) => {
    if (!dur) return;
    const rect = over.getBoundingClientRect(),
      span = view[1] - view[0],
      t = ((e.clientX - rect.left) / rect.width) * dur;
    if (t < view[0] || t > view[1]) setView(t - span / 2, t + span / 2);
    ovDrag = { x: e.clientX, start: view[0] };
    over.setPointerCapture(e.pointerId);
    over.style.cursor = 'grabbing';
  });
  over.addEventListener('pointermove', (e) => {
    if (!ovDrag) return;
    const span = view[1] - view[0],
      dt = ((e.clientX - ovDrag.x) / over.clientWidth) * dur;
    setView(ovDrag.start + dt, ovDrag.start + dt + span);
    dirty = true;
  });
  over.addEventListener('pointerup', () => {
    ovDrag = null;
    over.style.cursor = '';
  });

  document
    .querySelectorAll('#video-timer [data-tstep]')
    .forEach((b) => (b.onclick = () => stepBy(Number(b.dataset.tstep))));
  playBtn.onclick = toggle;
  speedSel.onchange = () => setRate(Number(speedSel.value));
  muteBtn.onclick = () => {
    video.muted = !video.muted;
    sync();
  };
  $('#vt-in').onclick = () => zoom(0.5);
  $('#vt-out').onclick = () => zoom(2);
  $('#vt-fit').onclick = () => setView(0, dur);
  $('#vt-fs').onclick = () => {
    const frame = $('.video-frame');
    document.fullscreenElement ? document.exitFullscreen() : frame.requestFullscreen?.();
  };
  $('#vt-fold').onclick = () => {
    const min = box.classList.toggle('vt-min');
    $('#vt-fold').textContent = min ? '⌄' : '⌃';
    $('#vt-fold').setAttribute('aria-expanded', String(!min));
    resize();
    dirty = true;
  };
  $('#vt-jump').onsubmit = (e) => {
    e.preventDefault();
    const t = parse($('#vt-jump-input').value);
    if (t == null) {
      $('#vt-jump-input').select();
      return;
    }
    video.pause();
    seek(t);
    ensureVisible(clamp(t, 0, dur || 0));
    $('#vt-jump-input').blur();
  };

  box.addEventListener('keydown', (e) => {
    if (!dur || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.target.closest('input,select,textarea')) return;
    const k = e.key;
    let hit = true;
    if (k === ' ' || k === 'k' || k === 'K') toggle();
    else if (k === 'ArrowLeft') stepBy(e.shiftKey ? -1 : -0.1);
    else if (k === 'ArrowRight') stepBy(e.shiftKey ? 1 : 0.1);
    else if (k === 'ArrowUp' || k === 'ArrowDown') {
      const i = SPEEDS.indexOf(video.playbackRate);
      setRate(SPEEDS[clamp((i < 0 ? 3 : i) + (k === 'ArrowUp' ? 1 : -1), 0, SPEEDS.length - 1)]);
    } else if (k === '+' || k === '=') zoom(0.5);
    else if (k === '-' || k === '_') zoom(2);
    else if (k === '0') setView(0, dur);
    else if (k === 'Home') {
      seek(0);
      ensureVisible(0);
    } else if (k === 'End') {
      seek(dur);
      ensureVisible(dur);
    } else if (k === 'm' || k === 'M') {
      video.muted = !video.muted;
      sync();
    } else if (k === 'f' || k === 'F') $('#vt-fs').click();
    else hit = false;
    if (hit) {
      e.preventDefault();
      e.stopPropagation();
    }
  });

  if (window.ResizeObserver) new ResizeObserver(resize).observe(canvas);
  window.addEventListener('resize', resize);
  requestAnimationFrame(loop);
  return {
    show() {
      box.hidden = false;
      sync();
      resize();
      dirty = true;
    },
    hide() {
      box.hidden = true;
    },
  };
}
