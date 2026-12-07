import { lazy } from 'react';

const WordCount = lazy(() => import('../features/word-count/WordCount'));
const JsonConverter = lazy(() => import('../features/converters/JsonConverter'));
const UrlTool = lazy(() => import('../features/converters/EncodingTools').then(module => ({ default: module.UrlTool })));
const Base64Tool = lazy(() => import('../features/converters/EncodingTools').then(module => ({ default: module.Base64Tool })));

export const tools = [
  { id: 'poker', label: 'Poker', title: 'Planning Poker', description: 'Estimate work with your team.' },
  { id: 'word-count', label: 'Word count', title: 'Word & Character Count', description: 'Count words and characters as you type.', Page: WordCount },
  { id: 'json', label: 'JSON', title: 'JSON Converter', description: 'Format JSON or convert between JSON, YAML, and CSV.', Page: JsonConverter },
  { id: 'url', label: 'URL', title: 'URL Encoder / Decoder', description: 'Encode and decode URL components.', Page: UrlTool },
  { id: 'base64', label: 'Base64', title: 'Base64 Encoder / Decoder', description: 'Convert between UTF-8 text and Base64.', Page: Base64Tool },
];
