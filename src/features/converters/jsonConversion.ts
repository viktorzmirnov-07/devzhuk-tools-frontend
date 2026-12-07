import Papa from 'papaparse';
import { parseDocument, stringify as toYaml } from 'yaml';

export const conversions = [
  { id: 'format', label: 'Format JSON' },
  { id: 'minify', label: 'Minify JSON' },
  { id: 'validate', label: 'Validate JSON' },
  { id: 'json-yaml', label: 'JSON → YAML' },
  { id: 'yaml-json', label: 'YAML → JSON' },
  { id: 'json-csv', label: 'JSON → CSV' },
  { id: 'csv-json', label: 'CSV → JSON' },
] as const;

export type Conversion = (typeof conversions)[number]['id'];

export const convert = (source: string, mode: Conversion): string => {
  if (!source.trim()) throw new Error('Enter some data to convert.');
  switch (mode) {
    case 'format':
    case 'minify':
      JSON.parse(source);
      return layoutJson(source, mode === 'format');
    case 'validate':
      JSON.parse(source);
      return 'Valid JSON';
    case 'json-yaml':
      return toYaml(parseJson(source));
    case 'yaml-json': {
      const document = parseDocument(source, { intAsBigInt: true });
      const issue = document.errors[0] ?? document.warnings[0];
      if (issue) throw issue;
      return yamlToJson(document.toJS({ mapAsMap: true, maxAliasCount: 50 }));
    }
    case 'json-csv':
      return jsonToCsv(parseJson(source));
    case 'csv-json':
      return csvToJson(source);
  }
};

const layoutJson = (source: string, pretty: boolean) => {
  // Keep numeric spellings and string escape sequences exactly as entered.
  const tokens = source.match(/"(?:[^"\\]|\\[\s\S])*"|[{}\[\],:]|[^\s{}\[\],:]+/g) ?? [];
  if (!pretty) return tokens.join('');

  let depth = 0;
  const lineBreak = () => '\n' + '  '.repeat(depth);
  return tokens.map((token, index) => {
    if (token === '{' || token === '[') {
      if (tokens[index + 1] === (token === '{' ? '}' : ']')) return token;
      depth++;
      return token + lineBreak();
    }
    if (token === '}' || token === ']') {
      if (tokens[index - 1] === (token === '}' ? '{' : '[')) return token;
      depth--;
      return lineBreak() + token;
    }
    if (token === ',') return token + lineBreak();
    return token === ':' ? ': ' : token;
  }).join('');
};

const parseJson = (source: string): unknown => {
  return JSON.parse(source, (_key, value: unknown, context?: { source?: string }) => {
    if (typeof value !== 'number') return value;
    if (Number.isFinite(value) && (!Number.isInteger(value) || Number.isSafeInteger(value))) return value;
    if (context?.source && /^-?\d+$/.test(context.source)) return BigInt(context.source);
    throw new Error('A number is outside the supported precision for this conversion.');
  });
};

const yamlToJson = (value: unknown) => {
  const converted = new WeakMap<Map<unknown, unknown>, object>();
  const rawJson = (JSON as typeof JSON & { rawJSON?: (source: string) => unknown }).rawJSON;
  return JSON.stringify(value, (_, item: unknown) => {
    if (typeof item === 'bigint') {
      if (rawJson) return rawJson(item.toString());
      const number = Number(item);
      if (Number.isSafeInteger(number)) return number;
      throw new Error('This browser cannot convert integers of this size exactly.');
    }
    if (typeof item === 'number' && !Number.isFinite(item))
      throw new Error('JSON does not support Infinity or NaN.');
    if (!(item instanceof Map)) return item;
    const previous = converted.get(item);
    if (previous) return previous;
    if (Array.from(item.keys()).some(key => typeof key !== 'string'))
      throw new Error('JSON objects require string keys.');
    const object = Object.fromEntries(item);
    converted.set(item, object);
    return object;
  }, 2);
};

const jsonToCsv = (value: unknown) => {
  if (!Array.isArray(value) || !value.length ||
      value.some(row => typeof row !== 'object' || row === null || Array.isArray(row)))
    throw new Error('Use a JSON array of objects for CSV conversion.');

  const fields = [...new Set(value.flatMap(row => Object.keys(row)))];
  if (!fields.length || fields.some(field => !field.trim()))
    throw new Error('CSV needs at least one named column.');

  const data = value.map(row => fields.map(field => {
    if (!Object.hasOwn(row, field)) return '';
    const item = row[field];
    if (item === null) return '';
    if (typeof item === 'object') throw new Error('CSV cells must be strings, numbers, booleans, or null.');
    return String(item);
  }));
  return Papa.unparse({ fields, data }, { newline: '\n', quotes: true });
};

const csvToJson = (source: string) => {
  const result = Papa.parse<string[]>(source, { delimiter: ',' });
  if (result.errors.length) throw new Error(result.errors[0].message);
  const [fields, ...data] = result.data;
  if (/[\r\n]$/.test(source) && data.at(-1)?.length === 1 && data.at(-1)?.[0] === '') data.pop();
  if (!fields || fields.some(field => !field.trim()) || new Set(fields).size !== fields.length)
    throw new Error('Use a header row with distinct, nonempty column names.');

  return JSON.stringify(data.map((row, index) => {
    if (row.length !== fields.length) throw new Error('CSV row ' + (index + 2) + ' has a different number of columns.');
    return Object.fromEntries(fields.map((field, col) => [field, row[col]]));
  }), null, 2);
};
