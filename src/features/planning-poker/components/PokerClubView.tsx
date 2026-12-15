import { IconButton, Modal } from '@mui/material';
import CloseRounded from '@mui/icons-material/CloseRounded';
import LockOpenRounded from '@mui/icons-material/LockOpenRounded';
import { invitationCode, type ClubView } from '../model/pokerCabinet';
import './PokerClubView.css';

type Props = {
  view: ClubView;
  fridgeUnlocked?: boolean;
  onExit: () => void;
};

export const FridgeUnlocked = () => (
  <span className="club-unlocked"><LockOpenRounded aria-hidden="true" />Fridge unlocked</span>
);

const PokerClubView = ({ view, fridgeUnlocked, onExit }: Props) => (
  <Modal open disablePortal className="poker-club" onClose={onExit}>
    <section role="dialog" aria-modal="true" tabIndex={-1} data-poker-invitation={view === 'note' || undefined}
      aria-label={view === 'fridge' ? 'Refrigerator' : 'Personal invitation'} className={'club-view ' + view}>
      <IconButton className="club-close" aria-label="Back to table" onClick={onExit}><CloseRounded /></IconButton>
      {view === 'note' && <article className="club-invitation">
        <strong>♦　Admit one　♦</strong>
        <div>{invitationCode}</div>
        <footer role="status">{fridgeUnlocked ? <FridgeUnlocked /> : <em>Members only</em>}</footer>
      </article>}
    </section>
  </Modal>
);

export default PokerClubView;
