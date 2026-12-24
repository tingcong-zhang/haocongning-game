function reviews(api) {
  const dialog = $('#review-dialog'),
    brush = $('#brush'),
    count = $('#all-reviews'),
    lesson = $('#lesson'),
    paper = $('#paper');
  let brushing = false,
    selected = null;
  const red = '#cc302a';
  const groups = () => outlineUI.groups();
  const flatten = (g) => (g.children || []).flatMap((n) => [n, ...flatten(n)]);
  function groupOf(s) {
    const key = (t) =>
      t
        .replace(/^#+\s*/, '')
        .trim()
        .toLowerCase();
    const idx = english.findIndex((t) => key(t) === key(s.title));
    return (
      groups().find((g) => [key(g.heading || g.name), key(g.name)].includes(key(s.title))) ||
      groups()[idx >= 0 ? idx : api.sections().indexOf(s)] ||
      groups()[0]
    );
  }
  function list() {
    let index = 0;
    return api
      .sections()
      .flatMap((s, i) => (s.reviews || []).sort((x, y) => x.a - y.a).map((r) => ({ s, i, r, no: ++index })));
  }
  function resolve(r, s) {
    const g = groupOf(s),
      all = [g, ...flatten(g)];
    return all.find((n) => n.id === r.tag) || all.find((n) => n.name === r.label) || g;
  }
  function belongs(item, node) {
    const tag = resolve(item.r, item.s);
    return tag === node || flatten(node).includes(tag);
  }
  function badges() {
    const entries = list();
    count.hidden = !entries.length;
    count.textContent = entries.length + ' 条批注';
    if (mode !== 'arena') return;
    const tree = groups().flatMap((n) => [n, ...flatten(n)]);
    for (const b of document.querySelectorAll('#outline-map [data-task=pick]')) {
      b.querySelector('.review-badge')?.remove();
      const node = tree.find((n) => n.id === b.dataset.id);
      const n = node && entries.filter((item) => belongs(item, node)).length;
      if (!n) continue;
      const mark = document.createElement('span');
      mark.className = 'review-badge';
      mark.textContent = n;
      mark.title = n + ' 条错误批注';
      b.append(mark);
    }
  }
  function card(item) {
    const { s, r, no } = item;
    return (
      '<div class="review-row' +
      (r === selected ? ' current-review' : '') +
      '"><button data-locate="' +
      no +
      '"><strong>' +
      no +
      ' · ' +
      esc(resolve(r, s).name) +
      '</strong><q>' +
      esc(s.text.slice(r.a, r.b)) +
      '</q><span>' +
      esc(r.note) +
      '</span></button><div><button data-edit-note="' +
      no +
      '">修改</button><button data-drop-note="' +
      no +
      '">移除</button></div></div>'
    );
  }
  function details(node) {
    lesson.querySelector('.review-list')?.remove();
    if (mode !== 'arena') return;
    const found = list().filter((x) => belongs(x, node));
    if (!found.length) return;
    lesson
      .querySelector('.o-top')
      .insertAdjacentHTML('afterend', '<div class="review-list">' + found.map(card).join('') + '</div>');
  }
  function update() {
    badges();
    if (mode === 'arena') details(outlineUI.current().at(-1));
  }
  function locate(item) {
    if (!item) return;
    if (dialog.open) dialog.close();
    selected = item.r;
    api.repaint();
    outlineUI.focusTag(resolve(item.r, item.s).id);
    const mark = paper.querySelector('[data-review="' + item.no + '"]');
    if (mark) {
      const b = mark.getBoundingClientRect(),
        p = paper.getBoundingClientRect();
      if (b.top < p.top + 12 || b.bottom > p.bottom - 10) paper.scrollTop += b.top - p.top - p.height * 0.32;
    }
    const box = lesson.querySelector('.current-review');
    if (box) lesson.scrollTop = Math.max(0, box.offsetTop - lesson.querySelector('.o-top').offsetTop - 70);
  }
  function dispatch(e) {
    const b = e.target.closest('button');
    if (!b) return;
    const { locate: n, editNote, dropNote } = b.dataset;
    const item = list()[Number(n || editNote || dropNote) - 1];
    if (!item) return;
    if (n) locate(item);
    if (editNote) choose(item.s, item.r.a, item.r.b, item.r);
    if (dropNote) {
      if (dialog.open) dialog.close();
      item.s.reviews.splice(item.s.reviews.indexOf(item.r), 1);
      selected = null;
      api.repaint();
      api.save();
      update();
    }
  }
  lesson.addEventListener('click', dispatch);
  dialog.addEventListener('click', dispatch);
  /* 双击已标注的红字 → 直接以自定义模式改备注 */
  document.addEventListener(
    'dblclick',
    (e) => {
      const el = e.target && e.target.closest ? e.target.closest('.flagged') : null;
      if (!el) return;
      const item = list()[Number(el.dataset.review) - 1];
      if (!item) return;
      e.preventDefault();
      choose(item.s, item.r.a, item.r.b, item.r);
    },
    true,
  );
  function show(title, content) {
    dialog.innerHTML =
      '<div class="review-head"><h2>' +
      esc(title) +
      '</h2><button aria-label="关闭批注窗口">×</button></div>' +
      content;
    dialog.querySelector('.review-head button').onclick = () => dialog.close();
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
  }
  count.onclick = () => show('作业批注', '<div class="review-list">' + list().map(card).join('') + '</div>');
  const rememberErrors = new Map();
  function choose(s, a, b, old = null) {
    const g = groupOf(s),
      items = flatten(g);
    if (!items.length || (old && resolve(old, s) === g)) items.unshift(g);
    const choices = [];
    for (const note of outlineUI.globalErrors())
      if (note && note.trim()) choices.push({ tag: g, note, label: '全局错误点' });
    for (const tag of items) {
      const errors = tag.errors ?? (tag.error ? [tag.error] : []);
      for (const note of errors) if (note.trim()) choices.push({ tag, note });
    }
    for (const [id, notes] of rememberErrors) {
      const tag = items.find((n) => n.id === id);
      if (!tag) continue;
      for (const note of notes) choices.push({ tag, note, memory: true });
    }
    const quote = '<blockquote>' + esc(s.text.slice(a, b)) + '</blockquote>';
    function apply(tag, note) {
      const r = old || { a, b };
      r.tag = tag.id;
      r.label = tag.name;
      r.note = note.trim();
      if (!old) (s.reviews ??= []).push(r);
      api.save();
      locate(list().find((x) => x.r === r));
    }
    function custom() {
      const current = old && list().find((item) => item.r === old);
      show(
        g.name + ' · ' + (old ? '修改批注' : '新增错误点'),
        quote +
          '<form><label>所属标签<select>' +
          items.map((n, i) => '<option value="' + i + '">' + esc(n.name) + '</option>').join('') +
          '</select></label>' +
          '<label>批注内容<textarea rows="4" required placeholder="填写具体问题或修正建议"></textarea></label>' +
          '<label class="mem-box"><input type="checkbox" id="remember-error"> 记忆错误点<small>勾选后本次会话内可再选用，不写入规则</small></label>' +
          '<small>仅批注本次作业，游戏规则保持不变。</small><footer>' +
          (current ? `<button type="button" data-drop-note="${current.no}">移除批注</button>` : '') +
          '<button type="button" data-back>返回</button><button class="primary">保存批注</button></footer></form>',
      );
      const form = dialog.querySelector('form'),
        text = form.querySelector('textarea'),
        sel = form.querySelector('select');
      if (old) {
        text.value = old.note;
        sel.selectedIndex = Math.max(0, items.indexOf(resolve(old, s)));
      }
      form.querySelector('[data-back]').onclick = old ? () => dialog.close() : options;
      form.onsubmit = (e) => {
        e.preventDefault();
        const val = text.value.trim();
        if (!val) return text.focus();
        const tag = items[sel.selectedIndex];
        const memo = form.querySelector('#remember-error');
        if (memo && memo.checked && tag) {
          if (!rememberErrors.has(tag.id)) rememberErrors.set(tag.id, []);
          const list = rememberErrors.get(tag.id);
          if (!list.includes(val)) list.push(val);
        }
        apply(tag, val);
      };
      text.focus();
    }
    function options() {
      show(
        String(groups().indexOf(g) + 1).padStart(2, '0') + ' ' + g.name,
        quote +
          '<div class="review-choice"><b>选择已有错误点</b><button id="custom-review">＋ 新增错误点</button></div>' +
          (choices
            .map(
              ({ tag, note, label }, i) =>
                '<button class="p0-choice" data-option="' +
                i +
                '"><b>' +
                esc(label || tag.name) +
                '</b><span>' +
                esc(note) +
                '</span></button>',
            )
            .join('') || '<p>此板块暂无预设错误点，请新增。</p>'),
      );
      dialog.querySelectorAll('[data-option]').forEach(
        (b) =>
          (b.onclick = () => {
            const c = choices[b.dataset.option];
            apply(c.tag, c.note);
          }),
      );
      $('#custom-review').onclick = custom;
    }
    old ? custom() : options();
  }
  function toggle(on) {
    brushing = on;
    brush.setAttribute('aria-pressed', String(on));
    paper.classList.toggle('brushing', on);
    $('#brush-tip').hidden = !on;
  }
  brush.onclick = () => toggle(!brushing);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !dialog.open) toggle(false);
  });
  function bind(el, s) {
    const handle = () => {
      let a = el.selectionStart,
        b = el.selectionEnd;
      if (a === b) {
        const found =
          list().find((x) => x.s === s && x.r.a <= a && a < x.r.b) ||
          list().find((x) => x.s === s && x.r.b === a);
        if (found) locate(found);
        return;
      }
      if (!brushing || !el.value.slice(a, b).trim()) return;
      while (el.value[a] === '\n') a++;
      while (el.value[b - 1] === '\n') b--;
      const overlap = (s.reviews || []).find((r) => r.a < b && r.b > a);
      if (overlap) {
        locate(list().find((x) => x.r === overlap));
        $('#draft-state').textContent = '选区包含已有批注，可在左侧修改或移除。';
        return;
      }
      el.setSelectionRange(b, b);
      choose(s, a, b);
    };
    el.addEventListener('pointerup', () =>
      setTimeout(() => {
        if (el.isConnected && !dialog.open) handle();
      }, 0),
    );
    el.addEventListener('dblclick', () => {
      const a = el.selectionStart,
        b = el.selectionEnd,
        rs = s.reviews || [];
      const hit = rs.find((r) => a < r.b && b > r.a) || rs.find((r) => a >= r.a && a < r.b);
      if (!hit) return;
      choose(s, hit.a, hit.b, hit);
    });
    el.addEventListener('keyup', (e) => {
      if (brushing && e.key === 'Shift') handle();
    });
  }
  function markup(s, encode) {
    let offset = 0,
      html = '';
    for (const x of list().filter((x) => x.s === s)) {
      const start = Math.max(offset, x.r.a);
      html +=
        encode(offset, start) +
        '<span class="flagged' +
        (selected === x.r ? ' inspect' : '') +
        '" data-review="' +
        x.no +
        '">' +
        esc(s.text.slice(start, x.r.b)) +
        '</span>';
      offset = Math.max(offset, x.r.b);
    }
    return html + encode(offset, s.text.length);
  }
  function shift(s, a, b, c) {
    if (!s.reviews?.length) return;
    s.reviews = s.reviews.filter((r) => {
      if (r.b <= a) return true;
      if (r.a >= b) {
        r.a += c - b;
        r.b += c - b;
        return true;
      }
      r.a = Math.min(r.a, a);
      r.b = r.b > b ? r.b + c - b : c;
      return r.b > r.a;
    });
  }
  function addImported(entries) {
    for (const entry of entries) {
      for (const s of api.sections()) {
        if (s.offset == null) continue;
        const a = Math.max(0, entry.a - s.offset),
          b = Math.min(s.text.length, entry.b - s.offset);
        if (b <= a) continue;
        const g = groupOf(s),
          m = entry.note.match(/^【([^】]+)】([\s\S]*)$/);
        const tag =
          flatten(g).find((x) => x.name === m?.[1]) ||
          flatten(g).find((x) => x.errors?.includes(entry.note) || x.error === entry.note) ||
          g;
        const note = m?.[2] || entry.note || '未填写意见';
        (s.reviews ??= []).push({ a, b, tag: tag.id, label: tag.name, note });
        s.marks = s.marks.filter(([from, to, ink]) => !(ink === red && from >= a && to <= b));
      }
    }
  }
  function wordLines(s, lines, comments, runs, colors) {
    const entries = (s.reviews || []).map((r) => ({
      ...r,
      id: comments.push({ label: resolve(r, s).name, note: r.note }) - 1,
    }));
    for (const r of entries) colors.fill(red, r.a, r.b);
    let off = 0;
    for (const line of s.text.split('\n')) {
      const end = off + line.length,
        parts = [],
        points = [off, end];
      for (const { a, b } of entries) {
        if (a >= off && a <= end) points.push(a);
        if (b >= off && b <= end) points.push(b);
      }
      let prev = off;
      for (const p of [...new Set(points)].sort((a, b) => a - b)) {
        parts.push(...runs(s.text.slice(prev, p), colors.slice(prev, p)));
        for (const r of entries) if (r.b === p) parts.push({ end: r.id });
        for (const r of entries) if (r.a === p) parts.push({ begin: r.id });
        prev = p;
      }
      lines.push({ runs: parts });
      off = end + 1;
    }
  }
  function report(base) {
    const records = list(),
      lines = [],
      freq = new Map(),
      points = new Map();
    const add = (s, title = false, color = '') =>
      String(s)
        .split('\n')
        .forEach((t) => lines.push({ title, runs: [[t, title ? '#145dae' : color]] }));
    add('标注作业错误报告', true);
    add(base + '　' + new Date().toLocaleDateString('zh-CN') + '　共 ' + records.length + ' 条批注');
    for (const { r, s } of records) {
      const name = groupOf(s).name + ' / ' + resolve(r, s).name,
        k = name + '　' + r.note.trim();
      freq.set(k, (freq.get(k) || 0) + 1);
      points.set(name, (points.get(name) || 0) + 1);
    }
    const rank = (m) => [...m].sort((a, b) => b[1] - a[1]);
    add('优先复习', true);
    if (!records.length) add('这份作业还没有错误批注。');
    for (const [k, n] of rank(points).slice(0, 3))
      add(k + '　' + n + ' 处，占 ' + Math.round((n * 100) / records.length) + '%');
    const repeated = rank(freq).filter((x) => x[1] > 1);
    if (repeated.length) {
      add('重复出现的错误', true);
      for (const [k, n] of repeated) add(n + ' 次　' + k);
    }
    add('按板块和考点统计', true);
    add('按本次作业的批注计数。总数包含下级标签，普通染色不计入。');
    groups().forEach((g, i) => {
      const rows = records.filter((x) => belongs(x, g));
      add(String(i + 1).padStart(2, '0') + '　' + g.name + '　' + rows.length + ' 处', true);
      function walk(node, depth) {
        const own = rows.filter((x) => resolve(x.r, x.s) === node);
        if (depth)
          add(
            '　'.repeat(depth - 1) + node.name + '　' + rows.filter((x) => belongs(x, node)).length + ' 处',
            false,
            '#145dae',
          );
        for (const { r, s, no } of own) {
          add('〔' + no + '〕原文「' + s.text.slice(r.a, r.b) + '」', false, red);
          add('批注　' + r.note);
        }
        for (const child of node.children || []) walk(child, depth + 1);
      }
      walk(g, 0);
    });
    return lines;
  }
  return {
    report,
    badges,
    details,
    update,
    bind,
    markup,
    shift,
    addImported,
    wordLines,
    choose,
    api,
    reset() {
      selected = null;
      toggle(false);
    },
  };
}
