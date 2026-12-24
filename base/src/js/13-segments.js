function createSegments(video, paper, sections) {
  const box = $('#shot-stamps'),
    list = $('#shot-list');
  const LINE = /^[ \t]*(\d+(?:\.\d+)?)\s*[-–—~至]\s*(\d+(?:\.\d+)?)\s*秒/;
  const RANGE = /(\d+(?:\.\d+)?)\s*[-–—~至]\s*(\d+(?:\.\d+)?)\s*秒/g;
  const target = () =>
    sections().find((s) => /完整描述|complete\s*description/i.test(s.title || '')) || sections().at(-1);
  let stopAt = null;
  function tokens() {
    const s = target();
    if (!s || !s.text) return [];
    const out = [],
      seen = new Set();
    let lineHit = false;
    for (const line of s.text.split('\n')) {
      const m = line.match(LINE);
      if (!m) continue;
      const a = +m[1],
        b = +m[2];
      if (!isFinite(a) || !isFinite(b) || b < a) continue;
      const key = 'r' + a + '|' + b;
      if (seen.has(key)) continue;
      seen.add(key);
      lineHit = true;
      out.push({ a, b, kind: 'range', label: m[1] + '–' + m[2] + ' 秒' });
    }
    if (!lineHit) {
      for (const m of s.text.matchAll(RANGE)) {
        const a = +m[1],
          b = +m[2];
        if (b < a) continue;
        const key = 'r' + a + '|' + b;
        if (seen.has(key)) continue;
        seen.add(key);
        out.push({ a, b, kind: 'range', label: m[1] + '–' + m[2] + ' 秒' });
      }
    }

    return out.sort((x, y) => x.a - y.a).slice(0, 28);
  }
  function seek(t) {
    if (!isFinite(video.duration) || !video.duration) return;
    video.pause();
    stopAt = null;
    video.currentTime = Math.min(Math.max(0, t), video.duration);
  }
  function playSeg(a, b) {
    if (!isFinite(video.duration) || !video.duration) return;
    stopAt = Math.min(b, video.duration);
    video.currentTime = Math.min(Math.max(0, a), video.duration);
    video.play().catch(() => {});
  }
  video.addEventListener('timeupdate', () => {
    if (stopAt != null && video.currentTime >= stopAt - 0.03) {
      video.pause();
      video.currentTime = stopAt;
      stopAt = null;
    }
  });
  function refresh() {
    const items = tokens();
    box.hidden = !(video.src && items.length);
    if (!items.length) {
      list.innerHTML = '<p>在「完整描述」里写上时间（如 0.0-2.5秒），这里会自动列出。</p>';
      return;
    }
    list.innerHTML = items
      .map(
        (t, i) =>
          '<button type="button" data-shot="' +
          i +
          '" class="' +
          t.kind +
          '" title="' +
          (t.kind === 'range' ? '播放这一段' : '跳到这一秒') +
          '">' +
          esc(t.label) +
          '</button>',
      )
      .join('');
    list.querySelectorAll('[data-shot]').forEach(
      (b) =>
        (b.onclick = () => {
          const t = items[+b.dataset.shot];
          if (t.kind === 'range') playSeg(t.a, t.b);
          else seek(t.a);
          b.blur();
        }),
    );
  }
  paper.addEventListener('click', (e) => {
    const el = e.target;
    if (el.tagName !== 'TEXTAREA') return;
    if ($('#brush').getAttribute('aria-pressed') === 'true') return;
    const s = sections()[+el.dataset.n];
    if (!s || !s.text) return;
    const pos = el.selectionStart;
    const re = /(\d+(?:\.\d+)?)\s*(?:[-–—~至]\s*\d+(?:\.\d+)?)?\s*秒/g;
    let m;
    while ((m = re.exec(s.text))) {
      if (pos >= m.index && pos <= m.index + m[0].length) {
        seek(parseFloat(m[1]));
        return;
      }
    }
  });
  return { refresh, tokens, seek, playSeg };
}
