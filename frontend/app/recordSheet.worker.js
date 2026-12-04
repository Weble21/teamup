import { read, utils } from 'xlsx';

self.onmessage = async ({ data: { file, sheetIndex } }) => {
  try {
    const workbook = read(await file.arrayBuffer(), { sheets: sheetIndex, sheetRows: 200, cellHTML: false });
    const sheet = workbook.Sheets[workbook.SheetNames[sheetIndex]];
    const rows = [];
    if (sheet?.['!ref']) {
      const range = utils.decode_range(sheet['!ref']);
      range.e.r = Math.min(range.e.r, range.s.r + 199);
      range.e.c = Math.min(range.e.c, range.s.c + 31);
      rows.push(...utils.sheet_to_json(sheet, { header: 1, range, raw: false, defval: '', blankrows: false }));
    }
    self.postMessage({ names: workbook.SheetNames, rows });
  } catch {
    self.postMessage({ error: '엑셀 내용을 표시할 수 없어요. 원본을 내려받아 확인해 주세요.' });
  }
};
