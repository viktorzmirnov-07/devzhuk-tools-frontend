import { Alert, Button, IconButton, LinearProgress, Tab, Tabs } from '@mui/material';
import EmojiEventsRounded from '@mui/icons-material/EmojiEventsRounded';
import KeyRounded from '@mui/icons-material/KeyRounded';
import LockOutlined from '@mui/icons-material/LockOutlined';
import PublicRounded from '@mui/icons-material/PublicRounded';
import RefreshRounded from '@mui/icons-material/RefreshRounded';
import { useId } from 'react';
import type { ArcadeBoard } from '../api/arcadeApi';
import { arcadeGames, type ArcadeGame } from '../model/pokerArcade';
import './ArcadeStandings.css';

interface Props {
  game: ArcadeGame;
  onGame: (game: ArcadeGame) => void;
  data?: ArcadeBoard;
  loading: boolean;
  error: string;
  onRefresh: () => void;
  onProfile: () => void;
}

const results = ['wins', 'draws', 'losses'] as const;
const number = new Intl.NumberFormat('en');

const ArcadeStandings = ({ game, onGame, data, loading, error, onRefresh, onProfile }: Props) => {
  const id = useId();
  const duel = game === 'tic-tac-toe';
  const gameTitle = arcadeGames.find(item => item.id === game)?.title;
  const mine = data?.mine;
  const hasResult = mine && (duel ? mine.wins + mine.draws + mine.losses : mine.score) > 0;
  const emptyHint = !data?.alias && hasResult ? 'Choose a public alias to add your record.'
    : duel ? 'Finish a match to record your result.' : 'Play ' + gameTitle + ' to set your best score.';
  return <div className="arcade-standings">
    <Tabs value={game} onChange={(_, selected) => onGame(selected)} variant="fullWidth" aria-label="Leaderboard game">
      {arcadeGames.map(item => <Tab key={item.id} id={id + item.id} aria-controls={id}
        value={item.id} label={item.title} />)}
    </Tabs>
    <div role="tabpanel" id={id} aria-labelledby={id + game} aria-busy={loading}>
      {loading && <LinearProgress aria-label="Loading leaderboard" color="inherit" />}
      {error && <Alert severity="warning" action={<Button color="inherit" disabled={loading} onClick={onRefresh}>
        Retry
      </Button>}>{error}</Alert>}
      {data && mine && <>
        <section className="standings-mine" aria-label="Your record">
          <strong>{data.alias
            ? <>{mine.rank !== null && <span>#{number.format(mine.rank)}</span>}<bdi title={data.alias}>{data.alias}</bdi></>
            : <><LockOutlined fontSize="inherit" /> Private</>}</strong>
          <Button onClick={onProfile} size="small" startIcon={<KeyRounded />}>Profile &amp; code</Button>
          <dl>{duel ? results.map(key => <div key={key}><dt>{key}</dt><dd>{number.format(mine[key])}</dd></div>)
            : <div><dt>Personal best</dt><dd>{number.format(mine.score)}</dd></div>}</dl>
        </section>
        <div className="standings-tools">
          <strong><PublicRounded fontSize="small" /> All-time top 25</strong>
          {!data.alias && <Button onClick={onProfile} title="Join the public leaderboard">Go public</Button>}
          <IconButton title="Refresh leaderboard" aria-label="Refresh leaderboard" disabled={loading} onClick={onRefresh}>
            <RefreshRounded fontSize="small" />
          </IconButton>
        </div>
        {data.leaders.length === 0 ? <div role="status" className="standings-empty">
          <EmojiEventsRounded fontSize="large" />
          <strong>No public {duel ? 'results' : 'scores'} yet</strong>
          <span>{emptyHint}</span>
        </div> : <table data-duel={duel} aria-label={gameTitle + ' all-time leaders across all rooms'}>
          <thead><tr>
            <th scope="col">Rank</th>
            <th scope="col">Player</th>
            {duel ? results.map(key => <th scope="col" key={key} title={key} aria-label={key}>
              {key[0]}<span>{key.slice(1)}</span>
            </th>) : <th scope="col">Score</th>}
          </tr></thead>
          <tbody>{data.leaders.slice(0, 25).map(entry => <tr key={entry.alias} data-me={entry.isMe}>
            <td><span data-rank={entry.rank}>{entry.rank}</span></td>
            <th scope="row"><bdi title={entry.alias ?? undefined}>{entry.alias}</bdi>{entry.isMe && <small>You</small>}</th>
            {duel ? results.map(key => <td key={key}>{number.format(entry[key])}</td>)
              : <td>{number.format(entry.score)}</td>}
          </tr>)}</tbody>
        </table>}
      </>}
    </div>
  </div>;
};

export default ArcadeStandings;
