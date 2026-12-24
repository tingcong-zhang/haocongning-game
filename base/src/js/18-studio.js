const studio = (() => {
  const library = outlineUI.library(),
    assets = outlineUI.assets,
    $dlg = $('#study-dialog'),
    { pick, read, empty } = masterUI;
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const draftKey =
    'master-study-v1:' + location.pathname + ':' + JSON.parse($('#outline-data').textContent).version;
  const status = (t) => ($('#studio-status').textContent = t);
  const clean = () => ({
    text: '',
    name: '',
    title: '',
    files: [],
    clips: [],
    labels: [],
    stamps: [],
    sections: [],
  });
  let draft = clean(),
    editingTab = false,
    chosen = -1;
  try {
    draft = JSON.parse(localStorage.getItem(draftKey)) || draft;
  } catch {}
  function save() {
    try {
      localStorage.setItem(draftKey, JSON.stringify(draft));
      status(assets.temporary() ? '请及时收录并导出 HTML' : '拆解草稿已保存到本机');
    } catch {
      status('本机空间不足，请及时收录并导出 HTML');
    }
  }
  function split(doc) {
    const { text, sections } = doc,
      clips = [],
      labels = [],
      stamps = [];
    const last = sections.find(
      (s) =>
        masterUI.classify(s.title)?.heading === english[4] || /完整描述|complete description/i.test(s.title),
    );
    const start = last?.body || 0,
      end = last?.end || text.length;
    const sec = (t) =>
      +t
        .split(/[:：]/)
        .reduce((v, n) => v * 60 + Number(n), 0)
        .toFixed(4);
    const rx =
      /(?:\d{1,2}[:：]){0,2}\d+(?:\.\d+)?\s*(?:秒|s)?\s*(?:[-~－—–～至到]\s*(?:\d{1,2}[:：]){0,2}\d+(?:\.\d+)?\s*(?:秒|s)?|秒|s\b)/gi;
    for (const match of text.matchAll(rx)) {
      const nums = match[0].match(/(?:\d{1,2}[:：]){0,2}\d+(?:\.\d+)?/g);
      const a = match.index,
        b = a + match[0].length,
        t = sec(nums[0]),
        z = nums.length === 2 ? sec(nums[1]) : null;
      const head = text.slice(text.lastIndexOf('\n', a - 1) + 1, a).trim();
      const stamp = { a, b, t, z };
      stamps.push(stamp);
      if (
        a >= start &&
        a < end &&
        /^(?:(?:分镜|镜头)\s*\d+[：:、.\s]*)?[（(【\[从在第]*$/.test(head) &&
        text.slice(b, end).trim()
      )
        clips.push({ ...stamp });
    }
    if (!clips.length)
      for (const r of stamps) if (r.z != null && r.a >= start && r.a < end) clips.push({ ...r });
    const tag = (group, label, a, b, time = null) => {
      if (b > a && text.slice(a, b).trim())
        labels.push({ group, groupId: outlineUI.groups()[group]?.id, label, a, b, time });
    };
    const find = (g, source, off, regex, fn, time = null) => {
      for (const m of source.matchAll(regex)) tag(g, fn(m), off + m.index, off + m.index + m[0].length, time);
    };
    sections.forEach((s) => {
      const g = masterUI.classify(s.title);
      const gi = g ? outlineUI.groups().indexOf(g) : -1,
        type = english.indexOf(g?.heading);
      if (gi < 0 || s === last) return;
      const words = text.slice(s.body, s.end);
      if (type === 0) {
        let i = 0;
        find(gi, words, s.body, /[^，。；,\n]+/g, (m) =>
          /氛围|情绪/.test(m[0]) ? '情绪氛围' : i++ ? '影像风格' : '应用场景',
        );
      } else if (type === 1) {
        for (const m of words.matchAll(/<(Subject|Scene)\s*\d+>\s*[:：]?[^\n<]*/gi)) {
          const ref = m[0].match(/<[^>]+>/)[0],
            desc = m[0]
              .slice(ref.length)
              .replace(/^[\s:：]+/, '')
              .split(/[，。；,]/)[0];
          const target = text.indexOf(ref, start);
          const time = target < 0 ? null : (clips.findLast((x) => x.a <= target)?.t ?? null);
          tag(
            gi,
            ref + (desc ? ' · ' + desc.slice(0, 10) : ''),
            s.body + m.index,
            s.body + m.index + m[0].length,
            time,
          );
        }
      } else if (type === 2) {
        if (/^\s*(未出现|没有|无)/.test(words)) tag(gi, '未出现叠加元素', s.body, s.end);
        else
          find(
            gi,
            words,
            s.body,
            /字幕|水印|台标|标题卡|固定UI|进度条|分屏面板|画中画|边框|贴纸|标识/g,
            (m) => m[0],
          );
      } else if (type === 3) {
        let i = 0;
        find(
          gi,
          words,
          s.body,
          /[^，。；,\n]+/g,
          () => ['谁或什么', '做了什么', '有什么'][i++] || '补充描述',
        );
      }
      if (words.trim() && !labels.some((l) => l.group === gi)) tag(gi, g.name, s.body, s.end);
    });
    const group = last ? outlineUI.groups().indexOf(masterUI.classify(last.title)) : 4;
    for (const [i, c] of clips.entries()) {
      c.b = clips[i + 1]?.a ?? end;
      if (c.z == null)
        c.z = clips[i + 1]?.t ?? stamps.findLast((r) => r.a > c.a && r.z == null && r.t > c.t)?.t ?? null;
      const words = text.slice(c.a, c.b);
      const rules = [
        ['背景音乐', /\[[^\]\n]+\]|背景音乐|配乐/g],
        ['音效', /<(?!Subject|Scene)[^>\n]+>|音效/g],
        ['景别', /大远景|远景|中全景|全景|中近景|中景|近景|大特写|特写/g],
        ['角度', /俯拍|平拍|仰拍|俯视|仰视|平视|鸟瞰|顶拍/g],
        ['运镜', /镜头固定|固定镜头|固定机位|推近|拉远|跟拍|平移|摇镜|推镜|拉镜|环绕|变焦/g],
        ['转场', /切换|切镜|转场|淡入|淡出|叠化|硬切|渐暗/g],
        ['场景', /<Scene\d+>/gi],
        ['主体', /<Subject\d+>/gi],
        ['字幕', /字幕|标题卡/g],
      ];
      c.label = '分镜 ' + (i + 1);
      for (const [key, re] of rules) {
        const m = re.exec(words);
        if (!m) continue;
        const pos = c.a + m.index;
        tag(group, key, pos, pos + m[0].length, c.t);
        if (key === '景别') c.label += ' · ' + m[0];
      }
      const action = words.match(/<Subject\d+>[^。\n]{2,}/i);
      if (action) tag(group, '主体行动', c.a + action.index, c.a + action.index + action[0].length, c.t);
    }
    return { text, sections, clips, stamps, labels, name: doc.name, title: doc.name.replace(/\.docx$/i, '') };
  }
  function view(root, editable) {
    root.replaceChildren($('#study-layout').content.cloneNode(true));
    const q = (s) => root.querySelector(s),
      video = q('video'),
      map = q('.study-map'),
      raw = q('.study-raw'),
      clips = q('.clip-list'),
      screen = q('.study-screen');
    let d = clean(),
      url = null,
      serial = 0,
      stop = null,
      segment = null,
      selection = null,
      active = null,
      thumbVideo = null;
    const range = (c) => c.t + '–' + (c.z ?? '结尾') + ' 秒';
    const lastTime = (c) => c.z ?? (Number.isFinite(video.duration) ? video.duration : null);
    function mark(a = -1, b = -1) {
      if (!d.text) {
        raw.innerHTML = empty('导入标注作业', '使用含分镜时间的 .docx 文档');
        return;
      }
      const edges = new Set([0, d.text.length]),
        color = masterUI.tokenMarks(d.text);
      for (const [l, r] of color) {
        edges.add(l);
        edges.add(r);
      }
      if (a >= 0) {
        edges.add(a);
        edges.add(b);
      }
      for (const r of d.stamps) {
        edges.add(r.a);
        edges.add(r.b);
      }
      const keys = [...edges].sort((x, y) => x - y);
      let html = '',
        ci = 0,
        si = 0;
      for (let i = 0; i < keys.length - 1; i++) {
        const p = keys[i];
        while (color[ci] && color[ci][1] <= p) ci++;
        while (d.stamps[si]?.b <= p) si++;
        const ink = color[ci]?.[0] <= p ? color[ci][2] : '',
          stamp = d.stamps[si]?.a <= p;
        html +=
          '<span' +
          (stamp ? ' role="button" tabindex="0" data-stamp="' + si + '"' : '') +
          (p >= a && p < b ? ' class="study-hit"' : '') +
          (ink ? ' style="color:' + ink + '"' : '') +
          '>' +
          esc(d.text.slice(p, keys[i + 1])) +
          '</span>';
      }
      raw.innerHTML = html;
      const el = raw.querySelector('.study-hit');
      if (el) raw.scrollTop += el.getBoundingClientRect().top - raw.getBoundingClientRect().top - 75;
    }
    function replay(c, play = true) {
      if (!c) return;
      mark(c.a, c.b);
      selection = null;
      const ix = d.clips.indexOf(c);
      if (ix >= 0) {
        segment = c;
        active = null;
        drawMap();
      }
      clips
        .querySelectorAll('[data-clip]')
        .forEach((el) => el.classList.toggle('current', +el.dataset.clip === ix));
      const hot = clips.querySelector('.current');
      if (hot) clips.scrollTop += hot.getBoundingClientRect().top - clips.getBoundingClientRect().top - 5;
      if (!url || !Number.isFinite(c.t)) return;
      video.pause();
      stop = c.z;
      video.currentTime = Math.max(0, c.t);
      if (play && (!stop || stop > c.t)) video.play().catch(() => {});
    }
    function guard() {
      if (stop != null && video.currentTime >= stop - 0.01) {
        video.pause();
        const t = stop;
        stop = null;
        video.currentTime = Math.max(0, t - 0.015);
      }
    }
    video.ontimeupdate = guard;
    video.onplay = () => {
      function tick() {
        if (!video.paused) {
          guard();
          requestAnimationFrame(tick);
        }
      }
      tick();
    };
    q('[data-full]').onclick = () => {
      if (url) {
        stop = null;
        video.currentTime = 0;
        video.play().catch(() => {});
      }
    };
    function problems() {
      const warnings = [];
      if (!d.text) return warnings;
      const missing = outlineUI.groups().filter((g) => !d.sections.some((s) => s.group === g.id));
      if (missing.length) warnings.push('未识别板块：' + missing.map((g) => g.name).join('、'));
      if (!d.clips.length) warnings.push('没有识别出分镜起止时间，可手动添加分段。');
      d.clips.forEach((c, i) => {
        const end = lastTime(c),
          prefix = '第 ' + (i + 1) + ' 段';
        if (end != null && end <= c.t) warnings.push(prefix + '结束时间需晚于开始时间。');
        if (end > video.duration + 0.06 || c.t >= video.duration) warnings.push(prefix + '超出视频时长。');
        if (i && lastTime(d.clips[i - 1]) > c.t + 0.01) warnings.push(prefix + '与上一段重叠。');
        if (i && lastTime(d.clips[i - 1]) < c.t - 0.1) warnings.push(prefix + '与上一段之间有空档。');
      });
      const refs = new Set(d.text.match(/<(?:Scene|Subject)\d+>/gi) || []);
      const defs = d.sections.find((s) => /Subject and Scene|主体与场景/i.test(s.title));
      if (defs)
        for (const ref of refs)
          if (!d.text.slice(defs.body, defs.end).includes(ref)) warnings.push(ref + ' 未在主体与场景定义。');
      return warnings;
    }
    function checks() {
      const warnings = problems();
      const coverage = d.clips.map((c, i) => {
        const names = new Set(d.labels.filter((t) => t.a >= c.a && t.a < c.b).map((t) => t.label));
        const missing = ['景别', '角度', '运镜', '场景', '主体', '主体行动'].filter((n) => !names.has(n));
        return (
          '<p>第 ' +
          (i + 1) +
          ' 段　' +
          (missing.length ? '未识别到' + missing.join('、') : '已识别六个常用字段') +
          '</p>'
        );
      });
      q('.study-check').innerHTML = d.text
        ? '<details><summary>' +
          d.clips.length +
          ' 个分段 · ' +
          d.stamps.length +
          ' 个时间标记' +
          (warnings.length ? ' · ' + warnings.length + ' 项待核对' : '') +
          '</summary><p>根据文字和时间识别，画面内容请回看确认。未识别到的字段不一定是错误。</p>' +
          warnings.map((w) => '<p>' + esc(w) + '</p>').join('') +
          coverage.join('') +
          '</details>'
        : '';
    }
    function drawMap() {
      const roots = outlineUI.groups(),
        open = Array.from(map.querySelectorAll('details[open]'), (n) => +n.dataset.group);
      const first = !map.querySelector('details');
      if (!d.text) {
        map.innerHTML = roots
          .map(
            (g, i) =>
              '<div class="blank-group"><b>0' +
              (i + 1) +
              '　' +
              esc(g.name) +
              '</b><small>' +
              esc(g.heading || '') +
              '</small></div>',
          )
          .join('');
        return;
      }
      const expanded = roots.findIndex((g) =>
        /完整描述|complete description/i.test(g.name + ' ' + g.heading),
      );
      map.innerHTML = roots
        .map((g, i) => {
          const labels = d.labels
            .map((item, j) => ({ item, j }))
            .filter(
              ({ item: t }) =>
                (t.groupId ? g.id === t.groupId : t.group === i) &&
                (i !== expanded || !segment || (t.a >= segment.a && t.a < segment.b)),
            );
          const times =
            i === expanded && segment
              ? d.stamps
                  .map((r, k) =>
                    r.a >= segment.a && r.a < segment.b
                      ? '<button data-at="' + k + '">' + esc(d.text.slice(r.a, r.b)) + '</button>'
                      : '',
                  )
                  .join('')
              : '';
          const picker =
            i === expanded && d.clips.length
              ? '<select aria-label="选择分镜" class="clip-picker">' +
                d.clips
                  .map(
                    (c, j) =>
                      '<option value="' +
                      j +
                      '"' +
                      (segment === c ? ' selected' : '') +
                      '>' +
                      esc(c.label + '　' + range(c)) +
                      '</option>',
                  )
                  .join('') +
                '</select>'
              : '';
          const show = first || open.includes(i) || (i === expanded && segment);
          return (
            '<details data-group="' +
            i +
            '" ' +
            (show ? 'open' : '') +
            '><summary>' +
            String(i + 1).padStart(2, '0') +
            '　' +
            esc(g.name) +
            '</summary>' +
            picker +
            '<div class="study-labels">' +
            labels
              .map(
                ({ item: t, j }) =>
                  '<span><button class="' +
                  (t === active ? 'on' : '') +
                  '" data-label="' +
                  j +
                  '">' +
                  esc(t.label) +
                  '</button>' +
                  (editable
                    ? '<button class="mod" data-mod="' + j + '" aria-label="修改标签">✎</button>'
                    : '') +
                  '</span>',
              )
              .join('') +
            (editable ? '<button data-plus="' + i + '">＋ 标签</button>' : '') +
            '</div>' +
            (times ? '<div class="time-anchors">' + times + '</div>' : '') +
            '</details>'
          );
        })
        .join('');
      q('[data-open-all]').textContent = map.querySelector('details:not([open])') ? '全部展开' : '全部收起';
    }
    function drawClips() {
      clips.innerHTML =
        d.clips
          .map(
            (c, i) =>
              '<div><button data-clip="' +
              i +
              '" class="' +
              (c === segment ? 'current' : '') +
              '"><canvas width="150" height="84"></canvas><span>' +
              esc(c.label) +
              '<small>' +
              range(c) +
              '</small></span></button>' +
              (editable ? '<button data-edit-clip="' + i + '">调整</button>' : '') +
              '</div>',
          )
          .join('') || '<p>导入带时间戳的文档后生成片段。</p>';
      thumbs();
      checks();
    }
    function thumbs() {
      if (thumbVideo) {
        thumbVideo.onseeked = null;
        thumbVideo.removeAttribute('src');
        thumbVideo.load();
        thumbVideo = null;
      }
      if (!url || !d.clips.length) return;
      const tv = document.createElement('video');
      thumbVideo = tv;
      tv.muted = true;
      tv.playsInline = true;
      const queue = [...clips.querySelectorAll('canvas')];
      let i = -1;
      function next() {
        if (tv !== thumbVideo || ++i >= queue.length) return;
        const c = d.clips[i];
        tv.currentTime = Math.max(
          0,
          Math.min(
            tv.duration - 0.04,
            c.t + Math.min(0.25, Math.max(0.001, ((c.z ?? tv.duration) - c.t) / 2)),
          ),
        );
      }
      tv.onloadedmetadata = next;
      tv.onseeked = () => {
        if (tv !== thumbVideo) return;
        const factor = Math.min(150 / tv.videoWidth, 84 / tv.videoHeight),
          w = tv.videoWidth * factor,
          h = tv.videoHeight * factor;
        queue[i].getContext('2d').drawImage(tv, (150 - w) / 2, (84 - h) / 2, w, h);
        next();
      };
      tv.src = url;
    }
    function refresh() {
      q('.study-filename').hidden = !d.name;
      q('.study-filename').textContent = d.name;
      q('[data-copy-study]').disabled = !d.text;
      q('[data-add-clip]').disabled = !d.text;
      mark();
      drawMap();
      drawClips();
    }
    function useVideo(blob) {
      if (url) URL.revokeObjectURL(url);
      url = null;
      video.removeAttribute('src');
      video.load();
      stop = null;
      video.hidden = !blob;
      screen.querySelector('button').hidden = !!blob;
      if (!blob) return;
      url = URL.createObjectURL(blob);
      video.src = url;
      video.onloadedmetadata = checks;
      video.onerror = () => {
        if (url) alert('该视频无法播放，请使用浏览器支持的 MP4 视频。');
      };
      thumbs();
    }
    async function load(data) {
      const id = ++serial;
      d = data;
      segment = d.clips[0];
      active = selection = null;
      useVideo(null);
      refresh();
      if (d.files.length) {
        const blob = await assets.get(d.files[0]);
        if (id !== serial) return;
        if (blob) useVideo(blob);
        else status('请重新导入本地视频');
      }
    }
    const rawRange = () => {
      const sel = getSelection();
      if (!sel.rangeCount || sel.isCollapsed) return;
      const r = sel.getRangeAt(0);
      if (!raw.contains(r.startContainer) || !raw.contains(r.endContainer)) return;
      const before = new Range();
      before.selectNodeContents(raw);
      before.setEnd(r.startContainer, r.startOffset);
      const a = before.toString().length;
      if (r.toString().trim()) selection = { a, b: a + r.toString().length };
    };
    raw.onmouseup = rawRange;
    raw.onclick = (e) => {
      if (getSelection().isCollapsed && e.target.hasAttribute('data-stamp'))
        replay(d.stamps[+e.target.dataset.stamp]);
    };
    raw.onkeydown = (e) => {
      if (e.key === 'Enter') e.target.click();
    };
    q('[data-copy-study]').onclick = async (e) => {
      try {
        await navigator.clipboard.writeText(d.text);
        e.target.textContent = '已复制';
        setTimeout(() => (e.target.textContent = '复制原文'), 1400);
      } catch {
        const r = new Range();
        r.selectNodeContents(raw);
        getSelection().removeAllRanges();
        getSelection().addRange(r);
        document.execCommand('copy');
      }
    };
    q('[data-open-all]').onclick = (e) => {
      const all = [...map.querySelectorAll('details')],
        open = all.some((d) => !d.open);
      all.forEach((d) => (d.open = open));
      e.target.textContent = open ? '全部收起' : '全部展开';
    };
    function edit(clip, i, group) {
      const list = clip ? d.clips : d.labels,
        old = list[i],
        ref = selection || old;
      if (!ref && !clip) {
        alert('请先在右侧原文拖选文字，再点“＋ 标签”。');
        return;
      }
      const region = ref || segment || { a: 0, b: d.text.length };
      const start = old?.t ?? old?.time ?? d.clips.findLast((c) => c.a <= region.a)?.t ?? video.currentTime;
      const form = popup(
        (old ? '调整' : '新增') + (clip ? '分段' : '标签'),
        '<label>名称<input required name="label"></label><label>开始时间（秒）<input type="number" min="0" step="any" name="start"></label>' +
          (clip
            ? '<label>结束时间（秒）<input required type="number" min="0" step="any" name="end"></label>'
            : '') +
          '<label>对应原文</label><blockquote>' +
          esc(d.text.slice(region.a, region.b)) +
          '</blockquote><small>可先在右侧重新拖选原文，再点调整或添加。调整回放时间不会改写文档。</small>',
        !!old,
      );
      form.elements.label.value =
        old?.label ||
        (clip ? '分镜 ' + (d.clips.length + 1) : d.text.slice(ref.a, ref.b).trim().slice(0, 18));
      form.elements.start.value = start;
      if (clip)
        form.elements.end.value =
          old?.z ?? Math.min(Number.isFinite(video.duration) ? video.duration : start + 2, start + 2);
      function finish() {
        if (clip) {
          d.clips.sort((a, b) => a.t - b.t);
          segment = d.clips.includes(segment) ? segment : d.clips[0];
        }
        selection = null;
        save();
        drawMap();
        drawClips();
        $dlg.close();
      }
      if (old)
        form.querySelector('[data-remove]').onclick = () => {
          if (confirm('删除这条' + (clip ? '分段' : '标签') + '？原文不变。')) {
            list.splice(i, 1);
            finish();
          }
        };
      form.onsubmit = (e) => {
        e.preventDefault();
        const label = form.elements.label.value.trim(),
          t = Number(form.elements.start.value);
        if (!label) return;
        const item = { a: region.a, b: region.b, label };
        if (clip) {
          const z = Number(form.elements.end.value);
          if (!(z > t) || z > video.duration + 0.06)
            return alert('结束时间应晚于开始时间，并且不能超出视频时长。');
          Object.assign(item, { t, z });
          segment = item;
        } else
          Object.assign(item, {
            group: old?.group ?? group,
            groupId: old?.groupId || outlineUI.groups()[old?.group ?? group]?.id,
            time: t,
            manual: true,
          });
        if (old) list[i] = item;
        else list.push(item);
        finish();
        mark(item.a, item.b);
      };
    }
    map.onchange = (e) => {
      if (e.target.matches('select')) replay(d.clips[+e.target.value]);
    };
    root.addEventListener('click', (e) => {
      const el = e.target.closest('button');
      if (!el) return;
      const x = el.dataset;
      if ('clip' in x) {
        replay(d.clips[+x.clip]);
        const picker = q('.clip-picker');
        if (picker)
          map.scrollTop += picker.getBoundingClientRect().top - map.getBoundingClientRect().top - 54;
      }
      if ('at' in x) replay(d.stamps[+x.at]);
      if ('label' in x) {
        active = d.labels[+x.label];
        drawMap();
        replay({ ...active, t: active.time, z: null }, false);
      }
      if (!editable) return;
      if ('editClip' in x) edit(true, +x.editClip);
      if ('addClip' in x) edit(true, -1);
      if ('plus' in x) edit(false, -1, +x.plus);
      if ('mod' in x) edit(false, +x.mod);
    });
    if (editable) {
      async function importVideo(f) {
        if (!f) return;
        if (d.files.length && !confirm('更换当前视频并保留文档、标签和分段？')) return;
        status('正在读取视频…');
        const target = d,
          meta = await assets.add(f);
        if (target !== d) return;
        serial++;
        d.files = [meta];
        useVideo(f);
        save();
      }
      root
        .querySelectorAll('[data-pick-video]')
        .forEach((b) => (b.onclick = () => pick('video/*', importVideo)));
      screen.ondragover = (e) => e.preventDefault();
      screen.ondrop = (e) => {
        e.preventDefault();
        importVideo(e.dataTransfer.files[0]);
      };
      q('[data-pick-doc]').onclick = () =>
        pick('.docx', async (f) => {
          const next = split(await read(f));
          if (d.text && !confirm('导入新稿会重新生成分段和标签，是否继续？')) return;
          Object.assign(d, next);
          segment = d.clips[0];
          active = selection = null;
          save();
          refresh();
        });
    }
    return {
      load,
      video,
      problems,
      pause() {
        video.pause();
        stop = null;
      },
    };
  }
  function popup(title, body, remove = false) {
    $dlg.innerHTML =
      '<h2>' +
      esc(title) +
      '</h2><form>' +
      body +
      '<footer>' +
      (remove ? '<button type="button" data-remove>删除</button>' : '') +
      '<button type="button" data-cancel>取消</button><button class="primary">确认</button></footer></form>';
    $dlg.querySelector('[data-cancel]').onclick = () => $dlg.close();
    $dlg.showModal();
    return $dlg.querySelector('form');
  }
  const editor = view($('#studio'), true),
    book = view($('#published'), false);
  const shelf = document.createElement('div');
  shelf.id = 'case-shelf';
  $('#choose').after(shelf);
  const copyLabel = (i) =>
    i < 2
      ? '案例' + (i ? '二' : '一') + ' · ' + cases[i].title
      : '案例 ' + (i + 1) + ' · ' + library[i - 2].title;
  function shelfView() {
    shelf.hidden = mode !== 'read' || !library.length;
    if (shelf.hidden) return;
    $('#choose').hidden = true;
    const index = chosen < 0 ? ci : chosen + 2;
    shelf.innerHTML =
      '<select aria-label="选择案例">' +
      Array.from(
        { length: 2 + library.length },
        (_, i) =>
          '<option value="' +
          i +
          '"' +
          (index === i ? ' selected' : '') +
          '>' +
          esc(copyLabel(i)) +
          '</option>',
      ).join('') +
      '</select>' +
      (admin && chosen >= 0
        ? '<button data-change-case>编辑案例</button><button data-drop-case>移除</button>'
        : '');
    shelf.querySelector('select').onchange = (e) => {
      const id = +e.target.value;
      chosen = id - 2;
      if (id < 2) init(id);
      else showMode('read');
    };
    if (admin && chosen >= 0) {
      shelf.querySelector('[data-change-case]').onclick = () => {
        if ((draft.text || draft.files.length) && !confirm('将当前拆解草稿替换为此案例？')) return;
        draft = clone(library[chosen]);
        save();
        editor.load(draft);
        editingTab = true;
        showMode('master');
      };
      shelf.querySelector('[data-drop-case]').onclick = () => {
        if (!confirm('从本机的葵花宝典移除“' + library[chosen].title + '”？以前导出的文件不受影响。')) return;
        library.splice(chosen, 1);
        outlineUI.save();
        chosen = -1;
        showMode('read');
      };
    }
  }
  function tabs() {
    $('#feedback-tab').setAttribute('aria-pressed', String(!editingTab));
    $('#analysis-tab').setAttribute('aria-pressed', String(editingTab));
    $('#studio-tools').hidden = $('#studio').hidden = !editingTab;

    $('#feedback').hidden = editingTab;
    if (editingTab) {
      practiceUI.closePip();
      $('#practice-video').pause();
    }
    $('#publish-study').hidden = !admin;
    if (!editingTab) editor.pause();
  }
  $('#feedback-tab').onclick = () => {
    editingTab = false;
    tabs();
  };
  $('#analysis-tab').onclick = () => {
    editingTab = true;
    tabs();
  };
  $('#fresh-study').onclick = () => {
    if ((draft.text || draft.files.length) && !confirm('新建后会清空本机的拆解草稿，已收录案例不受影响。'))
      return;
    draft = clean();
    editor.load(draft);
    save();
  };
  $('#publish-study').onclick = () => {
    if (!admin) return;
    if (!draft.text || !draft.files.length || !Number.isFinite(editor.video.duration))
      return alert('请先导入文档及可以播放的视频。');
    if (!draft.clips.length) return alert('请至少添加一个可回放分段。');
    if (
      draft.clips.some(
        (c) =>
          c.t >= editor.video.duration || (c.z != null && (c.z <= c.t || c.z > editor.video.duration + 0.06)),
      )
    )
      return alert('存在超出视频或结束早于开始的分段，请先调整。');
    const replace = library.findIndex((c) => c.id === draft.id),
      warnings = editor.problems();
    const form = popup(
      '收录到葵花宝典',
      '<label>案例名称<input required name="title" maxlength="70"></label>' +
        (replace >= 0
          ? '<label>保存方式<select name="how"><option value="copy">新增为独立案例</option><option value="update">更新已有案例</option></select></label>'
          : '') +
        '<p>' +
        draft.clips.length +
        ' 个分段，' +
        draft.labels.length +
        ' 个标签</p>' +
        warnings.map((w) => '<small>' + esc(w) + '</small><br>').join('') +
        '<p>收录后可在葵花宝典复核。点击右上角「导出 HTML」生成包含视频的新版文件。</p>',
    );
    form.elements.title.value = draft.title;
    form.onsubmit = (e) => {
      e.preventDefault();
      if (!admin || !form.elements.title.value.trim()) return;
      draft.title = form.elements.title.value.trim();
      if (replace >= 0 && form.elements.how.value === 'update') {
        if (!confirm('确认更新此案例？')) return;
        chosen = replace;
        library[replace] = clone(draft);
      } else {
        draft.id = crypto.randomUUID();
        chosen = library.push(clone(draft)) - 1;
      }
      save();
      outlineUI.save();
      $dlg.close();
      showMode('read');
    };
  };
  editor.load(draft);
  function route() {
    $('#master').hidden = mode !== 'master';
    $('#published').hidden = mode !== 'read' || chosen < 0;
    shelfView();
    tabs();
    if (mode !== 'master') editor.pause();
    else masterUI.tree();
    if (!$('#published').hidden) {
      v.pause();
      $('#cases').hidden = true;
      book.load(library[chosen]);
    } else book.pause();
  }
  return { route, split };
})();
