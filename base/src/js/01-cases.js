const { media, refs, cases } = JSON.parse(document.getElementById('case-data').textContent);
const $ = (s) => document.querySelector(s),
  v = $('#movie'),
  pane = $('#content'),
  pop = $('#pop');
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const btn = (name, act, cl = '') =>
  '<button class="' + cl + '" data-go="' + act + '">' + esc(name) + '</button>';
const parts = ['风格基调', '主体与场景', '画面元素', '总结描述', '完整描述'],
  fields = ['[背景音乐]', '<音效>', '景别', '角度', '运镜', '<Scene1>', '<Subject1>', '主体行动'],
  styles = ['应用场景', '影像风格', '情绪氛围'];
let ci = 0,
  c,
  g = -1,
  k = 0,
  shot = 0,
  beat = -1,
  stopAt = null,
  source,
  srcObj,
  backStack = [],
  goAfter;
const times = (a, b) => a.toFixed(1) + '–' + b.toFixed(1) + ' 秒';
const goTime = (time, end, play = false) => {
  v.pause();
  stopAt = end ?? null;
  if (v.readyState >= 1) {
    v.currentTime = time;
    if (play) v.play().catch(() => {});
  } else goAfter = [time, end, play];
};
const playclip = (a, b, name) => btn('▶  ' + (name || times(a, b)), 'clip:' + a + ':' + b, 'replay');
const english = [
  '# Style and Tone',
  '# Subject and Scene',
  '# Overlays',
  '# Summary',
  '# Complete Description',
];
let mode = 'outline';
function colorText(value, anchors = false) {
  return value
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line, n) => {
      if (!line) return '<span class="gap">\n</span>';
      const ix = english.indexOf(line);
      if (/^#{1,2} /.test(line))
        return (
          '<span class="t-title' +
          (line.startsWith('##') ? ' minor' : '') +
          '"' +
          (anchors && ix >= 0 ? ' id="part' + ix + '"' : '') +
          '>' +
          esc(line) +
          '</span>\n'
        );
      const lex = /^<(?:Subject|Scene)\d+>：|<(?:Subject|Scene)\d+>|^(?:从)?\d+\.\d+-\d+\.\d+秒，/g;
      let s = '',
        at = 0;
      for (const m of line.matchAll(lex)) {
        const word = m[0],
          type = word.startsWith('<Subject') ? 'who' : word.startsWith('<Scene') ? 'where' : 'time';
        s +=
          esc(line.slice(at, m.index)) +
          '<span class="t-' +
          type +
          (word.endsWith('：') ? ' defined' : ' refword') +
          '">' +
          esc(word) +
          '</span>';
        at = m.index + word.length;
      }
      return s + esc(line.slice(at)) + '\n';
    })
    .join('')
    .replace(/\n$/, '');
}
function setupBar() {
  $('#tabs').innerHTML = [
    ['游戏规则', 'outline'],
    ['葵花宝典', 'read'],
    ['开始闯关', 'arena'],
    ['大师的看板', 'master'],
  ]
    .map(([name, op]) => btn(name, op))
    .join('');
  $('#choose').innerHTML = cases
    .map(
      (r, j) =>
        '<button data-go="case:' +
        j +
        '"><small>案例' +
        (j ? '二' : '一') +
        '</small>' +
        r.title +
        '</button>',
    )
    .join('');
}

