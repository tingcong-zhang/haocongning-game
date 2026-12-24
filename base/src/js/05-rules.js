const outlineUI = (() => {
  const pristine = '<!doctype html>\n' + document.documentElement.outerHTML;
  const seed = JSON.parse($('#outline-data').textContent);
  const key = 'annotation-outline-v1:' + location.pathname + ':' + seed.version;
  const map = $('#outline-map'),
    page = $('#lesson'),
    status = $('#save-note');
  const uid = () => 'u' + crypto.getRandomValues(new Uint32Array(3)).join('');
  let doc = seed.doc || initialOutline(),
    editing = false,
    folded = new Set(),
    saved = true;
  let reading = false,
    ruleSelection,
    practiceSelection,
    ruleFolds,
    practiceFolds = new Set();

  // 只有练习页允许把目录缩成窄条。规则页的“全部收起”只折叠目录分组。
  let practiceCollapsed = false;
  function setCollapsed(collapsed) {
    if (mode === 'arena') practiceCollapsed = collapsed;
    collapsed = mode === 'arena' && practiceCollapsed;
    page.hidden = collapsed;
    $('#outline').classList.toggle('collapsed', collapsed);
  }
  try {
    const oldKey =
      'annotation-outline-v1:' +
      location.pathname.replace(/[^/]+$/, encodeURIComponent('标注拆解-书写架构可编辑版.html')) +
      ':1';
    const last = JSON.parse(
      localStorage.getItem(key) || (seed.version === '1' ? localStorage.getItem(oldKey) : null),
    );
    if (last?.groups?.length) {
      doc = last;
      status.textContent = '已恢复本机草稿';
    }
  } catch {
    status.textContent = '请导出文件保存';
  }
  function save() {
    try {
      localStorage.setItem(key, JSON.stringify(doc));
      saved = !assets.temporary();
      status.textContent = saved ? '已保存到本机' : '请导出以保留附件';
    } catch {
      saved = false;
      status.textContent = '本机存储不可用，请导出';
    }
  }
  window.addEventListener('beforeunload', (e) => {
    if (!saved || busy) {
      e.preventDefault();
      e.returnValue = true;
    }
  });
  const assets = assetLibrary(seed.assets || {}, uid);
  let busy = 0;
  function lock(delta) {
    busy += delta;
    $('#export-outline').disabled = busy > 0;
  }
  async function download() {
    if (busy) return;
    lock(1);
    try {
      const copy = JSON.parse(JSON.stringify(doc)),
        files = {};
      async function collect(nodes) {
        for (const n of nodes) {
          for (const f of n.files || []) {
            if (files[f.id]) continue;
            const blob = await assets.get(f);
            if (!blob) throw new Error('找不到附件“' + f.name + '”，请重新添加或移除该附件。');
            files[f.id] = await read64(blob);
          }
          if (n.children) await collect(n.children);
        }
      }
      await collect([...copy.groups, ...(copy.library || [])]);
      const data = JSON.stringify({ version: uid(), doc: copy, assets: files }).replace(/</g, '\\u003c');
      const html = pristine.replace(
        /(<script id="outline-data" type="application\/json">)[\s\S]*?(<\/script>)/,
        (_, a, b) => a + data + b,
      );
      const url = URL.createObjectURL(new Blob([html], { type: 'text/html;charset=utf-8' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = '豪聪宁小游戏-1.0-' + new Date().toISOString().slice(0, 10) + '.html';
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      status.textContent = '已生成 HTML 副本';
      saved = true;
    } catch (e) {
      alert('未能导出。' + e.message);
    } finally {
      lock(-1);
    }
  }
  const paths = {
    add: 'M12 5v14M5 12h14',
    down: 'm6 9 6 6 6-6',
    edit: 'm15 5 4 4M4 20l4-1L20 7a2.8 2.8 0 0 0-4-4L4 15z',
    out: 'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
    right: 'm9 6 6 6-6 6',
    warn: 'M12 3 2 20h20L12 3Zm0 6v4m0 3v.3',
    check: 'm4 12 5 5L20 6',
    book: 'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5Q17 3 12 6v14',
    info: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM12 11v5m0-9v.3',
  };
  const icon = (name) =>
    '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="' +
    paths[name] +
    '"/></svg>';
  const command = (op, id, html, cls = '', hint = '') =>
    '<button class="' +
    cls +
    '" data-task="' +
    op +
    '" data-id="' +
    id +
    '"' +
    (hint
      ? ' title="' +
        esc(hint).replace(/"/g, '&quot;') +
        '" aria-label="' +
        esc(hint).replace(/"/g, '&quot;') +
        '"'
      : '') +
    '>' +
    html +
    '</button>';
  const label = (n) => esc(n.name.trim() || '未命名');
  const selected = (n) => (n.id === doc.selected ? ' current' : '');
  const pick = (n, cls = '', html = label(n)) => command('pick', n.id, html, cls + selected(n));
  const plus = (n, title = '添加字段', full = false) =>
    command('add', n.id, icon('add') + (full ? title : ''), 'o-add', title);
  function path(id, list = doc.groups) {
    for (const n of list) {
      if (n.id === id) return [n];
      if (n.children) {
        const p = path(id, n.children);
        if (p) return [n, ...p];
      }
    }
  }
  const current = () => path(doc.selected) || [doc.groups[0]];
  function row(n) {
    return (
      '<div class="o-fields">' +
      n.children.map((c) => (c.children ? '' : pick(c, 'o-field'))).join('') +
      plus(n) +
      '</div>'
    );
  }
  function drawMap() {
    const y = map.scrollTop;
    map.innerHTML = doc.groups
      .map((n, i) => {
        const closed = folded.has(n.id),
          active = current()[0] === n;
        const head = pick(
          n,
          'o-title',
          '<span class="o-num">' +
            String(i + 1).padStart(2, '0') +
            '</span><b>' +
            label(n) +
            '</b><small>' +
            esc(n.heading || '') +
            '</small>',
        );
        let body = '';
        if (!closed) {
          const nested = n.children.filter((c) => c.children);
          if (n.kind !== 'sequence' && n.kind !== 'overlays') body += row(n);
          for (const c of nested) {
            if (c.kind === 'shot')
              body +=
                '<div class="o-shot">' +
                pick(c, 'o-shot-name') +
                command('duplicate', c.id, icon('add') + '添加分镜', 'o-more') +
                '</div>' +
                row(c);
            else
              body +=
                '<div class="o-branch">' +
                pick(c, 'o-field') +
                plus(c, '添加元素') +
                c.children.map((sub) => pick(sub, 'o-field sub')).join('') +
                '</div>';
          }
        }
        return (
          '<section class="o-section' +
          (active ? ' active' : '') +
          '"><div class="o-head">' +
          head +
          (n.kind === 'sequence' ? plus(n, '添加字段') : n.kind === 'overlays' ? plus(n, '添加分类') : '') +
          command('fold', n.id, icon('down'), 'o-fold' + (closed ? ' shut' : ''), closed ? '展开' : '收起') +
          '</div>' +
          (closed ? '' : '<div class="o-body">' + body + '</div>') +
          '</section>'
        );
      })
      .join('');
    map
      .querySelectorAll('.o-fold')
      .forEach((b) => b.setAttribute('aria-expanded', !folded.has(b.dataset.id)));
    map.querySelector('.current')?.setAttribute('aria-current', 'true');
    if (mode === 'arena' || !admin)
      map.querySelectorAll('.o-add,[data-task="duplicate"]').forEach((b) => b.remove());
    if (mode === 'arena') reviewUI.badges();
    map.scrollTop = y;

    $('#fold-all').textContent = page.hidden || folded.size ? '全部展开' : '全部收起';
    $('#global-errors').hidden = mode === 'arena' || !admin;
  }
  function reveal() {
    const el = map.querySelector('.current');
    if (!el) return;
    const box = map.getBoundingClientRect(),
      pos = el.getBoundingClientRect();
    if (pos.top < box.top) map.scrollTop += pos.top - box.top - 10;
    if (pos.bottom > box.bottom) map.scrollTop += pos.bottom - box.bottom + 10;
  }
  const fields = [
    ['intro', '基本介绍', 'info'],
    ['lesson', '知识讲解', 'book'],
    ['example', '书写示例', ''],
  ];
  function errors(n) {
    n.errors ??= n.error ? [n.error] : [];
    const points = n.errors
      .map(
        (v, i) =>
          '<div class="err-item"><span class="err-count">' +
          (i + 1) +
          '</span>' +
          (editing
            ? '<textarea rows="2" aria-label="错误点 ' +
              (i + 1) +
              '" data-error="' +
              i +
              '" placeholder="填写错误点及正确写法"></textarea>' +
              command('del-error', n.id, '移除', 'err-remove', '移除第 ' + (i + 1) + ' 条错误点')
            : '<p>' + (esc(v) || '待补充') + '</p>') +
          '</div>',
      )
      .join('');
    return (
      '<section class="o-error"><h3>' +
      icon('warn') +
      '错误点' +
      command('add-error', n.id, icon('add') + '添加错误点', 'o-more') +
      '</h3>' +
      (points || '<p class="empty-errors">暂无错误点</p>') +
      '</section>'
    );
  }
  function fileList(n) {
    return (
      '<div class="file-list">' +
      (n.files || [])
        .map(
          (f, i) =>
            '<div class="file-card" data-file="' +
            i +
            '"><div class="file-preview"></div><div class="file-meta"><span>' +
            esc(f.name) +
            ' <small>' +
            fileSize(f.size) +
            '</small></span>' +
            command('file-get', n.id, '下载', 'o-more') +
            (editing ? command('file-del', n.id, '移除', 'err-remove') : '') +
            '</div></div>',
        )
        .join('') +
      '</div>'
    );
  }
  function gallery() {
    return (
      '<div class="o-gallery">' +
      [2, 4, 7]
        .map(
          (i, j) =>
            '<button data-go="sizes" aria-haspopup="dialog" title="查看九档景别图解"><img alt="" src="' +
            refs[i] +
            '"><span>' +
            ['全景', '中景', '特写'][j] +
            '</span></button>',
        )
        .join('') +
      '</div>'
    );
  }
  function drawPage() {
    const nodes = current(),
      n = nodes.at(-1),
      parent = nodes.at(-2),
      siblings = parent ? parent.children : doc.groups,
      pos = siblings.indexOf(n);
    const trail = nodes
      .slice(0, -1)
      .map((a) => pick(a))
      .join(icon('right'));
    const input = (k, title) =>
      '<input aria-label="' +
      title +
      '" data-key="' +
      k +
      '" placeholder="' +
      title +
      '" autocomplete="off">';
    const heading =
      '<div class="o-top"><div class="o-caption">' +
      (trail ? '<div class="o-path">' + trail + '</div>' : '') +
      (editing ? input('name', '名称') : '<h2>' + label(n) + '</h2>') +
      (!parent ? (editing ? input('heading', '英文标题') : '<p>' + esc(n.heading || '') + '</p>') : '') +
      '</div>' +
      command(
        'edit',
        n.id,
        icon(editing ? 'check' : 'edit') + (editing ? '完成' : '编辑'),
        'o-edit' + (editing ? ' blue' : ''),
      ) +
      '</div>';
    const sections = fields
      .map(([key, title, symbol]) => {
        const content = editing
          ? '<textarea rows="2" aria-label="' +
            title +
            '" data-key="' +
            key +
            '" placeholder="填写' +
            title +
            '"></textarea>'
          : '<p>' + (esc(n[key]) || '<span class="o-empty">点击编辑补充内容</span>') + '</p>';
        return (
          '<section class="o-' +
          key +
          '"><h3>' +
          (symbol ? icon(symbol) : '') +
          title +
          (key === 'lesson'
            ? '<span class="lesson-actions">' +
              (n.kind === 'size'
                ? '<button class="o-more" data-go="sizes" aria-haspopup="dialog">九档景别图解' +
                  icon('right') +
                  '</button>'
                : '') +
              command('attach', n.id, icon('add') + '添加附件', 'o-more', '添加附件') +
              '</span>'
            : '') +
          '</h3>' +
          content +
          (key === 'lesson' && n.kind === 'size' && !editing ? gallery() : '') +
          (key === 'lesson' ? fileList(n) : '') +
          '</section>'
        );
      })
      .join('');
    page.innerHTML =
      command('back', '', '↑ 返回书写架构').replace('<button ', '<button id="map-back" ') +
      heading +
      sections +
      errors(n) +
      (editing
        ? '<div class="o-manage">' +
          (pos > 0 ? command('up', n.id, '前移') : '') +
          (pos < siblings.length - 1 ? command('down', n.id, '后移') : '') +
          (siblings.length > 1 || (parent && n.kind !== 'shot')
            ? command('remove', n.id, '删除此项', 'o-remove')
            : '') +
          '</div>'
        : '');
    for (const e of page.querySelectorAll('[data-key]')) {
      e.value = n[e.dataset.key] || '';
      grow(e);
    }
    for (const e of page.querySelectorAll('[data-error]')) {
      e.value = n.errors[e.dataset.error];
      grow(e);
    }
    page
      .querySelectorAll('[data-file]')
      .forEach((el) => assets.preview(n.files[+el.dataset.file], el.firstChild));
    if (mode === 'arena' || !admin)
      page
        .querySelectorAll('.o-edit,[data-task="attach"],[data-task="add-error"]')
        .forEach((b) => b.remove());
    if (mode === 'arena') reviewUI.details(n);
    page.scrollTop = 0;
  }
  function grow(e) {
    if (e.tagName === 'TEXTAREA') {
      e.style.height = 'auto';
      e.style.height = Math.max(72, e.scrollHeight + 3) + 'px';
    }
  }
  page.addEventListener('input', (e) => {
    if (e.target.hasAttribute('data-error')) {
      current().at(-1).errors[+e.target.dataset.error] = e.target.value;
      grow(e.target);
      save();
      return;
    }
    const k = e.target.dataset.key;
    if (!k) return;
    current().at(-1)[k] = e.target.value;
    grow(e.target);
    if (k === 'name' || k === 'heading') drawMap();
    save();
  });
  function select(n, edit = false) {
    doc.selected = n.id;
    editing = edit;
    if (page.hidden) expandAll();
    folded.delete(current()[0].id);
    drawMap();
    drawPage();
    reveal();
    if (!reading && admin) save();
    if (matchMedia('(max-width:760px)').matches) page.scrollIntoView({ block: 'start' });
    if (edit) {
      const field = page.querySelector('input');
      field.focus({ preventScroll: true });
      field.select();
    }
  }
  async function run(op, id, el) {
    if ((mode === 'arena' || !admin) && !['file-get', 'back', 'all', 'fold', 'pick'].includes(op)) return;
    if (op === 'download') return download();
    if (op === 'back') return $('#outline-left').scrollIntoView();
    if (op === 'all') {
      const hide = !page.hidden && !folded.size;
      setCollapsed(hide);
      folded = new Set(hide ? doc.groups.map((g) => g.id) : []);
      drawMap();
      return;
    }
    if (op === 'group') {
      const group = { id: uid(), name: '新板块', heading: '', children: [] };
      doc.groups.push(group);
      return select(group, true);
    }
    const nodes = path(id),
      n = nodes.at(-1),
      parent = nodes.at(-2),
      siblings = parent ? parent.children : doc.groups,
      i = siblings.indexOf(n);
    if (op === 'add-error' || op === 'del-error') {
      if (op === 'add-error') {
        n.errors.push('');
        editing = true;
      } else {
        const idx = +el.parentElement.querySelector('textarea').dataset.error;
        if (n.errors[idx] && !confirm('移除第 ' + (idx + 1) + ' 条错误点？')) return;
        n.errors.splice(idx, 1);
      }
      save();
      drawPage();
      const last = [...page.querySelectorAll('[data-error]')].at(-1);
      if (op === 'add-error') last.focus({ preventScroll: true });
      (last || page.querySelector('.o-error')).scrollIntoView({ block: 'nearest' });
      return;
    }
    if (op === 'attach') {
      const picker = document.createElement('input');
      picker.type = 'file';
      picker.multiple = true;
      picker.onchange = async () => {
        lock(1);
        status.textContent = '正在添加附件…';
        try {
          for (const file of picker.files) {
            const f = await assets.add(file);
            (n.files ??= []).push(f);
            save();
          }
          if (current().at(-1) === n) {
            const list = page.querySelector('.file-list');
            list.outerHTML = fileList(n);
            page
              .querySelectorAll('[data-file]')
              .forEach((box) => assets.preview(n.files[+box.dataset.file], box.firstChild));
            page.querySelector('.file-list').scrollIntoView({ block: 'nearest' });
          }
        } catch (err) {
          alert('附件添加失败。' + err.message);
        } finally {
          lock(-1);
        }
      };
      picker.click();
      return;
    }
    if (op === 'file-del' || op === 'file-get') {
      const idx = +el.closest('[data-file]').dataset.file,
        f = n.files[idx];
      if (op === 'file-get') return assets.download(f);
      if (confirm('移除附件“' + f.name + '”？')) {
        const y = page.scrollTop;
        n.files.splice(idx, 1);
        save();
        drawPage();
        page.scrollTop = y;
      }
      return;
    }
    if (op === 'fold') {
      if (folded.has(id)) folded.delete(id);
      else folded.add(id);
      drawMap();
      return;
    }
    if (op === 'pick') return select(n);
    if (op === 'edit') return select(n, !editing);
    if (op === 'add') {
      const dest = n.kind === 'sequence' ? n.children.at(-1) : n;
      const sub = { id: uid(), name: n.kind === 'category' ? '新元素' : '新字段' };
      if (n.kind === 'overlays') Object.assign(sub, { name: '新分类', kind: 'category', children: [] });
      dest.children.push(sub);
      return select(sub, true);
    }
    if (op === 'duplicate') {
      const copy = JSON.parse(JSON.stringify(n));
      copy.id = uid();
      let j = siblings.length + 1;
      while (siblings.some((x) => x.name === '分镜 ' + j)) j++;
      copy.name = '分镜 ' + j;
      copy.children.forEach((x) => (x.id = uid()));
      siblings.push(copy);
      return select(copy, true);
    }
    if (op === 'up' || op === 'down') {
      siblings.splice(i, 1);
      siblings.splice(i + (op === 'up' ? -1 : 1), 0, n);
      return select(n, true);
    }
    if (
      op === 'remove' &&
      confirm('删除“' + n.name + '”' + (n.children?.length ? '及所有下级内容' : '') + '？此操作无法撤销。')
    ) {
      siblings.splice(i, 1);
      return select(parent || siblings[0]);
    }
  }
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-task]');
    if (b) run(b.dataset.task, b.dataset.id, b);
  });
  $('#export-outline').innerHTML = icon('out') + '导出 HTML';
  $('#add-group').innerHTML = icon('add') + '添加板块';
  function open() {
    if (mode === 'arena' && !reading) {
      reading = true;
      ruleSelection = doc.selected;
      ruleFolds = folded;
      folded = practiceFolds;
      doc.selected = practiceSelection && path(practiceSelection) ? practiceSelection : doc.groups[0].id;
      map.scrollTop = 0;
    } else if (mode !== 'arena' && reading) {
      reading = false;
      practiceSelection = doc.selected;
      practiceFolds = folded;
      doc.selected = ruleSelection;
      folded = ruleFolds;
    }
    if (mode === 'read' || mode === 'master') return;

    setCollapsed(practiceCollapsed);
    editing = false;
    drawMap();
    drawPage();
    reveal();
  }
  function expandAll() {
    setCollapsed(false);
    folded = new Set();
  }
  /* ── 全局错误点：所有板块共用的一份，写入规则 ── */
  function globalErrors() {
    if (!Array.isArray(doc.globalErrors)) doc.globalErrors = [];
    return doc.globalErrors;
  }
  $('#global-errors').onclick = () => {
    if (!admin) return;
    const dlg = $('#global-dialog');
    const list = globalErrors();
    dlg.innerHTML =
      '<div class="gd-head"><h2>全局错误点</h2><button type="button" aria-label="关闭">×</button></div>' +
      '<p class="gd-tip">这里维护的错误点，会在任意板块的批注弹窗里作为可选项出现；保存后写入规则文件。</p>' +
      '<div id="gd-list"></div>' +
      '<button type="button" class="m-button" id="gd-add">＋ 新增错误点</button>' +
      '<footer><button type="button" id="gd-cancel">取消</button><button type="button" class="primary" id="gd-save">保存</button></footer>';
    const box = dlg.querySelector('#gd-list');
    const draw = () => {
      box.innerHTML = list.length
        ? list
            .map(
              (s, i) =>
                '<div class="gd-row"><textarea data-g="' +
                i +
                '" rows="2" placeholder="填写这类错误的具体表现（例如：把拍摄地点当作用途）">' +
                esc(s) +
                '</textarea><button type="button" class="gd-del" data-del="' +
                i +
                '">删除</button></div>',
            )
            .join('')
        : '<p class="gd-tip">还没有全局错误点，点下面的按钮新增。</p>';
      box.querySelectorAll('[data-del]').forEach(
        (b) =>
          (b.onclick = () => {
            list.splice(+b.dataset.del, 1);
            draw();
          }),
      );
    };
    draw();
    dlg.querySelector('.gd-head button').onclick = () => dlg.close();
    dlg.querySelector('#gd-cancel').onclick = () => dlg.close();
    dlg.querySelector('#gd-add').onclick = () => {
      list.push('');
      draw();
      box.querySelector('[data-g="' + (list.length - 1) + '"]')?.focus();
    };
    dlg.querySelector('#gd-save').onclick = () => {
      box.querySelectorAll('[data-g]').forEach((t) => {
        list[+t.dataset.g] = t.value;
      });
      doc.globalErrors = list.filter((s) => s && s.trim());
      save();
      dlg.close();
    };
    dlg.showModal();
  };
  return {
    save,
    headings() {
      return doc.groups.map((n) => n.heading?.trim() || '# ' + n.name);
    },
    labels(i) {
      doc.caseNames ??= {};
      return (doc.caseNames[i] ??= {});
    },
    open,
    assets,
    library: () => (doc.library ??= []),
    groups: () => doc.groups,
    focusTag(id) {
      const p = path(id);
      if (p) {
        select(p.at(-1));
        reveal();
      }
    },
    current,
    drawMap,
    globalErrors,
  };
})();
