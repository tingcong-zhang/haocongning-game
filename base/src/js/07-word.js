const WordIO = (() => {
  const enc = new TextEncoder(),
    dec = new TextDecoder();
  const ns = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  const ct = 'http://schemas.openxmlformats.org/package/2006/content-types';
  const rel = 'http://schemas.openxmlformats.org/package/2006/relationships';
  const xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const table = Uint32Array.from({ length: 256 }, (_, x) => {
    for (let k = 0; k < 8; k++) x = (x >>> 1) ^ (x & 1 ? 0xedb88320 : 0);
    return x;
  });
  function pack(files) {
    const parts = [],
      directory = [];
    let offset = 0,
      dirSize = 0;
    for (const [path, text] of Object.entries(files)) {
      const data = enc.encode(xml + text),
        name = enc.encode(path);
      let crc = -1;
      for (const byte of data) crc = (crc >>> 8) ^ table[(crc ^ byte) & 255];
      const header = new Uint8Array(30),
        h = new DataView(header.buffer);
      h.setUint32(0, 0x04034b50, true);
      h.setUint16(4, 20, true);
      h.setUint16(12, 33, true);
      h.setUint32(14, ~crc, true);
      h.setUint32(18, data.length, true);
      h.setUint32(22, data.length, true);
      h.setUint16(26, name.length, true);
      const center = new Uint8Array(46),
        d = new DataView(center.buffer);
      d.setUint32(0, 0x02014b50, true);
      d.setUint16(4, 20, true);
      center.set(header.slice(4), 6);
      d.setUint32(42, offset, true);
      directory.push(center, name);
      dirSize += 46 + name.length;
      parts.push(header, name, data);
      offset += 30 + name.length + data.length;
    }
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true);
    end.setUint16(8, directory.length / 2, true);
    end.setUint16(10, directory.length / 2, true);
    end.setUint32(12, dirSize, true);
    end.setUint32(16, offset, true);
    return new Blob([...parts, ...directory, end.buffer], {
      type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    });
  }
  function create(lines, comments = []) {
    const annotated = comments.length > 0;
    const files = annotated
      ? {
          'word/_rels/document.xml.rels':
            '<Relationships xmlns="' +
            rel +
            '"><Relationship Id="rComments" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/comments" Target="comments.xml"/></Relationships>',
          'word/comments.xml':
            '<w:comments xmlns:w="' +
            ns +
            '">' +
            comments
              .map((c, i) => {
                const content = '【' + c.label + '】' + c.note;
                return (
                  '<w:comment w:id="' +
                  i +
                  '" w:author="豪聪宁小游戏" w:date="' +
                  new Date().toISOString() +
                  '">' +
                  content
                    .split('\n')
                    .map(
                      (t) =>
                        '<w:p><w:r><w:t xml:space="preserve">' +
                        esc(t.replace(/[\x00-\x08\x0b-\x1f]/g, '')) +
                        '</w:t></w:r></w:p>',
                    )
                    .join('') +
                  '</w:comment>'
                );
              })
              .join('') +
            '</w:comments>',
        }
      : {};
    const body = lines
      .map(({ title, runs }) => {
        const words = runs
          .map((run) => {
            if (run.begin != null) return '<w:commentRangeStart w:id="' + run.begin + '"/>';
            if (run.end != null)
              return (
                '<w:commentRangeEnd w:id="' +
                run.end +
                '"/><w:r><w:rPr><w:vertAlign w:val="superscript"/></w:rPr><w:commentReference w:id="' +
                run.end +
                '"/></w:r>'
              );
            const [s, color] = run;
            const clean = esc(s.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '')).replace(
              /\t/g,
              '</w:t><w:tab/><w:t xml:space="preserve">',
            );
            return (
              '<w:r><w:rPr><w:rFonts w:ascii="Calibri" w:eastAsia="微软雅黑" w:hAnsi="Calibri"/>' +
              (title ? '<w:b/>' : '') +
              (color ? '<w:color w:val="' + color.slice(1).toUpperCase() + '"/>' : '') +
              '<w:sz w:val="' +
              (title ? 26 : 22) +
              '"/></w:rPr><w:t xml:space="preserve">' +
              clean +
              '</w:t></w:r>'
            );
          })
          .join('');
        return (
          '<w:p><w:pPr>' +
          (title ? '<w:keepNext/>' : '') +
          '<w:spacing w:before="' +
          (title ? 190 : 0) +
          '" w:after="90" w:line="330" w:lineRule="auto"/></w:pPr>' +
          words +
          '</w:p>'
        );
      })
      .join('');
    return pack({
      ...files,
      '[Content_Types].xml':
        '<Types xmlns="' +
        ct +
        '"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
        (annotated
          ? '<Override PartName="/word/comments.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.comments+xml"/>'
          : '') +
        '</Types>',
      '_rels/.rels':
        '<Relationships xmlns="' +
        rel +
        '"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
      'word/document.xml':
        '<w:document xmlns:w="' +
        ns +
        '"><w:body>' +
        body +
        '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1200" w:right="1200" w:bottom="1200" w:left="1200" w:header="600" w:footer="600" w:gutter="0"/></w:sectPr></w:body></w:document>',
    });
  }
  async function mainXML(file, buffer, target) {
    const data = new DataView(buffer);
    const short = (i) => data.getUint16(i, true),
      long = (i) => data.getUint32(i, true);
    let end = buffer.byteLength - 22;
    while (end >= 0 && end > buffer.byteLength - 66000 && long(end) !== 0x06054b50) end--;
    if (end < 0 || long(end) !== 0x06054b50) throw Error();
    let at = long(end + 16);
    for (let j = 0; j < short(end + 10); j++) {
      if (long(at) !== 0x02014b50) throw Error();
      const n = short(at + 28),
        path = dec.decode(new Uint8Array(buffer, at + 46, n));
      if (path === target) {
        const off = long(at + 42),
          start = off + 30 + short(off + 26) + short(off + 28);
        const payload = file.slice(start, start + long(at + 20)),
          method = short(at + 10);
        if (long(at + 24) > 33554432) throw Error();
        if (!method) return payload.text();
        if (method !== 8) throw Error();
        const stream = payload.stream().pipeThrough(new DecompressionStream('deflate-raw'));
        let count = 0;
        const bytes = [];
        for await (const chunk of stream) {
          count += chunk.length;
          if (count > 33554432) throw Error();
          bytes.push(chunk);
        }
        return new Blob(bytes).text();
      }
      at += 46 + n + short(at + 30) + short(at + 32);
    }
    if (target === 'word/comments.xml') return '';
    throw Error();
  }
  async function read(file) {
    const buf = await file.arrayBuffer();
    const s = await mainXML(file, buf, 'word/document.xml'),
      extra = await mainXML(file, buf, 'word/comments.xml');
    if (/<!DOCTYPE/i.test(s + extra)) throw Error();
    const documentXML = new DOMParser().parseFromString(s, 'application/xml');
    const nodes = (root, name) => root.getElementsByTagNameNS('*', name);
    if (nodes(documentXML, 'parsererror').length || !nodes(documentXML, 'body').length) throw Error();
    const paragraphs = [],
      annotations = [],
      notes = new Map(),
      opened = new Map(),
      closed = new Set();
    const idOf = (n) => n.getAttributeNS(n.namespaceURI, 'id') || n.getAttribute('w:id');
    if (extra) {
      const xml = new DOMParser().parseFromString(extra, 'application/xml');
      for (const n of nodes(xml, 'comment')) {
        notes.set(
          idOf(n),
          Array.from(nodes(n, 'p'), (p) => Array.from(nodes(p, 't'), (t) => t.textContent).join('')).join(
            '\n',
          ),
        );
      }
    }
    let absolute = 0;
    for (const p of nodes(documentXML, 'p')) {
      const line = { text: '', marks: [] };
      let hex = null;
      for (const r of nodes(p, '*')) {
        const kind = r.localName,
          at = absolute + line.text.length;
        if (kind === 'commentRangeStart') {
          opened.set(idOf(r), at);
          continue;
        }
        if (kind === 'commentRangeEnd' || kind === 'commentReference') {
          const id = idOf(r);
          if (!closed.has(id) && notes.has(id)) {
            let a = opened.get(id) ?? Math.max(absolute, at - 1);
            if (a === at && at > absolute) a--;
            annotations.push({ a, b: Math.max(a + 1, at), note: notes.get(id) });
            closed.add(id);
          }
          continue;
        }
        if (kind === 'r') {
          const ink = nodes(r, 'color')[0];
          hex = ink?.getAttributeNS(ink.namespaceURI, 'val') || ink?.getAttribute('w:val');
          continue;
        }
        const start = line.text.length;
        if (kind === 't') line.text += r.textContent;
        if (kind === 'tab' && r.parentNode.localName === 'r') line.text += '\t';
        if (['br', 'cr'].includes(kind)) line.text += '\n';
        if (line.text.length > start && /^[a-f0-9]{6}$/i.test(hex) && hex !== '000000')
          line.marks.push([start, line.text.length, '#' + hex.toLowerCase()]);
      }
      let off = 0;
      for (const text of line.text.split('\n')) {
        const marks = line.marks
          .filter(([a, b]) => a < off + text.length && b > off)
          .map(([a, b, c]) => [Math.max(0, a - off), Math.min(text.length, b - off), c]);
        paragraphs.push({ text, marks, absolute: absolute + off });
        off += text.length + 1;
      }
      absolute += line.text.length + 1;
    }
    return { paragraphs, annotations };
  }
  return { create, read };
})();
window.WordIO = WordIO;