const directory = $('#directory');
const wide = () => matchMedia('(min-width:940px)').matches;
function buildDirectory() {
  const { labels, extras } = overview();
  directory.innerHTML =
    '<div class="hrow"><h2>书写架构</h2><button id="rename-case" aria-pressed="false">编辑名称</button>' +
    btn('全部展开', 'expand', 'link') +
    '</div><div class="folds">' +
    parts
      .map(
        (name, n) =>
          '<section class="fold"><h3><button id="toggle' +
          n +
          '" class="fold-head" data-go="fold:' +
          n +
          '" aria-expanded="' +
          (n === 0) +
          '" aria-controls="body' +
          n +
          '"><span class="number">0' +
          (n + 1) +
          '</span><span>' +
          name +
          '<span class="english">' +
          english[n] +
          '</span></span></button></h3>' +
          '<div class="fold-body" id="body' +
          n +
          '"' +
          (n ? ' hidden' : '') +
          '>' +
          (extras[n] ? '<p class="outline">' + esc(extras[n]) + '</p>' : '') +
          '<div class="units ' +
          (n === 4 ? 'flow' : '') +
          '">' +
          labels[n] +
          '</div>' +
          btn('查看对应原文 ↓', 'original:' + n, 'link see-text') +
          '</div></section>',
      )
      .join('') +
    '</div>';
  directory.scrollTop = 0;
}
function expandRow(n, open) {
  $('#toggle' + n).setAttribute('aria-expanded', String(open));
  $('#body' + n).hidden = !open;
  directory.querySelector('[data-go="expand"]').textContent = directory.querySelector('.fold-body[hidden]')
    ? '全部展开'
    : '全部收起';
}
function placeRow(n) {
  if (!wide()) return;
  const list = $('.folds'),
    row = $('#toggle' + n).closest('.fold');
  const r = row.getBoundingClientRect(),
    l = list.getBoundingClientRect();
  if (r.top < l.top || r.bottom > l.bottom) list.scrollTop += r.top - l.top - 1;
}

