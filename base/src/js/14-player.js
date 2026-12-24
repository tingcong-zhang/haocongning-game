// 记住每个节点的原位。相邻节点一起移动时，先还原后面的兄弟节点。
function moveTemporarily(target, parts) {
  const slots = parts.map((el) => ({ el, parent: el.parentNode, next: el.nextSibling }));
  target.append(...parts);
  return () => {
    for (const { parent, el, next } of slots.reverse())
      parent.insertBefore(el, next?.parentNode === parent ? next : null);
  };
}

function createPlayerLayout(video, timer) {
  const dock = $('#mv-dock');
  const parts = [
    $('#video-drop'),
    $('.practice-stage .video-meta'),
    $('#frame-info'),
    $('#video-timer'),
    $('#shot-stamps'),
  ];
  let restorePlayer = null;
  function dockPlayer(on) {
    if (on && !restorePlayer) restorePlayer = moveTemporarily(dock, parts);
    if (!on && restorePlayer) {
      restorePlayer();
      restorePlayer = null;
    }
  }
  // ── 画中画：视频与可调时间轴一起进小窗 ──
  const pip = $('#pip'),
    pipBody = $('#pip-body');
  let pipDocked = null;
  function pipOpen() {
    if (!video.src || pipDocked) return;

    pipDocked = moveTemporarily(pipBody, [video, $('#pip-split'), $('#frame-info'), $('#video-timer')]);
    $('#frame-info').hidden = false;
    $('#pip-note').hidden = false;
    {
      const h = parseFloat(localStorage.getItem(pipKey) || '');
      if (isFinite(h) && h > 0) pipHeight(Math.min(h, Math.round(window.innerHeight * 0.42)));
    }
    pip.hidden = false;
    timer.show();
    setTimeout(() => {
      timer.show();
      window.dispatchEvent(new Event('resize'));
    }, 80);
  }
  function pipClose() {
    if (!pipDocked) return;

    pipDocked();
    pipDocked = null;
    pip.hidden = true;
    pipHeight(0);
    $('#pip-note').hidden = true;
    timer.show();
  }
  $('#pip-open').onclick = () => {
    pipDocked ? pipClose() : pipOpen();
  };
  $('#pip-close').onclick = pipClose;
  // 画中画：视频与下方计时条的高度分配可拖
  const pipKey = 'pip-video-h';
  function pipHeight(h) {
    video.style.height = h ? Math.round(h) + 'px' : '';
    video.style.maxHeight = h ? 'none' : '';
  }
  (() => {
    const split = $('#pip-split'),
      key = pipKey;
    const apply = (h) => pipHeight(h);
    split.addEventListener('dblclick', () => {
      apply(0);
      try {
        localStorage.removeItem(key);
      } catch {}
    });
    split.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      const startY = e.clientY,
        startH = video.getBoundingClientRect().height;
      const maxH = () => Math.max(120, pipBody.clientHeight - 210);
      const move = (ev) => apply(Math.min(maxH(), Math.max(80, startH + ev.clientY - startY)));
      const up = () => {
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
        try {
          localStorage.setItem(key, String(Math.round(video.getBoundingClientRect().height)));
        } catch {}
      };
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up);
    });
  })();
  (() => {
    const head = pip.querySelector('.pip-head');
    head.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button')) return;
      e.preventDefault();
      const r = pip.getBoundingClientRect();
      const off = { x: e.clientX - r.left, y: e.clientY - r.top };
      pip.style.right = 'auto';
      pip.style.bottom = 'auto';
      pip.style.left = r.left + 'px';
      pip.style.top = r.top + 'px';
      const move = (ev) => {
        pip.style.left = Math.max(0, ev.clientX - off.x) + 'px';
        pip.style.top = Math.max(0, ev.clientY - off.y) + 'px';
      };
      const up = () => {
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
      };
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up);
    });
  })();

  $('#mv-import').onclick = () => $('#video-input').click();
  $('#mv-pip').onclick = $('#pip-open').onclick;
  return { dockPlayer, closePip: pipClose };
}
