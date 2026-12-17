import { loadXlsxModule } from './import-utils.js';

export async function buildExportWorkbook(rows, name) {
  const XLSX = await loadXlsxModule();
  const { CFB } = XLSX.default ?? XLSX;
  const sheet = XLSX.utils.json_to_sheet(rows);

  // SheetJS CE drops nulls and does not serialize cell.s.border. Give every
  // table cell a non-default style, then add borders to those styles only.
  const range = XLSX.utils.decode_range(sheet['!ref']);
  for (let r = range.s.r; rows.length && r <= range.e.r; r++) {
    for (let c = range.s.c; c <= range.e.c; c++) {
      const key = XLSX.utils.encode_cell({ r, c });
      if (sheet[key]?.v == null && !sheet[key]?.f) sheet[key] = { t: 's', v: '' };
      const cell = sheet[key];
      cell.z ??= cell.t === 'n' ? '0.00' : '@';
    }
  }
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, sheet, name);
  const bytes = XLSX.write(workbook, { type: 'array', bookType: 'xlsx' });
  const zip = CFB.read(new Uint8Array(bytes), { type: 'array' });
  const path = '/xl/styles.xml';
  const xml = new TextDecoder().decode(CFB.find(zip, path).content);
  const sides = ['left', 'right', 'top', 'bottom']
    .map(side => `<${side} style="thin"><color rgb="FFB7C9D6"/></${side}>`).join('');
  const styled = xml
    .replace('<borders count="1">', '<borders count="2">')
    .replace('</borders>', `<border>${sides}<diagonal/></border></borders>`)
    .replace(/<cellXfs\b[^>]*>[\s\S]*?<\/cellXfs>/, formats =>
      formats.replace(/<xf numFmtId="(?!0")\d+"[^>]*>/g, xf => xf
        .replace('numFmtId="49"', 'numFmtId="0"')
        .replace('borderId="0"', 'borderId="1" applyBorder="1"')));
  CFB.utils.cfb_add(zip, path, new TextEncoder().encode(styled));
  return new Uint8Array(CFB.write(zip, { fileType: 'zip', type: 'array' }));
}
