import { Alert, Button, ButtonBase, NativeSelect } from '@mui/material';
import CloseRounded from '@mui/icons-material/CloseRounded';
import RadioButtonUncheckedRounded from '@mui/icons-material/RadioButtonUncheckedRounded';
import { useState } from 'react';
import type { RoomState } from '../api/pokerApi';
import { playerMark, playerMatch, type PlayTicTacToe, type TicTacToeCommand } from '../model/pokerArcade';

const lines = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
const locations = ['Top left', 'Top middle', 'Top right', 'Middle left', 'Center', 'Middle right',
  'Bottom left', 'Bottom middle', 'Bottom right'];

const TicTacToe = ({ room, onPlay }: { room: RoomState; onPlay?: PlayTicTacToe }) => {
  const [watchId, setWatchId] = useState<number>();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const matches = room.ticTacToe?.games ?? [];
  const mine = playerMatch(room.ticTacToe, room.playerId);
  const waiting = matches.find(match => match.oId == null);
  const game = mine ?? matches.find(match => match.id === watchId) ?? waiting ?? matches[0];
  const mark = game ? playerMark(game, room.playerId) : null;
  const board = game?.board ?? '.........';
  const playing = !!mark && game.turn === mark;
  const result = game?.result;
  const offered = mine?.rematchIds.includes(room.playerId);
  const winners = result && result !== 'draw' ? lines.filter(line => line.every(i => board[i] === result)).flat() : [];
  const name = (id?: number | null) => room.players.find(player => player.id === id)?.name ?? 'Open seat';
  const player = (symbol: string) => name(symbol === 'X' ? game?.xId : game?.oId);
  const status = !game ? 'Find a player at your table'
    : result === 'draw' ? 'Draw'
    : result ? (result === mark ? 'You win!' : player(result) + ' wins')
    : game.oId == null ? (mine ? 'Waiting for an opponent…' : player('X') + ' is waiting')
    : playing ? 'Your turn' : player(game.turn!) + '’s turn';
  const send = async (command: TicTacToeCommand) => {
    if (!onPlay || pending) return;
    setPending(true);
    setError('');
    try {
      await onPlay(command);
      setWatchId(undefined);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Unable to update the board. Please try again.');
    } finally { setPending(false); }
  };
  const match = { gameId: game?.id, revision: game?.revision };
  return <div className="arcade-duel">
    <div className="duel-players">
      {(['X', 'O'] as const).map(symbol => <div key={symbol} data-symbol={symbol} data-turn={symbol === game?.turn}>
        {symbol === 'X' ? <CloseRounded /> : <RadioButtonUncheckedRounded />}
        <strong title={player(symbol)}>{mark === symbol ? 'You' : player(symbol)}</strong>
      </div>)}
    </div>
    <div className="duel-status" role="status">{status}</div>
    <div role="group" aria-label="Tic-tac-toe board" className="duel-grid">
      {Array.from(board, (symbol, cell) => <ButtonBase key={cell} type="button" className="duel-square"
        data-symbol={symbol} data-winner={winners.includes(cell)}
        aria-label={locations[cell] + ', ' + (symbol === '.' ? 'empty' : symbol)}
        disabled={!playing || symbol !== '.' || pending}
        onClick={() => void send({ ...match, action: 'move', cell })}>
        {symbol === 'X' ? <CloseRounded /> : symbol === 'O' ? <RadioButtonUncheckedRounded /> : null}
      </ButtonBase>)}
    </div>
    {error && <Alert severity="warning" onClose={() => setError('')}>{error}</Alert>}
    {!mine && matches.length > 1 && <NativeSelect disableUnderline value={game.id}
      inputProps={{ 'aria-label': 'Watch a match' }} onChange={event => setWatchId(Number(event.target.value))}>
      {matches.map(item => <option key={item.id} value={item.id}>{name(item.xId)} vs {name(item.oId)}</option>)}
    </NativeSelect>}
    <div className="duel-actions">
      {!mine && <Button variant="contained" disabled={pending || !onPlay} onClick={() => void send({ action: 'join' })}>
        {waiting ? 'Join as O' : 'Find a match'}
      </Button>}
      {mine && result && <Button variant="contained" disabled={pending || offered}
        onClick={() => void send({ ...match, action: 'rematch' })}>
        {offered ? 'Rematch sent' : mine.rematchIds.length ? 'Accept rematch' : 'Rematch'}
      </Button>}
      {mine && <Button variant="outlined" disabled={pending} onClick={() => void send({ ...match, action: 'leave' })}>
        {mine.oId == null ? 'Cancel search' : 'Leave match'}
      </Button>}
    </div>
    <small>{mine ? 'Zoom out to vote and keep your seat.'
      : waiting ? 'Next opponent · ' + name(waiting.xId) : 'Players pair up in the order they join.'}</small>
  </div>;
};

export default TicTacToe;
