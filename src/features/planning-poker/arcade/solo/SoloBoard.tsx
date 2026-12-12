import { useId } from 'react';
import { columns, landing, rows, type Blocks } from './brassBlocks';
import { side, type Snake } from './snake';

const colors = ['#a0bcf2', '#8dd8b3', '#ed9984', '#d2ade7', '#ddbc7a', '#69b9b8', '#ffe48c'];
const Jewel = ({ id, x, y, outline = false }: { id: number; x: number; y: number; outline?: boolean }) =>
  <g transform={`translate(${x * 24} ${y * 24})`} color={colors[id]}>
    {outline ? <rect x="2" y="2" width="20" height="20" fill="none" stroke="currentColor" rx="4" strokeDasharray="3 2" />
      : <>
        <rect x="1" y="1" width="22" height="22" fill="currentColor" rx="4" />
        <path d="M2 5l3-3h14l3 3H5v14l-3 2Z" fill="#ffffec" opacity=".42" />
        <path d="M2 20h17V5l3-2v16l-3 3H5Z" fill="#062525" opacity=".34" />
        <path d="M12 6.5 17 12l-5 5.5L7 12Z" fill="#0f2929" opacity={id === 6 ? .8 : .25} />
      </>}
  </g>;

const jewels = ({ x, y, id, shape }: Blocks['active'], outline = false) =>
  shape.map(([u, v]) => <Jewel key={u + v * 3} x={x + u} y={y + v} id={id} outline={outline} />);

export const NextPiece = ({ next }: { next: Blocks['next'] }) => {
  const width = Math.max(...next.shape.map(([x]) => x)) + 1;
  const height = Math.max(...next.shape.map(([, y]) => y)) + 1;
  return <svg viewBox="0 0 72 72" width="42" height="42" role="img" aria-label="Next piece">
    {jewels({ ...next, x: (3 - width) / 2, y: (3 - height) / 2 })}
  </svg>;
};

const BlocksView = ({ game }: { game: Blocks }) => <>
  {!game.over && jewels(landing(game), true)}
  {game.cells.map((id, i) => id !== null &&
    <Jewel key={i} x={i % columns} y={Math.floor(i / columns)} id={id} />)}
  {!game.over && jewels(game.active)}
</>;

const center = (cell: number) => [cell % side * 24 + 12, Math.floor(cell / side) * 24 + 12];
const facing = { right: 0, down: 90, left: 180, up: 270 };
const SnakeView = ({ game }: { game: Snake }) => <>
  <polyline points={game.body.map(center).join(' ')} stroke="#73caa4" strokeWidth="17"
    strokeLinejoin="round" strokeLinecap="round" fill="none" />
  {game.body.slice(1).map(cell => <circle key={cell} cx={center(cell)[0]} cy={center(cell)[1]} r="4" fill="#428a72" />)}
  <g transform={`translate(${center(game.body[0])}) rotate(${facing[game.heading]})`}>
    <rect x="-10" y="-10" width="21" height="20" rx="7" fill="#a2e8c1" />
    <path d="M3 -6v2M3 4v2" stroke="#071817" strokeWidth="4" strokeLinecap="round" />
  </g>
  {game.chip !== null && <g transform={`translate(${center(game.chip)})`}>
    <circle className="solo-chip-glow" r="13" fill="#fc916a" opacity=".22" />
    <circle r="10" fill="#db5c47" />
    <circle r="8" fill="none" stroke="#ffe0ab" strokeWidth="4" strokeDasharray="4.19 4.19" />
    <circle r="4" fill="none" stroke="#ffdaa3" />
  </g>}
</>;

export const SoloBoard = ({ game }: { game: Blocks | Snake }) => {
  const grid = useId();
  const blocks = game.kind === 'blocks';
  return <svg role="img" aria-label={blocks ? 'Falling blocks' : 'Snake and chip'}
    viewBox={`0 0 ${24 * (blocks ? columns : side)} ${24 * (blocks ? rows : side)}`}>
    <defs>
      <pattern id={grid} width="24" height="24" patternUnits="userSpaceOnUse">
        <path d="M24 0H0V24" fill="none" stroke="#91dbb7" opacity=".13" />
        <circle r="1.7" fill="#abdfc3" opacity=".48" />
      </pattern>
    </defs>
    <rect width="100%" height="100%" fill={`url(#${grid})`} />
    {blocks ? <BlocksView game={game} /> : <SnakeView game={game} />}
  </svg>;
};
