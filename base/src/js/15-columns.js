function createColumns() {
  // ── 三栏宽度可拖 / 左侧收成窄条 ──
  const arena = $('#arena'),
    stage = $('.practice-stage'),
    leftCol = $('#outline-left');
  const colKey = 'arena-cols:' + location.pathname;
  function setCols(c1, c2) {
    arena.style.setProperty('--c1', Math.round(c1) + 'px');
    arena.style.setProperty('--c2', Math.round(c2) + 'px');
    placeSplits();
  }
  function placeSplits() {
    if (arena.hidden) return;
    const box = arena.getBoundingClientRect();
    if (!box.width) return;
    const a = leftCol.getBoundingClientRect(),
      b = stage.getBoundingClientRect();
    $('#sp1').style.left = a.right - box.left + 6 + 'px';
    const rightmost = b.right >= box.right - 8;
    $('#sp2').hidden = rightmost;
    if (!rightmost) $('#sp2').style.left = b.right - box.left + 6 + 'px';
  }
  function initCols() {
    const w = arena.getBoundingClientRect().width;
    if (!w) return;
    if (!arena.style.getPropertyValue('--c1')) {
      let saved = null;
      try {
        saved = JSON.parse(localStorage.getItem(colKey) || 'null');
      } catch (err) {}
      if (saved && saved.c1 && saved.c2) setCols(saved.c1, saved.c2);
      else setCols(w * 0.28, w * 0.3);
    }
    placeSplits();
  }
  function syncSide() {
    if (arena.hidden) return;
    const on = $('#outline').classList.contains('collapsed');
    arena.classList.toggle('side-collapsed', on);
    const c1 = parseFloat(arena.style.getPropertyValue('--c1')) || leftCol.getBoundingClientRect().width;
    const c2 = parseFloat(arena.style.getPropertyValue('--c2')) || stage.getBoundingClientRect().width;
    if (on && !arena.dataset.p1) {
      arena.dataset.p1 = String(c1);
      arena.dataset.p2 = String(c2);
      setCols(46, c2 + Math.max(0, c1 - 46));
    } else if (!on && arena.dataset.p1) {
      setCols(+arena.dataset.p1, +arena.dataset.p2);
      delete arena.dataset.p1;
      delete arena.dataset.p2;
    }
    placeSplits();
  }
  function bindSplit(id, which) {
    const el = $(id);
    el.addEventListener('pointerdown', (e) => {
      if (which === 1 && arena.classList.contains('side-collapsed')) return;
      e.preventDefault();
      el.classList.add('on');
      try {
        el.setPointerCapture(e.pointerId);
      } catch (err) {}
      const start = e.clientX,
        a = leftCol.getBoundingClientRect().width,
        b = stage.getBoundingClientRect().width;
      const move = (ev) => {
        const dx = ev.clientX - start;
        if (which === 1) setCols(Math.max(180, a + dx), b);
        else setCols(a, Math.max(220, b + dx));
      };
      const up = () => {
        el.classList.remove('on');
        el.removeEventListener('pointermove', move);
        el.removeEventListener('pointerup', up);
        try {
          el.releasePointerCapture(e.pointerId);
        } catch (err) {}
        try {
          localStorage.setItem(
            colKey,
            JSON.stringify({
              c1: parseFloat(arena.style.getPropertyValue('--c1')),
              c2: parseFloat(arena.style.getPropertyValue('--c2')),
            }),
          );
        } catch (err) {}
      };
      el.addEventListener('pointermove', move);
      el.addEventListener('pointerup', up);
    });
  }
  bindSplit('#sp1', 1);
  bindSplit('#sp2', 2);
  // 选择批注也可能展开侧栏，不能只监听折叠按钮。
  new MutationObserver(syncSide).observe($('#outline'), { attributes: true, attributeFilter: ['class'] });
  window.addEventListener('resize', () => {
    if (!arena.hidden) placeSplits();
  });

  return () => {
    initCols();
    syncSide();
  };
}
