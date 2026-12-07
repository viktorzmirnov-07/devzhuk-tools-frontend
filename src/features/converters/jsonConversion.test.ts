import { expect, test } from 'vitest';
import { convert } from './jsonConversion';

test('JSON format and minify preserve large numbers and string escapes', () => {
  const original = '{ "value": 12345678901234567890, "text": "a\\n b", "list": [ {}, [] ] }';
  const minified = '{"value":12345678901234567890,"text":"a\\n b","list":[{},[]]}';
  expect(convert(original, 'minify')).toBe(minified);
  expect(convert(convert(original, 'format'), 'minify')).toBe(minified);
  expect(convert(original, 'validate')).toBe('Valid JSON');
  expect(() => convert('{"value":}', 'validate')).toThrow();
});

test('converts YAML and JSON without rounding large integers', () => {
  const yaml = convert('{"people":[{"id":12345678901234567890,"active":true}]}', 'json-yaml');
  expect(yaml).toContain('id: 12345678901234567890');
  expect(convert(yaml, 'yaml-json')).toContain('"id": 12345678901234567890');
  expect(() => convert('value: .nan', 'yaml-json')).toThrow('Infinity or NaN');
});

test('CSV quoting preserves commas, newlines, blank cells and leading zeroes', () => {
  const data = [{ label: 'Doe, "Jane"\nTwo lines', code: '002' }, { label: '', code: '' }];
  const csv = convert(JSON.stringify(data), 'json-csv');
  expect(JSON.parse(convert(csv + '\n', 'csv-json'))).toEqual(data);
  expect(() => convert('name,name\nAlex,Sam', 'csv-json')).toThrow('distinct');
  expect(() => convert('[{"nested":{"value":1}}]', 'json-csv')).toThrow('CSV cells');
});