function resetFocus() {
  const raw = pane.querySelector('pre.raw');
  if (raw) {
    raw.querySelectorAll('mark.hit').forEach((el) => el.replaceWith(...el.childNodes));
    raw.normalize();
    raw.querySelector('.matched')?.classList.remove('matched');
  }
  directory.querySelectorAll('.units button.active').forEach((el) => {
    el.classList.remove('active');
    el.removeAttribute('aria-pressed');
  });
  directory.querySelectorAll('.field-tools').forEach((el) => el.remove());
}
function alignOriginal(n) {
  const target = $('#part' + n);
  if (!target) return;
  target.classList.add('matched');
  if (wide()) {
    const paper = $('.source-scroll');
    paper.scrollTop =
      n === 0
        ? 0
        : paper.scrollTop + target.getBoundingClientRect().top - paper.getBoundingClientRect().top - 10;
  }
}
function changeFold(n) {
  const open = $('#body' + n).hidden;
  expandRow(n, open);
  if (open || g === n) {
    resetFocus();
    g = -1;
    beat = -1;
    backStack = [];
  }
  if (open) {
    alignOriginal(n);
    placeRow(n);
  }
}
const soundPattern = /<(?!Scene\d+>|Subject\d+>)[^>]+>/;
function rangesForField(text) {
  const ranges = [];
  function match(section, query) {
    const start = text.indexOf(section);
    if (start < 0) return;
    if (typeof query === 'string') {
      const at = section.indexOf(query);
      if (at >= 0 && query.length) ranges.push([start + at, start + at + query.length]);
    } else {
      for (const m of section.matchAll(query)) ranges.push([start + m.index, start + m.index + m[0].length]);
    }
  }
  if (g === 0) match(c.raw[0], c.style[k][0]);
  if (g === 1) match(c.raw[1], c.subjects[k]);
  if (g === 2) {
    if (k === 0) match(c.raw[2], c.raw[2]);
    else if (ci === 0 && k === 1) match(c.subjects[1], /【(?:1|中国人民银行|元)】/g);
    else if (ci === 0) match(c.subjects[4], /【10】.*?毫升刻度/g);
    else if (k === 1) match(c.subjects[3], /【No\.42】.*?【No\.08】/g);
    else match(c.paras[2], /在画面左上方的<Subject2>上手写注释|写出文字备注/g);
  }
  if (g === 3) match(c.raw[3], c.sum[k][0]);
  if (g === 4) {
    const p = c.paras[shot],
      beats = c.shots[shot].beats;
    if (k === 0) match(p, /\[[^\]]+\]/g);
    if (k === 1) match(p, p.match(soundPattern)?.[0] || '');
    if (k === 2) match(p, '特写');
    if (k === 3) match(p, '俯拍');
    if (k === 4) match(p, /固定镜头|镜头固定(?:不动)?/g);
    if (k === 5) match(p, '在<Scene1>中');
    if (k === 6) match(p, /<Subject1>/g);
    if (k === 7) {
      beats.forEach((item, i) => {
        if (beat >= 0 ? i !== beat : /旁白|解说/.test(item[2])) return;
        const begin = p.indexOf(item[3]);
        if (begin < 0) return;
        let end = i + 1 < beats.length ? p.indexOf(beats[i + 1][3], begin + item[3].length) : p.length;
        if (end < 0) end = p.length;
        let phrase = p.slice(begin, end);
        if (beat < 0) phrase = phrase.split('；同时，<Subject6>')[0];
        match(p, phrase);
      });
    }
  }
  return ranges;
}
function paintField(manual) {
  const raw = pane.querySelector('pre.raw'),
    paper = pane.querySelector('.source-scroll');
  const ranges = manual || rangesForField(raw.textContent);
  const walker = document.createTreeWalker(raw, NodeFilter.SHOW_TEXT),
    changes = [];
  let node,
    offset = 0;
  while ((node = walker.nextNode())) {
    const next = offset + node.length;
    for (const [a, b] of ranges) {
      if (a < next && b > offset)
        changes.push([node, Math.max(0, a - offset), Math.min(node.length, b - offset)]);
    }
    offset = next;
  }
  for (const [text, a, b] of changes.reverse()) {
    const range = document.createRange();
    range.setStart(text, a);
    range.setEnd(text, b);
    const mark = document.createElement('mark');
    mark.className = 'hit';
    range.surroundContents(mark);
  }
  const target = raw.querySelector('.hit') || raw.querySelectorAll('.t-time')[shot];
  if (!target) return;
  const box = target.getBoundingClientRect(),
    area = paper.getBoundingClientRect();
  if (mode === 'read' && !wide()) {
    target.scrollIntoView({ block: 'center' });
  } else if (g === 0 && mode === 'read' && box.top - area.top + paper.scrollTop < area.height - 45) {
    paper.scrollTop = 0;
  } else {
    paper.scrollTop += box.top - area.top - Math.min(92, area.height * 0.2);
  }
}
function timeControls() {
  const r = c.shots[shot],
    x = r.beats[beat],
    a = x ? x[0] : c.marks[shot],
    b = x ? x[1] : c.marks[shot + 1];
  let s =
    '<div class="times">' +
    c.names
      .map(
        (nm, j) =>
          '<button class="' +
          (j === shot ? 'on' : '') +
          '" data-go="segment:' +
          j +
          '">' +
          esc(caseLabel('clip:' + j, nm)) +
          '<small>' +
          times(c.marks[j], c.marks[j + 1]) +
          '</small></button>',
      )
      .join('') +
    '</div>';
  if (k === 7) {
    s +=
      '<div class="times">' +
      r.beats
        .map(
          ([start, end, name], j) =>
            '<button class="' +
            (j === beat ? 'on' : '') +
            '" data-go="beat:' +
            j +
            '">' +
            esc(caseLabel('beat:' + shot + ':' + j, name)) +
            '<small>' +
            times(start, end) +
            '</small></button>',
        )
        .join('') +
      '</div>';
    if (x) s += btn('查看整段动作', 'field:7', 'link') + '　';
  }
  if (k === 1 && !soundPattern.test(c.paras[shot])) s += '<p class="note">本段未单列音效</p>';
  if (k === 2) s += btn('九档景别图解', 'sizes', 'link') + '　';
  if (k === 5 || k === 6)
    s += legend(k === 5 ? '<Scene1>' : r.who.map((id) => '<Subject' + id + '>').join('、'));
  return s + playclip(a, b, '回放 ' + times(a, b));
}
function fieldTools() {
  let s = '';
  if (g === 1 || g === 2) {
    const t = g === 1 ? c.defs[k][2] : c.over[k][1];
    s = playclip(
      Math.max(0, t - (g === 1 ? 0.32 : 0.3)),
      Math.min(c.dur, t + (g === 1 ? 1.3 : 1.7)),
      g === 1 ? '回看片段' : '对照原片',
    );
    if (g === 1) s += '　' + btn('看对应分段', 'loc:' + t, 'link');
    if (g === 2 && k > 0)
      s +=
        '　' +
        btn(
          '查看对应位置',
          ci ? (k === 1 ? 'open:1:3' : 'lastbeat') : k === 1 ? 'open:1:1' : 'open:1:4',
          'link',
        );
  }
  if (g === 3) s = legend(c.sum[k][0]) + btn('看对应分段', 'loc:' + c.sum[k][2], 'link');
  if (g === 4) s = timeControls();
  if (g === 1 && backStack.length) s += '　' + btn('返回刚才的标注', 'back', 'link');
  return s ? '<div class="field-tools">' + s + '</div>' : '';
}
function render() {
  if (mode === 'read') {
    resetFocus();
    if (g < 0) return;
    expandRow(g, true);
    const body = $('#body' + g),
      button = body.querySelector('[data-go="open:' + g + ':' + k + '"]');
    button.classList.add('active');
    button.setAttribute('aria-pressed', 'true');
    body.querySelector('.units').insertAdjacentHTML('afterend', fieldTools());
    if (g === 4) placeRow(g);
  }
  paintField();
}

