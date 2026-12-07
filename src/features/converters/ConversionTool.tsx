import { useState, type FormEvent } from 'react';
import { Alert, Box, Button, Container, MenuItem, Stack, TextField, Typography } from '@mui/material';
import ContentCopyOutlined from '@mui/icons-material/ContentCopyOutlined';

type Option<Mode> = { id: Mode; label: string };
type ConversionProps<Mode> = {
  title: string;
  options: readonly [Option<Mode>, ...Option<Mode>[]];
  convert: (source: string, mode: Mode) => string;
  hint?: string;
};

const ConversionTool = <Mode extends string>({ title, options, convert, hint }: ConversionProps<Mode>) => {
  const [mode, setMode] = useState(options[0].id);
  const [source, setSource] = useState('');
  const [output, setOutput] = useState('');
  const [error, setError] = useState('');
  const [copyStatus, setCopyStatus] = useState('');
  const clearResult = () => { setOutput(''); setError(''); setCopyStatus(''); };
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    clearResult();
    try { setOutput(convert(source, mode)); }
    catch (failure) { setError(failure instanceof Error ? failure.message : 'Conversion failed.'); }
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(output); setCopyStatus('Copied.'); }
    catch { setCopyStatus('Select the result to copy it manually.'); }
  };

  return <Container component="main" maxWidth="lg" sx={{ py: 3 }}>
    <Typography component="h1" variant="h4" gutterBottom>{title}</Typography>
    {hint && <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>{hint}</Typography>}
    <Stack component="form" onSubmit={submit} spacing={2}>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ alignItems: { sm: 'center' } }}>
        <TextField select id="conversion" label="Conversion" value={mode} sx={{ maxWidth: { sm: 360 } }}
          onChange={event => {
            const selected = options.find(option => option.id === event.target.value);
            if (selected) setMode(selected.id);
            clearResult();
          }}>{options.map(option => <MenuItem key={option.id} value={option.id}>{option.label}</MenuItem>)}</TextField>
        <Button type="submit" variant="contained" disabled={!source}>{mode === 'validate' ? 'Validate' : 'Convert'}</Button>
      </Stack>
      {error && <Alert severity="error">{error}</Alert>}
      <Box sx={{
        display: 'grid', alignItems: 'start', gap: 2, gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
        '@media (max-width: 600px)': { gridTemplateColumns: 'minmax(0, 1fr)' },
        '& textarea': { fontFamily: 'ui-monospace, Consolas, monospace' },
      }}>
        <TextField className="text-editor" label="Input" id="converter-input" multiline rows={10} value={source}
          slotProps={{ input: { inputComponent: 'textarea' }, htmlInput: { spellCheck: false } }}
          onChange={event => { setSource(event.target.value); clearResult(); }} />
        <Stack sx={{ alignItems: 'flex-start' }} spacing={1}>
          <TextField className="text-editor" label="Result" id="converter-result" multiline rows={10} value={output}
            slotProps={{ input: { inputComponent: 'textarea', readOnly: true } }} />
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
            <Button startIcon={<ContentCopyOutlined />} disabled={!output} onClick={copy}>Copy result</Button>
            <Typography role="status" variant="caption">{copyStatus}</Typography>
          </Stack>
        </Stack>
      </Box>
    </Stack>
  </Container>;
};

export default ConversionTool;
