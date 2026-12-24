const fileSize = (bytes) =>
  bytes >= 1048576 ? (bytes / 1048576).toFixed(1) + ' MB' : Math.ceil(bytes / 1024) + ' KB';
function read64(blob) {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onerror = () => rej(r.error);
    r.onload = () => res(r.result.split(',')[1]);
    r.readAsDataURL(blob);
  });
}
function assetLibrary(embedded, uid) {
  let dbPromise;
  const memory = new Map();
  function database() {
    return (dbPromise ??= new Promise((resolve, reject) => {
      const req = indexedDB.open('annotation-training-files', 1);
      req.onupgradeneeded = () => req.result.createObjectStore('blobs');
      req.onsuccess = () => resolve(req.result);
      req.onblocked = req.onerror = () => reject(new Error('浏览器存储不可用'));
    }));
  }
  async function request(key, blob) {
    const db = await database();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('blobs', blob ? 'readwrite' : 'readonly'),
        s = tx.objectStore('blobs');
      const req = blob ? s.put(blob, key) : s.get(key);
      tx.oncomplete = () => resolve(req.result);
      tx.onabort = tx.onerror = () => reject(new Error('附件保存失败'));
    });
  }
  async function add(file) {
    const f = { id: uid(), name: file.name, type: file.type, size: file.size };
    const blob = new Blob([await file.arrayBuffer()], { type: file.type });
    try {
      await request(f.id, blob);
    } catch {
      try {
        localStorage.setItem('attachment:' + f.id, await read64(blob));
      } catch {
        memory.set(f.id, blob);
        alert('浏览器无法长期保存该附件。请在离开本页前导出 HTML，以保留附件。');
      }
    }
    return f;
  }
  async function get(f) {
    if (memory.has(f.id)) return memory.get(f.id);
    let data = embedded[f.id];
    if (data == null) {
      try {
        const blob = await request(f.id);
        if (blob) return blob;
      } catch {}
      try {
        data = localStorage.getItem('attachment:' + f.id);
      } catch {}
    }
    if (data == null) return;
    const bytes = Uint8Array.fromBase64
      ? Uint8Array.fromBase64(data)
      : Uint8Array.from(atob(data), (ch) => ch.charCodeAt(0));
    return new Blob([bytes], { type: f.type });
  }
  async function download(f) {
    const b = await get(f);
    if (!b) return alert('附件未找到，请重新添加。');
    const a = document.createElement('a');
    a.download = f.name;
    a.href = URL.createObjectURL(new Blob([b], { type: 'application/octet-stream' }));
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  }
  async function preview(f, box) {
    try {
      const b = await get(f);
      if (!box.isConnected) return;
      if (!b) {
        box.textContent = '本机未找到此附件，请移除后重新添加。';
        return;
      }
      const ext = f.name.split('.').pop().toLowerCase();
      if (/^(png|jpe?g|gif|webp|bmp|avif|svg|jfif)$/.test(ext) || /^image\//.test(f.type)) {
        const img = new Image();
        img.alt = f.name;
        img.src =
          'data:' + (f.type.startsWith('image/') ? f.type : 'image/' + ext) + ';base64,' + (await read64(b));
        const button = document.createElement('button');
        button.title = '放大图片';
        button.append(img);
        button.onclick = () => {
          $('#popTitle').textContent = f.name;
          const large = img.cloneNode();
          large.className = 'full-attachment';
          $('#popBody').replaceChildren(large);
          pop.showModal();
        };
        img.onerror = () => (box.textContent = '无法预览图片，可下载原文件查看。');
        box.append(button);
      } else if (['xlsx', 'csv', 'tsv'].includes(ext)) {
        box.textContent = '正在读取表格…';
        const data = ext === 'xlsx' ? await workbookPreview(b) : await csvPreview(b, ext);
        if (!data.rows.length) throw Error();
        box.innerHTML =
          '<div class="sheet-scroll"><table>' +
          data.rows
            .map(
              (row, i) =>
                '<tr>' +
                Array.from(row, (v) => {
                  const tag = i ? 'td' : 'th';
                  return '<' + tag + '>' + esc(String(v ?? '').slice(0, 500)) + '</' + tag + '>';
                }).join('') +
                '</tr>',
            )
            .join('') +
          '</table></div><small>' +
          esc(data.name) +
          '预览 · 最多 12 行、12 列，完整内容请下载</small>';
      }
    } catch {
      box.textContent = '此文件暂不支持预览，可下载原文件查看。';
    }
  }
  return { add, get, preview, download, temporary: () => memory.size > 0 };
}
async function csvPreview(blob, ext) {
  const data = await blob.slice(0, 524288).arrayBuffer();
  let text = new TextDecoder().decode(data);
  if (text.includes('\ufffd')) text = new TextDecoder('gb18030').decode(data);
  const sep = ext === 'tsv' ? '\t' : ',',
    rows = [];
  let row = [],
    value = '',
    quoted = false;
  for (let i = 0; i <= text.length && rows.length < 12; i++) {
    const ch = text[i] ?? '\n';
    if (ch === '"') {
      if (quoted && text[i + 1] === '"') {
        value += '"';
        i++;
      } else quoted = !quoted;
    } else if (!quoted && (ch === sep || ch === '\n' || ch === '\r')) {
      if (row.length < 12) row.push(value);
      value = '';
      if (ch !== sep) {
        if (row.some(Boolean)) rows.push(row);
        row = [];
        if (ch === '\r' && text[i + 1] === '\n') i++;
      }
    } else value += ch;
  }
  return { rows, name: '表格' };
}
// Read the first worksheet only. Keep the original file intact for download.
async function workbookPreview(blob) {
  if (blob.size > 40 * 1024 * 1024) throw Error();
  const buf = await blob.arrayBuffer(),
    v = new DataView(buf),
    utf = new TextDecoder();
  const u16 = (i) => v.getUint16(i, true),
    u32 = (i) => v.getUint32(i, true);
  let end = buf.byteLength - 22;
  while (end >= 0 && end > buf.byteLength - 66000 && u32(end) !== 0x06054b50) end--;
  if (end < 0 || u32(end) !== 0x06054b50) throw Error();
  const entries = new Map();
  let pos = u32(end + 16);
  for (let i = 0; i < u16(end + 10) && i < 5000; i++) {
    if (u32(pos) !== 0x02014b50) throw Error();
    const len = u16(pos + 28),
      path = utf.decode(new Uint8Array(buf, pos + 46, len));
    entries.set(path, { off: u32(pos + 42), size: u32(pos + 20), method: u16(pos + 10), raw: u32(pos + 24) });
    pos += 46 + len + u16(pos + 30) + u16(pos + 32);
  }
  async function xml(name) {
    const obj = entries.get(name);
    if (!obj || obj.raw > 8 * 1024 * 1024) throw Error();
    const { off, method, size } = obj,
      start = off + 30 + u16(off + 26) + u16(off + 28);
    let body = blob.slice(start, start + size);
    if (method === 8) {
      const stream = body.stream().pipeThrough(new DecompressionStream('deflate-raw'));
      const chunks = [];
      let bytes = 0;
      for await (const block of stream) {
        bytes += block.length;
        if (bytes > 8388608) throw Error();
        chunks.push(block);
      }
      body = new Blob(chunks);
    } else if (method !== 0 || body.size > 8388608) throw Error();
    const s = await body.text();
    if (/<!DOCTYPE/i.test(s)) throw Error();
    return new DOMParser().parseFromString(s, 'application/xml');
  }
  const nodes = (el, key) => el.getElementsByTagNameNS('*', key);
  const book = await xml('xl/workbook.xml'),
    sheet = nodes(book, 'sheet')[0];
  const rels = await xml('xl/_rels/workbook.xml.rels');
  const id = sheet.getAttributeNS(
    'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
    'id',
  );
  const target = Array.from(nodes(rels, 'Relationship'))
    .find((r) => r.getAttribute('Id') === id)
    .getAttribute('Target');
  const doc = await xml(target.startsWith('/') ? target.slice(1) : 'xl/' + target);
  const strings = entries.has('xl/sharedStrings.xml') ? nodes(await xml('xl/sharedStrings.xml'), 'si') : [];
  const rows = [];
  for (const r of nodes(doc, 'row')) {
    const row = [];
    for (const c of nodes(r, 'c')) {
      const ref = c.getAttribute('r'),
        col = ref ? ref.charCodeAt(0) - 65 : row.length;
      if (col < 0 || col >= 12 || (ref && !/^[A-L]\d+$/.test(ref))) continue;
      const type = c.getAttribute('t'),
        raw = nodes(c, 'v')[0]?.textContent || '';
      row[col] =
        type === 's'
          ? strings[Number(raw)]?.textContent
          : type === 'inlineStr'
            ? nodes(c, 'is')[0]?.textContent
            : raw;
    }
    if (row.length) rows.push(row);
    if (rows.length >= 12) break;
  }
  return { name: sheet.getAttribute('name') + ' · ', rows };
}
