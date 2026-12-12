import { Button } from '@mui/material';
import { useEffect, useId, useRef, useState } from 'react';
import type { DealerResults } from '../model/pokerRoundResults';

const PokerVoteBreakdown = ({ results }: { results: DealerResults }) => {
  const root = useRef<HTMLElement>(null);
  const tipId = useId();
  const [active, setActive] = useState<string | null>(null);
  const [pinned, setPinned] = useState(false);
  const [left, setLeft] = useState(0);
  const group = results.groups.find(item => item.card === active);
  const dismiss = () => { setActive(null); setPinned(false); };

  useEffect(() => {
    if (active === null) return;
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && !root.current?.contains(event.target)) dismiss();
    };
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') dismiss(); };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    window.addEventListener('resize', dismiss);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
      window.removeEventListener('resize', dismiss);
    };
  }, [active]);

  const show = (card: string, button: HTMLButtonElement) => {
    const bar = root.current?.offsetParent?.getBoundingClientRect();
    if (bar) {
      const x = button.getBoundingClientRect().left - bar.left;
      setLeft(Math.max(6, Math.min(x, bar.width - 230)));
    }
    setActive(card);
  };

  return (
    <section className="poker-hud-results" aria-label="Dealer results" ref={root}
      onPointerLeave={event => { if (event.pointerType === 'mouse' && !pinned) dismiss(); }}
      onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) dismiss(); }}>
      <div className="poker-hud-estimate" aria-label={results.statusLabel} title={results.statusLabel}>
        <small><span>Estimate</span><abbr title="Estimate">Est.</abbr></small>
        <strong>{results.estimateCard ?? '—'}</strong>
      </div>
      <ul className="poker-hud-breakdown" aria-label="Vote breakdown" onScroll={dismiss}>
        {results.groups.map(({ card, label, count }) => (
          <li key={card}>
            <Button type="button" className={results.outlierCards.has(card) ? 'outlier' : undefined}
              aria-label={label + ', ' + count + (count === 1 ? ' person' : ' people')}
              aria-describedby={active === card ? tipId : undefined}
              onPointerEnter={event => {
                if (event.pointerType === 'mouse' && active !== card) {
                  setPinned(false);
                  show(card, event.currentTarget);
                }
              }}
              onFocus={event => { setPinned(false); show(card, event.currentTarget); }}
              onClick={event => {
                if (pinned && active === card) dismiss();
                else { show(card, event.currentTarget); setPinned(true); }
              }}>
              <strong>{card}</strong><span>×{count}</span>
            </Button>
          </li>
        ))}
      </ul>
      {group && <div className="poker-voter-tip" role="tooltip" id={tipId} style={{ left }}>
        <strong>{group.label}</strong>
        <ul>{group.voters.map((name, index) => <li key={index}>{name}</li>)}</ul>
      </div>}
    </section>
  );
};

export default PokerVoteBreakdown;
