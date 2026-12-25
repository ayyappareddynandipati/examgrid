import { saveAs } from 'file-saver';

// SheetJS is large, so it is downloaded only when a file is opened or saved.
const loadXlsx = () => import('xlsx');

/** The rows of the first sheet of an uploaded file, as objects keyed by the header row. */
export async function readExcel(file) {
  const [XLSX, data] = await Promise.all([loadXlsx(), file.arrayBuffer()]);
  const workbook = XLSX.read(data, { type: 'array' });
  return XLSX.utils.sheet_to_json(workbook.Sheets[workbook.SheetNames[0]]);
}

/** Downloads an Excel file. `sheets` maps each sheet name to its rows. */
export async function saveExcel(sheets, fileName) {
  const XLSX = await loadXlsx();
  const workbook = XLSX.utils.book_new();
  for (const [name, rows] of Object.entries(sheets)) {
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(rows), name);
  }
  const bytes = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' });
  saveAs(new Blob([bytes], { type: 'application/octet-stream' }), fileName);
}
