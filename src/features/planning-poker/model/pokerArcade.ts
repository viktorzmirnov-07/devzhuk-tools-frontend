export const arcadeGames = [
  { id: 'blocks', title: 'Brass Blocks' },
  { id: 'snake', title: 'Snake' },
  { id: 'tic-tac-toe', title: 'Tic-tac-toe' },
] as const;

export type ArcadeGame = typeof arcadeGames[number]['id'];
export type Mark = 'X' | 'O';
export interface Match {
  id: number;
  revision: number;
  xId: number;
  oId: number | null;
  board: string;
  turn: Mark | null;
  result: Mark | 'draw' | null;
  rematchIds: number[];
}

export interface TicTacToeState {
  revision: number;
  games: Match[];
}

export type TicTacToeCommand = { action: 'join' } | ({ gameId: number; revision: number } & (
  | { action: 'leave' | 'rematch' }
  | { action: 'move'; cell: number }
));
export type PlayTicTacToe = (command: TicTacToeCommand) => Promise<void>;

export const playerMatch = (state: TicTacToeState | null | undefined, id: number) =>
  state?.games.find(game => game.xId === id || game.oId === id);

export const playerMark = (game: Match, id: number) =>
  game.xId === id ? 'X' : game.oId === id ? 'O' : null;

export const wallMatch = (state: TicTacToeState | null | undefined, id: number) =>
  playerMatch(state, id) ?? state?.games.find(game => game.turn) ?? state?.games[0];
