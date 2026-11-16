import { useMemo, useState } from 'react';

const words = new Intl.Segmenter(undefined, { granularity: 'word' });
const characters = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
const number = new Intl.NumberFormat();

export default function WordCount() {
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

  return (
    <main className="workspace text-tool">
      <h1>Word &amp; Character Count</h1>
      <label htmlFor="word-count-input">Text</label>
      <textarea id="word-count-input" rows={12} value={input} onChange={event => setInput(event.target.value)}
        placeholder="Type or paste text" />
      <dl className="metrics" aria-live="polite">
        {['Words', 'Characters', 'Characters without whitespace'].map((label, index) => (
          <div className="metric" key={label}><dt>{label}</dt><dd>{number.format(counts[index])}</dd></div>
        ))}
      </dl>
    </main>
  );
}
