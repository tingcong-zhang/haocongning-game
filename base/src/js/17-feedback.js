const masterUI = (() => {
  const groups = () => outlineUI.groups();
  const flatten = (n) => [n, ...(n.children || []).flatMap(flatten)];
  const canon = (t) =>
    t
      .trim()
      .replace(/^#{1,2}\s*/, '')
      .replace(/^\d{2}\s*[.、]?\s*/, '')
      .replace(/[：:]$/, '')
      .toLowerCase();
  function classify(title) {
    const k = canon(title);
    return (
      groups().find((g) => [g.name, g.heading].some((x) => x && canon(x) === k)) ||
      groups()[english.findIndex((x, i) => [canon(x), parts[i]].includes(k))]
    );
  }
  function pick(accept, load) {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.onchange = async () => {
      if (!input.files[0]) return;
      try {
        await load(input.files[0]);
      } catch (err) {
        console.warn(err);
        alert(
          accept === '.docx'
            ? '无法读取文档，请使用有正文、未加密的 .docx 文件。'
            : '文件读取失败，请更换文件后重试。',
        );
      }
    };
    input.click();
  }
  async function read(file) {
    const { paragraphs, annotations } = await WordIO.read(file);
    const text = paragraphs.map((p) => p.text).join('\n');
    if (!text.trim()) throw Error('无正文');
    const sections = [],
      marks = [];
    for (const p of paragraphs) {
      const group = classify(p.text);
      if (group || /^#\s+\S/.test(p.text)) {
        sections.push({
          title: p.text,
          start: p.absolute,
          body: p.absolute + p.text.length + 1,
          group: group?.id,
        });
        marks.push([p.absolute, p.absolute + p.text.length, '#145dae']);
      } else for (const [a, b, c] of p.marks) marks.push([p.absolute + a, p.absolute + b, c]);
    }
    if (!sections.length || sections[0].start > 0) sections.unshift({ start: 0, body: 0, title: '正文' });
    sections.forEach((s, i) => (s.end = sections[i + 1]?.start ?? text.length));
    const reviews = annotations.map((x, i) => {
      const sec = sections.findLast((s) => s.start <= x.a),
        g = groups().find((g) => g.id === sec?.group);
      const m = x.note.match(/^【([^】]+)】([\s\S]*)$/);
      const tag =
        (g ? flatten(g) : groups().flatMap(flatten)).find(
          (n) => n.name === m?.[1] || (n.errors || [n.error]).includes(x.note),
        ) ||
        groups()
          .flatMap(flatten)
          .find((n) => n.name === m?.[1]) ||
        g;
      return {
        ...x,
        id: i + 1,
        tag: tag?.id,
        label: tag?.name || m?.[1] || '未分类',
        note: m?.[2] || x.note,
      };
    });
    return { text, marks, sections, reviews, name: file.name };
  }
  function tokenMarks(text) {
    return Array.from(
      text.matchAll(
        /^# [^\n]+|<(?:Subject|Scene)\d+>[:：]?|(?:从|在)?\d+(?:\.\d+)?(?:\s*[-~–—至]\s*\d+(?:\.\d+)?)?秒/gm,
      ),
      (m) => [
        m.index,
        m.index + m[0].length,
        m[0][0] === '#'
          ? '#145dae'
          : m[0].startsWith('<Subject')
            ? '#7442a7'
            : m[0].startsWith('<Scene')
              ? '#087561'
              : '#98580c',
      ],
    );
  }

  // 当前作业由练习区维护。这里只导入原点评稿，不另存一份 A 稿。
  const feedbackCopy = $('#b-copy');
  let feedbackDoc = null;
  let filter = null;
  const empty = (title, sub) =>
    '<div class="m-empty"><svg width="44" height="50" viewBox="0 0 44 50" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M7 3h19l11 11v33H7zM26 3v12h11M14 23h16m-16 7h16m-16 7h10"/></svg><b>' +
    title +
    '</b><span>' +
    sub +
    '</span></div>';

  function renderFeedback() {
    const doc = feedbackDoc,
      box = feedbackCopy;
    if (!doc) {
      box.innerHTML = empty('导入带批注的原稿', '保留原有红字，点击可查看批注');
      return;
    }
    const { text, marks, reviews } = doc,
      colors = new Array(text.length).fill(''),
      notes = new Uint32Array(text.length);
    for (const [l, r, c] of [...tokenMarks(text), ...marks]) colors.fill(c, l, r);
    for (const r of reviews) notes.fill(r.id, r.a, r.b);
    let html = '';
    for (let i = 0; i < text.length; ) {
      let j = i + 1;
      while (j < text.length && colors[j] === colors[i] && notes[j] === notes[i]) j++;
      const chunk = esc(text.slice(i, j)),
        n = notes[i];
      const attrs = n ? ' data-comment="' + n + '" role="button" tabindex="0"' : '';
      html +=
        '<span data-offset="' +
        i +
        '"' +
        attrs +
        (colors[i] ? ' style="color:' + colors[i] + '"' : '') +
        '>' +
        chunk +
        '</span>';
      i = j;
    }
    box.innerHTML = html;
    box.scrollTop = 0;
    const name = $('#b-filename');
    name.textContent = doc.name;
    name.title = doc.name;
    name.hidden = false;
  }
  function scroll(box, el) {
    if (el) box.scrollTop += el.getBoundingClientRect().top - box.getBoundingClientRect().top - 65;
  }
  function position(box, p) {
    const n = Array.from(box.querySelectorAll('[data-offset]')).findLast(
      (el) => Number(el.dataset.offset) <= p,
    );
    if (!n) return;
    const node = n.querySelector('mark')?.firstChild || n.firstChild;
    const range = new Range();
    range.setStart(node, Math.min(p - Number(n.dataset.offset), node.length));
    range.collapse(true);
    scroll(box, range);
  }
  function tree() {
    const rows = feedbackDoc?.reviews || [];
    const btn = (g, cls = '') => {
      const ids = flatten(g).map((n) => n.id),
        n = rows.filter((x) => ids.includes(x.tag)).length;
      return (
        '<button class="' +
        cls +
        (g === filter ? ' filter-on' : '') +
        '" data-t="' +
        g.id +
        '">' +
        esc(g.name) +
        (n ? '<sup>' + n + '</sup>' : '') +
        '</button>'
      );
    };
    const top = $('#feedback-tree');
    top.innerHTML = groups()
      .map(
        (g) =>
          '<div>' +
          btn(g, 'tree-root') +
          flatten(g)
            .slice(1)
            .map((n) => btn(n))
            .join('') +
          '</div>',
      )
      .join('');
    const chosen = filter ? rows.filter((x) => flatten(filter).some((n) => n.id === x.tag)) : rows;
    $('#show-notes').textContent = '全部批注 · ' + rows.length;
    $('#feedback-notes').innerHTML =
      '<b>' +
      esc(filter?.name || '点评记录') +
      '</b>' +
      (chosen.length
        ? chosen
            .map(
              (r) =>
                '<button data-r="' +
                r.id +
                '"><strong>' +
                r.id +
                ' · ' +
                esc(r.label) +
                '</strong><q>' +
                esc(feedbackDoc.text.slice(r.a, r.b)) +
                '</q>' +
                esc(r.note) +
                '</button>',
            )
            .join('')
        : '<p>' + (feedbackDoc ? '这里没有关联的 Word 批注。' : '导入 B 文档后，按标签回看点评。') + '</p>');
  }
  function showComment(id) {
    const r = feedbackDoc.reviews.find((x) => x.id === id);
    if (!r) return;
    const b = feedbackCopy;
    b.querySelectorAll('.inspect-note').forEach((n) => n.classList.remove('inspect-note'));
    b.querySelectorAll('[data-comment="' + id + '"]').forEach((n) => n.classList.add('inspect-note'));
    position(b, r.a);
    const notes = $('#feedback-notes'),
      card = notes.querySelector('[data-r="' + id + '"]');
    notes.querySelector('.selected-note')?.classList.remove('selected-note');
    if (card) {
      card.classList.add('selected-note');
      scroll(notes, card);
    }
  }
  $('#feedback-tree').onclick = (e) => {
    const b = e.target.closest('[data-t]');
    if (!b) return;
    filter = groups()
      .flatMap(flatten)
      .find((n) => n.id === b.dataset.t);
    tree();
    const first = $('#feedback-notes [data-r]');
    if (first) showComment(+first.dataset.r);
    else {
      const section = feedbackDoc?.sections.find(
        (s) =>
          groups().find((g) => g.id === s.group) &&
          flatten(groups().find((g) => g.id === s.group)).includes(filter),
      );
      if (section) position(feedbackCopy, section.start);
    }
  };
  $('#show-notes').onclick = () => {
    filter = null;
    tree();
  };
  $('#feedback-notes').onclick = (e) => {
    const b = e.target.closest('[data-r]');
    if (b) showComment(+b.dataset.r);
  };
  feedbackCopy.onclick = (e) => {
    const el = e.target.closest('[data-comment]');
    if (!el) return;
    const r = feedbackDoc.reviews.find((x) => x.id === +el.dataset.comment);
    filter = groups()
      .flatMap(flatten)
      .find((n) => n.id === r.tag);
    tree();
    showComment(r.id);
    scroll($('#feedback-tree'), $('#feedback-tree .filter-on'));
  };
  feedbackCopy.onkeydown = (e) => {
    if (e.key === 'Enter') e.target.click();
  };

  $('#import-b').onclick = () =>
    pick('.docx', async (f) => {
      feedbackDoc = await read(f);
      filter = null;
      renderFeedback();
      tree();
    });
  renderFeedback();
  tree();
  const aBox = $('#a-copy');
  function homeworkDraw() {
    const api = reviewUI && reviewUI.api;
    const secs = api ? api.sections() : [];
    const box = $('#a-copy');
    if (!secs.some((s) => s && (s.text || '').trim())) {
      box.innerHTML =
        '<p class="hw-empty">还没有作业内容。<br>到「开始闯关」导入视频、写完作业后，这里会自动同步。</p>';
      return;
    }
    const gs = outlineUI.groups();
    box.innerHTML = secs
      .map(
        (s, i) =>
          '<div class="hw-section">' +
          '<h3>' +
          esc(
            String(i + 1).padStart(2, '0') +
              ' ' +
              ((gs[i] && gs[i].name) || (s.title || '').replace(/^#+\s*/, '')),
          ) +
          '</h3>' +
          '<div class="hw-text" data-n="' +
          i +
          '">' +
          (api.html ? api.html(s) : esc(s.text || '')) +
          '</div></div>',
      )
      .join('');
  }
  function hostOf(node) {
    if (!node) return null;
    const el = node.nodeType === 3 ? node.parentElement : node;
    return el && el.closest ? el.closest('.hw-text') : null;
  }
  function offsetIn(root, node, off) {
    let total = 0;
    const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
    let n;
    while ((n = walk.nextNode())) {
      if (n === node) return total + off;
      total += n.length;
    }
    return null;
  }
  function caretOffset(host, x, y) {
    let range = null;
    if (document.caretRangeFromPoint) range = document.caretRangeFromPoint(x, y);
    else if (document.caretPositionFromPoint) {
      const pos = document.caretPositionFromPoint(x, y);
      if (pos) {
        range = document.createRange();
        range.setStart(pos.offsetNode, pos.offset);
      }
    }
    if (!range || !host.contains(range.startContainer)) return null;
    return offsetIn(host, range.startContainer, range.startOffset);
  }
  /* 拖选文字 → 选错误点（与开始闯关一致） */
  aBox.addEventListener('pointerup', () => {
    if (mode !== 'master') return;
    setTimeout(() => {
      const sel = getSelection();
      if (!sel || !sel.rangeCount) return;
      const r = sel.getRangeAt(0);
      if (r.collapsed) return;
      const host = hostOf(r.startContainer);
      if (!host || host !== hostOf(r.endContainer)) return;
      const s = reviewUI.api.sections()[+host.dataset.n];
      if (!s) return;
      const a = offsetIn(host, r.startContainer, r.startOffset),
        b = offsetIn(host, r.endContainer, r.endOffset);
      if (a == null || b == null || b <= a) return;
      reviewUI.choose(s, a, b);
    }, 0);
  });
  /* 点稿件里的时间戳 → 视频定位到该秒 */
  aBox.addEventListener('click', (e) => {
    if (!$('#practice-video').src) return;
    const host = hostOf(e.target);
    if (!host) return;
    const s = reviewUI.api.sections()[+host.dataset.n];
    if (!s || !s.text) return;
    const pos = caretOffset(host, e.clientX, e.clientY);
    if (pos == null) return;
    const re = /(\d+(?:\.\d+)?)\s*(?:[-–—~至]\s*\d+(?:\.\d+)?)?\s*秒/g;
    let m;
    while ((m = re.exec(s.text))) {
      if (pos >= m.index && pos <= m.index + m[0].length) {
        practiceUI.seek(parseFloat(m[1]));
        return;
      }
    }
  });

  $('#hw-reload').onclick = homeworkDraw;
  $('#hw-export').onclick = () => $('#export-word').click();
  reviewUI.api.onPaint(() => {
    if (mode === 'master') homeworkDraw();
  });
  return { read, pick, empty, classify, tokenMarks, tree, renderHomework: homeworkDraw };
})();
