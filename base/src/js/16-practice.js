const practiceUI = (() => {
  const storeKey = 'haocongning-homework:' + location.pathname;
  const video = $('#practice-video'),
    paper = $('#paper'),
    status = $('#draft-state');
  const palette = [
    ['蓝', '#145dae'],
    ['紫', '#7442a7'],
    ['绿', '#087561'],
    ['黄', '#ce9500'],
    ['黑', '#101010'],
  ];
  let sections = [],
    active = null,
    file = null,
    url = null,
    base = '标注作业',
    dirty = false;
  let notes = {};
  const api = {
    sections: () => sections,
    notes: () => notes,
    target: () => active || paper.querySelector('.assignment:last-child textarea'),
    save,
    change,
    repaint: () => paper.querySelectorAll('textarea').forEach(paint),

    html: sectionHTML,
    onPaint: (fn) => paintHooks.push(fn),
  };
  const paintHooks = [];
  function notifyPaint() {
    for (const fn of paintHooks) {
      try {
        fn();
      } catch (err) {
        console.warn(err);
      }
    }
  }
  function sectionHTML(section) {
    const colors = inkMap(section);
    return reviewUI.markup(section, (a, b) =>
      runs(section.text.slice(a, b), colors.slice(a, b))
        .map(([s, c]) => (c ? '<span style="color:' + c + '">' + esc(s) + '</span>' : esc(s)))
        .join(''),
    );
  }
  const quick = quickInsert(api),
    prepareFrames = frameControls(video);
  reviewUI = reviews(api);
  function blank() {
    return outlineUI.headings().map((title) => ({ title, text: '', marks: [] }));
  }
  function save() {
    try {
      localStorage.setItem(storeKey, JSON.stringify({ sections, base, notes }));
      status.textContent = '作业已保存到本机';
      dirty = false;
    } catch {
      status.textContent = '无法自动保存，请导出 Word';
      dirty = true;
    }
  }
  window.addEventListener('beforeunload', (e) => {
    if (dirty) {
      e.preventDefault();
      e.returnValue = true;
    }
  });
  function inkMap(section) {
    const { text, marks } = section,
      colors = new Array(text.length).fill('');
    for (const m of text.matchAll(
      /<Subject\d+>[：:]?|<Scene\d+>[：:]?|(?:从|在)?\d+(?:\.\d+)?\s*[-–—~至]\s*\d+(?:\.\d+)?\s*秒|\d+(?:\.\d+)?秒|^#{1,2} [^\n]+/gm,
    )) {
      const t = m[0],
        idx = t.startsWith('#') ? 0 : t.startsWith('<Subject') ? 1 : t.startsWith('<Scene') ? 2 : 3;
      colors.fill(palette[idx][1], m.index, m.index + t.length);
    }
    for (const [a, b, c] of marks) colors.fill(c, a, b);
    return colors;
  }
  function runs(s, colors) {
    const list = [];
    for (let i = 0, j; i < s.length; i = j) {
      j = i + 1;
      while (j < s.length && colors[j] === colors[i]) j++;
      list.push([s.slice(i, j), colors[i]]);
    }
    return list;
  }
  function paint(el) {
    const section = sections[el.dataset.n],
      mirror = el.previousElementSibling;
    mirror.innerHTML = sectionHTML(section) + '\u200b';
    el.parentElement.classList.toggle('empty', !section.text);
    notifyPaint();
  }
  function change(el) {
    const section = sections[el.dataset.n],
      old = section.text,
      val = el.value;
    let a = 0,
      b = old.length,
      c = val.length;
    while (a < b && a < c && old[a] === val[a]) a++;
    while (b > a && c > a && old[b - 1] === val[c - 1]) {
      b--;
      c--;
    }
    const marks = [],
      shift = c - b;
    for (const [start, end, color] of section.marks) {
      if (end <= a) marks.push([start, end, color]);
      else if (start >= b) marks.push([start + shift, end + shift, color]);
      else {
        if (start < a) marks.push([start, a, color]);
        if (end > b) marks.push([c, end + shift, color]);
        if (c > a && start <= a && end >= b) marks.push([a, c, color]);
      }
    }
    const had = section.reviews?.length;
    reviewUI.shift(section, a, b, c);
    section.text = val;
    section.marks = marks;
    if (had) {
      api.repaint();
      reviewUI.update();
    } else paint(el);
    quick.refresh();
    save();
  }
  function colorSelection(color) {
    const el = active;
    if (!el || el.selectionStart === el.selectionEnd) {
      status.textContent = '请先选中作业中要染色的文字';
      return;
    }
    const s = sections[el.dataset.n],
      a = el.selectionStart,
      b = el.selectionEnd,
      out = [];
    for (const [i, j, c] of s.marks) {
      if (j <= a || i >= b) out.push([i, j, c]);
      else {
        if (i < a) out.push([i, a, c]);
        if (j > b) out.push([b, j, c]);
      }
    }
    if (color) out.push([a, b, color]);
    s.marks = out;
    paint(el);
    save();
    el.focus({ preventScroll: true });
    el.setSelectionRange(b, b);
  }
  for (const [label, color] of palette) {
    const b = document.createElement('button');
    b.style.background = color;
    b.title = label + '色';
    b.setAttribute('aria-label', b.title);
    b.onclick = () => colorSelection(color);
    $('#swatches').append(b);
  }
  $('#unpaint').onclick = () => colorSelection('');
  function renderPaper() {
    paper.replaceChildren();
    active = null;
    quick.hide();
    reviewUI.reset();
    sections.forEach((s, i) => {
      const block = document.createElement('div');
      block.className = 'assignment';
      if (s.title) {
        const heading = document.createElement('h3');
        heading.textContent = s.title;
        block.append(heading);
      }
      const editor = document.createElement('div');
      editor.className = 'type-box';
      const mirror = document.createElement('div');
      mirror.setAttribute('aria-hidden', 'true');
      const el = document.createElement('textarea');
      el.dataset.n = i;
      el.setAttribute('aria-label', s.title || '作业正文');
      el.spellcheck = false;
      el.rows = 1;
      const example = [
        '写下应用场景、影像风格和情绪范围…',
        '<Subject1>：\n<Scene1>：',
        '说明有哪些持续或变化的画面元素…',
        '谁做了什么，有什么结果？',
        '0.0-1.9秒，[背景音乐]<音效>。景别，角度，运镜…',
      ];
      el.placeholder = example[english.indexOf(s.title)] || '在这里填写标注…';
      el.value = s.text;
      el.onfocus = () => (active = el);
      el.oninput = (e) => {
        change(el);
        if (!e.isComposing) quick.suggest(el);
      };
      el.onkeydown = quick.key;
      reviewUI.bind(el, s);
      editor.append(mirror, el);
      block.append(editor);
      paper.append(block);
      paint(el);
    });
    paper.scrollTop = 0;
    quick.refresh();
    reviewUI.update();
    notifyPaint();
  }
  function saveAs(blob, name) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  }
  function exportWork() {
    const lines = [],
      comments = [];
    for (const s of sections) {
      if (s.title) lines.push({ title: true, runs: [[s.title, palette[0][1]]] });
      reviewUI.wordLines(s, lines, comments, runs, inkMap(s));
    }
    saveAs(WordIO.create(lines, comments), base + '.docx');
    status.textContent = '已生成 Word · ' + comments.length + ' 条批注';
  }
  function replaceOK() {
    return !sections.some((s) => s.text.trim()) || confirm('当前作业将被替换。确认已保存需要的内容并继续？');
  }
  $('#reset-work').onclick = () => {
    if (replaceOK()) {
      sections = blank();
      notes = {};
      base = '标注作业';
      renderPaper();
      save();
    }
  };
  $('#export-word').onclick = exportWork;
  $('#load-word').onclick = () => $('#word-input').click();
  $('#word-input').onchange = async (e) => {
    const doc = e.target.files[0];
    if (!doc) return;
    e.target.value = '';
    if (!/\.docx$/i.test(doc.name)) return alert('请在 Word 中将旧版 .doc 另存为 .docx 后导入。');
    try {
      const { paragraphs: lines, annotations } = await WordIO.read(doc),
        next = [],
        heads = outlineUI.headings();
      if (!lines.some((line) => line.text.trim())) throw Error();
      const names = ['风格基调', '主体与场景', '画面元素', '总结描述', '完整描述'];
      let cur;
      for (const line of lines) {
        const heading = line.text.trim(),
          key = heading.replace(/^#\s*/, '').replace(/[：:]$/, '');
        if (
          heading &&
          (/^#\s+\S/.test(heading) ||
            heads.includes(heading) ||
            names.includes(key) ||
            english.some((h) => h.slice(2) === key))
        ) {
          cur = { title: heading, text: '', marks: [], hasText: false };
          next.push(cur);
          continue;
        }
        if (!cur) {
          cur = { title: '', text: '', marks: [], hasText: false };
          next.push(cur);
        }
        if (cur.hasText) cur.text += '\n';
        else cur.offset = line.absolute;
        cur.hasText = true;
        const offset = cur.text.length;
        cur.text += line.text;
        cur.marks.push(...line.marks.map(([a, b, c]) => [a + offset, b + offset, c]));
      }
      if (!replaceOK()) return;
      sections = next;
      base = doc.name.replace(/\.docx$/i, '').replace(/-已标注$/, '') + '-已标注';
      notes = {};
      reviewUI.addImported(annotations);
      renderPaper();
      save();
      status.textContent = '已导入 · ' + annotations.length + ' 条批注';
    } catch {
      alert('未能读取文档，请选择包含正文、未加密的 .docx 文件。原作业已保留。');
    }
  };
  function loadVideo(f) {
    if (!f) return;
    if (url) URL.revokeObjectURL(url);
    file = f;
    url = URL.createObjectURL(f);
    video.src = url;
    prepareFrames(f);
    timer.show();
    $('#video-name').textContent = f.name;
    $('#video-empty').hidden = true;
    video.hidden = false;
    $('.video-meta').hidden = false;
    $('#stamp-row').hidden = false;
    shots.refresh();
    $('#video-error').textContent = '';
    if (base === '标注作业') base = f.name.replace(/\.[^.]+$/, '') + '-标注作业';
  }
  video.onerror = () => {
    $('#video-error').textContent = '当前浏览器无法播放此视频，请换用 H.264 编码的 MP4 文件。';
  };
  $('#video-empty').onclick = $('#choose-video').onclick = () => $('#video-input').click();
  $('#video-input').onchange = (e) => {
    loadVideo(e.target.files[0]);
    e.target.value = '';
  };
  $('#download-video').onclick = () => {
    if (file) saveAs(file, file.name);
  };
  $('#video-drop').ondragover = (e) => e.preventDefault();
  $('#video-drop').ondrop = (e) => {
    e.preventDefault();
    loadVideo(e.dataTransfer.files[0]);
  };
  $('#stamp').onclick = () => quick.insert((Math.round(video.currentTime * 10) / 10).toFixed(1) + '秒');
  $('#report').onclick = () => saveAs(WordIO.create(reviewUI.report(base)), base + '-错误报告.docx');
  try {
    const state = JSON.parse(localStorage.getItem(storeKey));
    if (state?.sections?.length) {
      sections = state.sections;
      base = state.base;
      notes = state.notes || {};
      status.textContent = '已恢复本机作业';
    }
  } catch {}
  if (!sections.length) {
    sections = blank();
    status.textContent = '正文自动染色 · 支持 .docx';
  }
  renderPaper();
  document.addEventListener('click', (e) => {
    if (
      e.target.closest('[data-go="arena"]') &&
      base === '标注作业' &&
      !sections.some((s) => s.text) &&
      sections.map((s) => s.title).join() !== outlineUI.headings().join()
    ) {
      sections = blank();
      renderPaper();
    }
  });

  const timer = createTimeline(video);
  const shots = createSegments(video, paper, api.sections);
  api.onPaint(shots.refresh);
  return { ...createPlayerLayout(video, timer), layout: createColumns(), seek: shots.seek };
})();
