function caseLabel(key, original) {
  return outlineUI.labels(ci)[key]?.trim() || original;
}
function setupNames() {
  const toggle = $('#rename-case');
  directory.classList.remove('renaming');
  toggle.hidden = !admin;
  document.onselectionchange = null;
  const controls = outlineUI.labels(ci);
  const extra = (controls.extra ??= []),
    hidden = (controls.hidden ??= {});
  const raw = pane.querySelector('.raw');
  let creating = null;
  document.onselectionchange = () => {
    if (!creating || mode !== 'read') return;
    const s = getSelection();
    if (!s.rangeCount || s.isCollapsed) return;
    const r = s.getRangeAt(0);
    if (!raw.contains(r.startContainer) || !raw.contains(r.endContainer)) return;
    const before = document.createRange();
    before.selectNodeContents(raw);
    before.setEnd(r.startContainer, r.startOffset);
    const a = before.toString().length,
      b = a + r.toString().length;
    if (!r.toString().trim()) return;
    creating.range = [a, b];
    creating.preview.textContent = r.toString();
    creating.submit.disabled = false;
  };
  function cancel() {
    creating?.form.remove();
    creating = null;
    document.body.classList.remove('picking-text');
    $('#pick-message')?.remove();
  }
  function addField(box, group) {
    cancel();
    resetFocus();
    g = -1;
    const form = document.createElement('form');
    form.className = 'add-entry';
    form.innerHTML =
      '<input required aria-label="新词条名称" placeholder="输入新词条名称"><div>在右侧原文中拖选要高亮的文字</div><blockquote>尚未选择原文</blockquote><button type="submit" disabled>保存词条</button><button type="button">取消</button>';
    const input = form.querySelector('input');
    creating = { form, preview: form.querySelector('blockquote'), submit: form.querySelector('button') };
    document.body.classList.add('picking-text');
    const msg = document.createElement('div');
    msg.id = 'pick-message';
    msg.textContent = '在下方拖选原文，可重新选择。';
    const back = document.createElement('button');
    back.textContent = '返回词条';
    back.onclick = () => form.scrollIntoView({ block: 'center' });
    msg.append(back);
    pane.querySelector('.hrow').after(msg);
    form.lastChild.onclick = cancel;
    form.onsubmit = (e) => {
      e.preventDefault();
      if (!creating?.range || !input.value.trim()) {
        input.focus();
        return;
      }
      const field = { group, name: input.value.trim(), range: creating.range, id: crypto.randomUUID() };
      extra.push(field);
      cancel();
      getSelection().removeAllRanges();
      outlineUI.save();
      custom(field);
      toggle.click();
      highlight(field);
    };
    box.querySelector('.new-entry').after(form);
    input.focus();
    form.scrollIntoView({ block: 'nearest' });
  }
  function highlight(field) {
    resetFocus();
    g = -1;
    beat = -1;
    expandRow(field.group, true);
    const b = document.getElementById('custom-' + field.id);
    b.classList.add('active');
    b.setAttribute('aria-pressed', 'true');
    paintField([field.range]);
    placeRow(field.group);
  }
  function custom(field) {
    const body = $('#body' + field.group),
      b = document.createElement('button');
    b.id = 'custom-' + field.id;
    b.textContent = field.name;
    b.onclick = () => highlight(field);
    body.querySelector('.units').append(b);
    bind(body.querySelector('.name-list'), 'added:' + field.id, b, field.name, field.name, field);
  }
  function bind(box, key, el, original = el.textContent, heading = original, field = null) {
    const label = document.createElement('label'),
      title = document.createElement('span');
    const input = document.createElement('input'),
      reset = document.createElement('button');
    title.textContent = heading;
    input.placeholder = original;
    input.value = caseLabel(key, original);
    input.setAttribute('aria-label', heading);
    input.autocomplete = 'off';
    reset.type = 'button';
    reset.textContent = '还原';
    reset.title = '恢复原名称';
    label.append(title, input, reset);
    box.append(label);
    if (field || /^\d+:/.test(key)) {
      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'delete-entry';
      del.textContent = '删除';
      del.setAttribute('aria-label', '删除' + heading);
      label.append(del);
      const unit = el.closest('.chunk') || el;
      del.onclick = () => {
        if (!confirm('删除词条“' + input.value + '”？人工标注原文保持不变。')) return;
        resetFocus();
        g = -1;
        if (field) {
          extra.splice(extra.indexOf(field), 1);
          delete controls[key];
          unit.remove();
        } else {
          hidden[key] = true;
          unit.hidden = true;
        }
        label.remove();
        outlineUI.save();
      };
      if (hidden[key]) {
        unit.hidden = true;
        label.remove();
      }
    }
    function refresh() {
      if (el) el.textContent = caseLabel(key, original);
      reset.disabled = !controls[key];
    }
    function commit() {
      if (!input.value.trim() || input.value.trim() === original) delete controls[key];
      else controls[key] = input.value.trim();
      refresh();
      outlineUI.save();
    }
    input.oninput = commit;
    input.onblur = () => (input.value = caseLabel(key, original));
    reset.onclick = () => {
      input.value = original;
      commit();
      input.focus();
      input.select();
    };
    input.onkeydown = (e) => {
      if (e.key === 'Enter' && !e.isComposing) input.blur();
    };
    refresh();
  }
  parts.forEach((part, i) => {
    const body = $('#body' + i),
      box = document.createElement('div');
    box.className = 'name-list';
    const add = document.createElement('button');
    add.className = 'new-entry';
    add.textContent = '＋ 添加词条';
    add.onclick = () => addField(box, i);
    box.append(add);
    body.querySelectorAll('.units [data-go^="open:"]').forEach((el) => bind(box, el.dataset.go.slice(5), el));
    if (i === 4) {
      const details = document.createElement('details');
      details.innerHTML = '<summary>分段和动作名称</summary>';
      box.append(details);
      c.names.forEach((name, j) => {
        bind(
          details,
          'clip:' + j,
          $('#cuts').children[j].childNodes[1],
          name,
          times(c.marks[j], c.marks[j + 1]) + ' · ' + name,
        );
        c.shots[j].beats.forEach(([a, b, t], h) =>
          bind(details, 'beat:' + j + ':' + h, null, t, times(a, b) + ' · ' + t),
        );
      });
    }
    body.append(box);
    if (!admin) box.remove();
  });
  if (!admin) {
    extra.forEach((field) => {
      const b = document.createElement('button');
      b.id = 'custom-' + field.id;
      b.textContent = caseLabel('added:' + field.id, field.name);
      b.onclick = () => highlight(field);
      $('#body' + field.group + ' .units').append(b);
    });
    return;
  }
  extra.forEach(custom);
  toggle.onclick = () => {
    cancel();
    const active = directory.classList.toggle('renaming');
    toggle.textContent = active ? '完成' : '编辑名称';
    toggle.setAttribute('aria-pressed', String(active));
    if (active) {
      v.pause();
      stopAt = null;
      if (!directory.querySelector('.fold-body:not([hidden])')) expandRow(0, true);
      const row = g >= 0 ? g : parts.findLastIndex((_, i) => !$('#body' + i).hidden);
      placeRow(row);
    } else {
      if (g >= 0) {
        directory.querySelector('.field-tools')?.remove();
        $('#body' + g + ' .units').insertAdjacentHTML('afterend', fieldTools());
        placeRow(g);
      }
    }
  };
}
