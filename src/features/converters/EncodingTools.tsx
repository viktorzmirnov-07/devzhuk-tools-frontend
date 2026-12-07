import ConversionTool from './ConversionTool';

const modes = [
  { id: 'encode', label: 'Encode' },
  { id: 'decode', label: 'Decode' },
] as const;
type Mode = typeof modes[number]['id'];

const convertUrl = (source: string, mode: Mode) => {
  try {
    return mode === 'encode' ? encodeURIComponent(source) : decodeURIComponent(source);
  } catch {
    throw new Error(mode === 'decode' ? 'Enter a valid percent-encoded URL component.' : 'Enter valid Unicode text.');
  }
};

const convertBase64 = (source: string, mode: Mode) => {
  if (mode === 'encode') {
    const bytes = new TextEncoder().encode(source);
    return btoa(Array.from(bytes, byte => String.fromCharCode(byte)).join(''));
  }

  try {
    const bytes = Uint8Array.from(atob(source), character => character.charCodeAt(0));
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
  } catch {
    throw new Error('Enter valid Base64 representing UTF-8 text.');
  }
};

export const UrlTool = () => {
  return <ConversionTool title="URL Encoder / Decoder" options={modes} convert={convertUrl}
    hint="Use this for individual URL components, such as query values or path segments." />;
};

export const Base64Tool = () => {
  return <ConversionTool title="Base64 Encoder / Decoder" options={modes} convert={convertBase64} />;
};
