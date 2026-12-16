// 零依赖 CSV 解析：支持引号字段、转义双引号、BOM、CRLF/LF/CR、自动分隔符与表头校验。
// 仅做确定性文本解析，不读文件、不联网；供 Analyst 工具与测试复用。

export class CsvError extends Error {
  constructor(code, message, details = {}) {
    super(message);
    this.name = 'CsvError';
    this.code = code;
    this.details = details;
  }
}

function detectDelimiter(firstLine) {
  const candidates = [';', ',', '\t'];
  let best = ',';
  let bestCount = -1;
  for (const delimiter of candidates) {
    let count = 0;
    let inQuotes = false;
    for (let i = 0; i < firstLine.length; i++) {
      const ch = firstLine[i];
      if (ch === '"') {
        if (inQuotes && firstLine[i + 1] === '"') i++;
        else inQuotes = !inQuotes;
      } else if (!inQuotes && ch === delimiter) {
        count++;
      }
    }
    if (count > bestCount) {
      bestCount = count;
      best = delimiter;
    }
  }
  return best;
}

function parseRecords(text, delimiter) {
  const records = [];
  let row = [];
  let field = '';
  let inQuotes = false;
  let fieldStarted = false;
  let recordHasContent = false;

  const pushField = () => {
    row.push(field);
    field = '';
    fieldStarted = false;
  };
  const pushRecord = (lineNumber) => {
    pushField();
    if (recordHasContent || row.length > 1 || row[0] !== '') {
      records.push({ row, lineNumber });
    }
    row = [];
    recordHasContent = false;
  };

  let lineNumber = 1;
  let quoteStartLine = 1;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        if (ch === '\n') lineNumber++;
        field += ch;
      }
      continue;
    }
    if (ch === '"' && !fieldStarted) {
      inQuotes = true;
      fieldStarted = true;
      recordHasContent = true;
      quoteStartLine = lineNumber;
      continue;
    }
    if (ch === delimiter) {
      pushField();
      recordHasContent = true;
      fieldStarted = false;
      continue;
    }
    if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      pushRecord(lineNumber);
      lineNumber++;
      continue;
    }
    if (!fieldStarted && (ch === ' ' || ch === '\t')) {
      // 保留引号外前导空白之前的状态；实际值是否含空白由调用方按字段解释
      field += ch;
      recordHasContent = true;
      fieldStarted = true;
      continue;
    }
    field += ch;
    recordHasContent = true;
    fieldStarted = true;
  }
  if (inQuotes) {
    throw new CsvError('UNTERMINATED_QUOTE', `第 ${quoteStartLine} 行的引号字段未闭合`);
  }
  if (recordHasContent || field !== '' || row.length > 0) pushRecord(lineNumber);
  return records;
}

/**
 * 解析 CSV 文本。
 * @param {string} text
 * @param {{delimiter?: string|'auto', hasHeader?: boolean}} options
 * @returns {{columns: string[], rows: object[], rowCount: number, columnCount: number, delimiter: string, hasHeader: boolean}}
 */
export function parseCsv(text, { delimiter = 'auto', hasHeader = true } = {}) {
  if (typeof text !== 'string') {
    throw new CsvError('INVALID_INPUT', 'CSV 输入必须是字符串');
  }
  if (delimiter !== 'auto' && (typeof delimiter !== 'string' || delimiter.length !== 1)) {
    throw new CsvError('INVALID_DELIMITER', 'delimiter 必须是单个字符或 auto');
  }
  let source = text;
  if (source.charCodeAt(0) === 0xfeff) source = source.slice(1);
  if (source.trim() === '') {
    throw new CsvError('EMPTY_CSV', 'CSV 内容为空');
  }
  const firstLine = source.split(/\r?\n/, 1)[0] ?? '';
  const resolvedDelimiter = delimiter === 'auto' ? detectDelimiter(firstLine) : delimiter;
  const records = parseRecords(source, resolvedDelimiter);
  if (records.length === 0) {
    throw new CsvError('EMPTY_CSV', 'CSV 内容为空');
  }

  let header;
  let dataRecords;
  if (hasHeader) {
    header = records[0].row.map((name) => name.trim());
    dataRecords = records.slice(1);
    if (header.length === 0 || header.some((name) => name === '')) {
      throw new CsvError('INVALID_HEADER', 'CSV 表头存在空列名');
    }
    const seen = new Set();
    for (const name of header) {
      if (seen.has(name)) {
        throw new CsvError('DUPLICATE_COLUMN', `CSV 列名重复：${name}`, { column: name });
      }
      seen.add(name);
    }
  } else {
    const width = records[0].row.length;
    header = Array.from({ length: width }, (_, i) => `c${i + 1}`);
    dataRecords = records;
  }

  const columnCount = header.length;
  const rows = [];
  for (const [index, record] of dataRecords.entries()) {
    if (record.row.length !== columnCount) {
      throw new CsvError(
        'COLUMN_COUNT_MISMATCH',
        `第 ${record.lineNumber} 行（数据第 ${index + 1} 行）列数不一致：期望 ${columnCount}，收到 ${record.row.length}`,
        { line: record.lineNumber, expected: columnCount, actual: record.row.length }
      );
    }
    const obj = {};
    for (let i = 0; i < columnCount; i++) obj[header[i]] = record.row[i];
    rows.push(obj);
  }
  return {
    columns: header,
    rows,
    rowCount: rows.length,
    columnCount,
    delimiter: resolvedDelimiter,
    hasHeader
  };
}
