import { useEffect, useRef, useState } from 'react';
import './PokerPresent.css';

// The parcel itself is the clue. Offer the same interaction when tabbing
// through room objects, without advertising the reward on hover.
const PokerPresent = ({ equipped, onOpen }: { equipped: boolean; onOpen: () => void }) => {
  const previous = useRef(equipped);
  const [notice, setNotice] = useState(false);
  useEffect(() => {
    const opened = equipped && !previous.current;
    previous.current = equipped;
    setNotice(opened);
    if (!opened) return;
    const timer = window.setTimeout(() => setNotice(false), 2400);
    return () => window.clearTimeout(timer);
  }, [equipped]);

  return <>
    <button type="button" className="poker-present-key" onClick={onOpen}>Wrapped present</button>
    <span className="poker-present-notice" role="status">{notice && 'Santa hat equipped'}</span>
  </>;
};

export default PokerPresent;
