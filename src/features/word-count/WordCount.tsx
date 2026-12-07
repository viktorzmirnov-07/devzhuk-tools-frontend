import { Box, Container, Paper, TextField, Typography } from '@mui/material';
import { useMemo, useState } from 'react';

const words = new Intl.Segmenter(undefined, { granularity: 'word' });
const characters = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
const number = new Intl.NumberFormat();

const WordCount = () => {
  const [input, setInput] = useState('');
  const counts = useMemo(() => {
    let wordCount = 0;
    let characterCount = 0;
    let nonWhitespace = 0;
    for (const segment of words.segment(input)) {
      if (segment.isWordLike) wordCount++;
    }
    for (const { segment } of characters.segment(input)) {
      characterCount++;
      if (!/^\s+$/.test(segment)) nonWhitespace++;
    }
    return [wordCount, characterCount, nonWhitespace];
  }, [input]);


  return <Container component="main" maxWidth="md" sx={{ py: 3 }}>
    <Typography component="h1" variant="h4" gutterBottom>Word &amp; Character Count</Typography>
    <TextField className="text-editor" id="word-count-input" label="Text" multiline rows={12} value={input}
      slotProps={{ input: { inputComponent: 'textarea' } }}
      onChange={event => setInput(event.target.value)} placeholder="Type or paste text" />
    <Box component="dl" aria-live="polite" sx={{ display: 'grid', gridTemplateColumns: { sm: 'repeat(3,1fr)' }, gap: 1 }}>
      {['Words', 'Characters', 'Characters without whitespace'].map((label, index) =>
        <Paper variant="outlined" key={label} sx={{ p: 1.5 }}>
          <Typography component="dt" variant="body2" color="text.secondary">{label}</Typography>
          <Typography component="dd" variant="h5" sx={{ m: 0, fontVariantNumeric: 'tabular-nums' }}>{number.format(counts[index])}</Typography>
        </Paper>)}
    </Box>
  </Container>;
};

export default WordCount;
