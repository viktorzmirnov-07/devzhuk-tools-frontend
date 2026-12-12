import { IconButton, Modal } from '@mui/material';
import CloseRounded from '@mui/icons-material/CloseRounded';
import { invitationCode, type ClubView } from '../model/pokerCabinet';
import './PokerClubView.css';

type Props = {
  view: ClubView;
  onExit: () => void;
};

const PokerClubView = ({ view, onExit }: Props) => (
  <Modal open disablePortal className="poker-club" onClose={onExit}>
    <section role="dialog" aria-modal="true" tabIndex={-1}
      aria-label={view === 'fridge' ? 'Refrigerator' : 'Personal invitation'} className={'club-view ' + view}>
      <IconButton className="club-close" aria-label="Back to table" onClick={onExit}><CloseRounded /></IconButton>
      {view === 'note' && <article className="club-invitation">
        <strong>♦　Admit one　♦</strong>
        <div>{invitationCode}</div>
        <em>Members only</em>
      </article>}
    </section>
  </Modal>
);

export default PokerClubView;