async function copyRaw() {
  const label = $('.copy span'),
    str = source.text;
  try {
    await navigator.clipboard.writeText(str);
    label.textContent = '已复制';
  } catch {
    const area = document.createElement('textarea');
    area.value = str;
    area.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
    document.body.append(area);
    area.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch {}
    area.remove();
    if (!ok) {
      const r = document.createRange();
      r.selectNodeContents($('.raw'));
      const sel = getSelection();
      sel.removeAllRanges();
      sel.addRange(r);
    }
    label.textContent = ok ? '已复制' : '已选中，请手动复制';
  }
  setTimeout(() => (label.textContent = '复制原文'), 2000);
}

function init(i) {
  ci = i;
  document.body.dataset.case = i;
  c = cases[ci];
  source = media[ci];
  let blocks = source.text
    .replace(/\r/g, '')
    .split(/^# .+$/gm)
    .map((x) => x.trim());
  c.raw = blocks.slice(1, 6);
  c.subjects = c.raw[1].split(/\n\s*\n/);
  c.paras = c.raw[4].split(/\n\s*\n/);
  v.pause();
  goAfter = [0, null, false];
  if (srcObj) URL.revokeObjectURL(srcObj);
  let buf = atob(source.video);
  let bytes = Uint8Array.from(buf, (x) => x.charCodeAt(0));
  srcObj = URL.createObjectURL(new Blob([bytes], { type: 'video/mp4' }));
  v.src = srcObj;
  v.playbackRate = Number($('#speed').value);
  $('#seek').max = c.dur;
  v.setAttribute('aria-label', c.title + ' · 完整视频');
  $('#cuts').style.gridTemplateColumns = 'repeat(' + c.names.length + ',1fr)';
  $('#cuts').innerHTML = c.names
    .map(
      (name, j) =>
        '<button data-go="time:' +
        j +
        '"><img src="' +
        source.frames[j] +
        '" alt="">' +
        name +
        '<small>' +
        times(c.marks[j], c.marks[j + 1]) +
        '</small></button>',
    )
    .join('');
  g = -1;
  k = shot = 0;
  beat = -1;
  backStack = [];
  showMode(mode);
  sync();
}
function sync() {
  let t = v.currentTime || 0;
  $('#clock').textContent = t.toFixed(1) + ' / ' + c.dur + '.0 s';
  $('#seek').value = t;
  [...$('#cuts').children].forEach((el, j) =>
    el.classList.toggle('on', t >= c.marks[j] && (j === c.names.length - 1 || t < c.marks[j + 1])),
  );
  if (stopAt != null && !v.paused && t >= stopAt - 0.012) {
    v.pause();
    let end = stopAt;
    stopAt = null;
    v.currentTime = Math.max(0, end - 0.03);
  }
}
v.addEventListener('loadedmetadata', () => {
  let a = goAfter;
  goAfter = null;
  if (a) goTime(...a);
  v.playbackRate = Number($('#speed').value);
});
v.addEventListener('timeupdate', sync);
v.addEventListener('seeked', sync);
v.onplay = () => {
  $('#play').textContent = 'Ⅱ';
  function tick() {
    if (!v.paused) {
      sync();
      requestAnimationFrame(tick);
    }
  }
  tick();
};
v.onpause = () => ($('#play').textContent = '▶');
v.onended = () => ($('#play').textContent = '▶');
$('#seek').oninput = (e) => {
  stopAt = null;
  v.currentTime = Number(e.target.value);
  sync();
};
$('#speed').onchange = (e) => (v.playbackRate = Number(e.target.value));
v.onclick = () => action('play');
function overview() {
  let defs = c.defs
    .map((x, j) =>
      btn(
        (j === 0
          ? '人 · '
          : j === 1
            ? '物 · '
            : x[0] === '场景'
              ? '场景 · '
              : x[0] === '声音'
                ? '声音 · '
                : '') + x[1],
        'open:1:' + j,
      ),
    )
    .join('');
  let labels = [
    styles.map((s, j) => btn(s, 'open:0:' + j)).join(''),
    defs,
    c.over.map((x, j) => btn(x[0], 'open:2:' + j)).join(''),
    c.sum.map((x, j) => btn(x[1], 'open:3:' + j)).join(''),
    fields
      .map(
        (s, j) =>
          '<span class="chunk">' +
          btn(j === 5 ? '在' + s : s, 'open:4:' + j) +
          ['', '。', '，', '，', '，', '中，', '', '。'][j] +
          '</span>',
      )
      .join(''),
  ];
  let extras = [
    c.raw[0],
    '',
    '',
    ci
      ? '食指被细线牵起，手持羽毛笔划过地图，随后在笔记本上作画。'
      : '操作者用硬币和双钉木块演示金属热胀冷缩。',
    '',
  ];
  return { labels, extras };
}
function legend(str) {
  let list = [...new Set(str.match(/<(?:Subject|Scene)\d+>/g) || [])];
  return list.length
    ? '<div class="ref">' +
        list
          .map((t) => {
            let ix = t.startsWith('<Scene') ? c.defs.length - 1 : Number(t.match(/\d+/)[0]) - 1;
            return btn(t + ' ' + caseLabel('1:' + ix, c.defs[ix][1]), 'def:' + ix);
          })
          .join('') +
        '</div>'
    : '';
}
function sizes() {
  pop.scrollTop = 0;
  let names = ['大远景', '远景', '全景', '中全景', '中景', '中近景', '近景', '特写', '大特写'],
    desc = [
      '环境占绝大部分',
      '人物较小但可辨',
      '从头到脚',
      '膝盖以上',
      '腰部以上',
      '上半身偏近',
      '胸部以上',
      '面部或局部',
      '眼睛等细节',
    ];
  $('#popTitle').textContent = '人物九档景别对照';
  $('#popBody').innerHTML =
    '<p class="note">景别（Shot Size）看画框截取主体的范围。硬币实验突出手指和硬币，羽毛笔绘画突出手与笔，两例都写“特写”。</p><div class="show">' +
    names
      .map(
        (n, i) =>
          '<div class="' +
          (i === 7 ? 'selected' : '') +
          '"><img src="' +
          refs[i] +
          '" alt="' +
          n +
          '"><b>' +
          n +
          '</b><span>' +
          desc[i] +
          '</span></div>',
      )
      .join('') +
    '</div>';
  pop.showModal();
}
function locate(t) {
  return Math.max(
    0,
    c.marks.slice(0, -1).findLastIndex((a) => a <= t),
  );
}
function action(code) {
  let [op, z, y] = code.split(':'),
    i = Number(z),
    j = Number(y);
  if (['outline', 'read', 'arena', 'master'].includes(op)) {
    showMode(op);
    return;
  }
  if (op === 'case') {
    if (i !== ci) init(i);
    return;
  }
  if (op === 'original') {
    ((i === g && pane.querySelector('mark.hit')) || $('#part' + i)).scrollIntoView({ block: 'start' });
    return;
  }
  if (op === 'fold') {
    changeFold(i);
    return;
  }
  if (op === 'expand') {
    const all = !!directory.querySelector('.fold-body[hidden]');
    if (!all) {
      resetFocus();
      g = -1;
      beat = -1;
    }
    parts.forEach((_, n) => expandRow(n, all));
    $('.folds').scrollTop = 0;
    return;
  }
  if (op === 'dismiss') {
    resetFocus();
    $('#toggle' + g).focus({ preventScroll: true });
    placeRow(g);
    g = -1;
    return;
  }
  if (op === 'copy') {
    copyRaw();
    return;
  }

  if (op === 'play') {
    if (v.paused) v.play().catch(() => {});
    else v.pause();
    return;
  }
  if (op === 'crop') {
    $('.toggleCrop').textContent = $('#stage').classList.toggle('zoom') ? '显示原画幅' : '放大画心';
    return;
  }
  if (op === 'all') {
    goTime(0, null, true);
    return;
  }
  if (op === 'full') {
    v.requestFullscreen?.().catch(() => {});
    return;
  }
  if (op === 'mute') {
    v.muted = !v.muted;
    $('#audio').textContent = v.muted ? '开声' : '静音';
    return;
  }
  if (op === 'clip') {
    goTime(i, j, true);
    if (matchMedia('(max-width:810px)').matches) $('#stage').scrollIntoView();
    return;
  }
  if (op === 'sizes') {
    v.pause();
    sizes();
    return;
  }
  if (op === 'close') {
    pop.close();
    return;
  }
  if (op === 'back') {
    let state = backStack.pop();
    if (state) {
      [g, k, shot, beat] = state;
      goTime(state[4]);
      render();
      return;
    }
  }
  if (op === 'home') {
    g = -1;
    backStack = [];
    v.pause();
    stopAt = null;
  }
  if (op === 'open') {
    g = i;
    k = j;
    beat = -1;
    backStack = [];
    if (g === 4 && (mode === 'read' || pane.querySelector('.section'))) shot = locate(v.currentTime);
  }
  if (op === 'def') {
    backStack.push([g, k, shot, beat, v.currentTime]);
    g = 1;
    k = i;
  }
  if (op === 'sub' || op === 'field') {
    k = i;
    beat = -1;
  }
  if (op === 'segment' || op === 'time' || op === 'loc' || op === 'lastbeat') {
    if (g !== 4 || op === 'loc' || op === 'lastbeat') k = 7;
    g = 4;
    shot = op === 'lastbeat' ? 2 : op === 'loc' ? locate(i) : i;
    beat = op === 'lastbeat' ? 5 : -1;
  }
  if (op === 'beat') {
    beat = i;
    k = 7;
  }
  if (g === 4 && k === 1 && (op === 'open' || op === 'field') && !soundPattern.test(c.paras[shot]))
    shot = c.paras.findIndex((p) => soundPattern.test(p));
  if (g === 4) {
    let x = c.shots[shot].beats[beat];
    if (x) goTime(x[0], x[1], true);
    else if (op === 'time' || op === 'segment' || op === 'loc' || (k < 2 && op === 'field'))
      goTime(c.marks[shot], c.marks[shot + 1], true);
    else goTime(c.still[shot]);
  } else if (g !== -1) {
    let time = [
      ci ? [0.55, 9.6, 26.8] : [1, 5.5, 13.3],
      c.defs.map((x) => x[2]),
      c.over.map((x) => x[1]),
      c.sum.map((x) => x[2]),
    ][g][k];
    goTime(time);
  }
  render();
  if (mode === 'read') {
    return;
  }
  if (!matchMedia('(max-width:810px)').matches) window.scrollTo(0, 0);
  else if (op === 'time' || op === 'beat' || op === 'segment') $('#stage').scrollIntoView();
  else if (op !== 'sub' && op !== 'field') pane.scrollIntoView();
}
document.addEventListener('click', (e) => {
  let el = e.target.closest('button[data-go]');
  if (el) action(el.dataset.go);
});
pop.addEventListener('click', (e) => {
  if (e.target === pop && e.clientX < pop.getBoundingClientRect().left) pop.close();
});
document.addEventListener('keydown', (e) => {
  if (pop.open || mode !== 'read' || e.target.matches('input,textarea')) return;
  if (e.code === 'Escape' && mode === 'read' && g >= 0) action('dismiss');
  if (e.code === 'Space' && e.target === document.body) {
    e.preventDefault();
    action('play');
  }
});
