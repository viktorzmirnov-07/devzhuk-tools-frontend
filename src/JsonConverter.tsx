import { useState, type FormEvent } from 'react';
import { convert, conversions, type Conversion } from './jsonConversion';

export default function JsonConverter() {
  const [mode, setMode] = useState<Conversion>('format');
  const [source, setSource] = useState('');
  const [output, setOutput] = useState('');
  const [error, setError] = useState('');
  const [copyStatus, setCopyStatus] = useState('');

  function clearResult() {
    setOutput('');
    setError('');
    setCopyStatus('');
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    clearResult();
    try {
      setOutput(convert(source, mode));
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Conversion failed.');
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(output);
      setCopyStatus('Copied.');
    } catch {
      setCopyStatus('Select the result to copy it manually.');
    }
  }

  return (
    <main className="workspace text-tool">
      <h1>JSON Converter</h1>
      <form onSubmit={submit}>
        <div className="converter-actions">
          <div>
            <label htmlFor="conversion">Conversion</label>
            <select id="conversion" value={mode} onChange={event => {
              setMode(event.target.value as Conversion);
              clearResult();
            }}>
              {conversions.map(option => <option key={option.id} value={option.id}>{option.label}</option>)}
            </select>
          </div>
          <button className="primary" disabled={!source.trim()}>{mode === 'validate' ? 'Validate' : 'Convert'}</button>
        </div>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="converter-editors">
          <div>
            <label htmlFor="converter-input">Input</label>
            <textarea id="converter-input" className="code-editor" rows={14} value={source} spellCheck={false}
              onChange={event => { setSource(event.target.value); clearResult(); }} />
          </div>
          <div>
            <div className="result-heading">
              <label htmlFor="converter-result">Result</label>
              <button className="text-button" type="button" disabled={!output} onClick={() => void copy()}>Copy result</button>
            </div>
            <textarea id="converter-result" className="code-editor" rows={14} value={output} readOnly />
            <span role="status">{copyStatus}</span>
          </div>
        </div>
      </form>
    </main>
  );
}
