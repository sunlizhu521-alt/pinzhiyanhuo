import test from 'node:test';
import assert from 'node:assert/strict';
import XLSX from 'xlsx';
import { buildExportWorkbook } from '../src/export-workbook.js';
import { recordToReportExportRow, recordToMigrationLedgerRow } from '../src/import-utils.js';

test('inspection exports retain identifiers and numbers, with borders on every cell including empty fields', async () => {
  const record = { supplierShortName: '样品 & 测试', stockOaNo: '00123', totalQuantity: 1.23456 };
  for (const [name, rows] of [
    ['查询检验单', [recordToReportExportRow(record)]],
    ['验货台账', [recordToMigrationLedgerRow(record)]],
    ['验货数量汇总', [{ 供应商简称: '甲', 检验数量: 0, 验货合格率: null }, { 检验数量: 1.23456, 验货合格率: '90%' }]]
  ]) {
    const bytes = await buildExportWorkbook(rows, name);
    const zip = XLSX.CFB.read(bytes, { type: 'array' });
    const xml = part => new TextDecoder().decode(XLSX.CFB.find(zip, `/xl/${part}.xml`).content);
    const styles = xml('styles');
    for (const side of ['left', 'right', 'top', 'bottom']) assert.ok(styles.includes(`<${side} style="thin">`));
    const formats = styles.match(/<cellXfs[^>]*>(.*?)<\/cellXfs>/)[1].match(/<xf [^>]*>/g);
    assert.match(formats[0], /borderId="0"/);
    const cells = [...xml('worksheets/sheet1').matchAll(/<c r="(\w+)" s="(\d+)"/g)];
    assert.equal(cells.length, (rows.length + 1) * Object.keys(rows[0]).length);
    for (const [, ref, style] of cells) assert.match(formats[Number(style)], /borderId="1" applyBorder="1"/, ref);
    const sheet = XLSX.read(bytes, { cellNF: true }).Sheets[name];
    const saved = XLSX.utils.sheet_to_json(sheet);
    if (name === '验货数量汇总') {
      assert.equal(sheet.B2.v, 0);
      assert.equal(sheet.B3.v, 1.23456);
      assert.equal(sheet.B3.z, '0.00');
      assert.equal(sheet.C3.v, '90%');
    } else {
      assert.equal(saved[0].备货OA号, '00123');
      assert.equal(saved[0][name === '查询检验单' ? '数量' : '合计数量'], 1.23456);
    }
  }
});
