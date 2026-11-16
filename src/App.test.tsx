import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import App from './App';
import type { RoomState } from './pokerApi';

const code = '012345ABCD';
const token = 'A'.repeat(64);

beforeEach(() => {
  history.replaceState(null, '', '/');
  localStorage.clear();
  sessionStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

test('requires a name on first visit and remembers the trimmed name', async () => {
  const user = userEvent.setup();
  const view = render(<App />);
  const input = screen.getByLabelText('What should we call you?');
  await user.type(input, '   ');
  await user.click(screen.getByRole('button', { name: /Continue/ }));
  expect(screen.getByRole('alert')).toHaveTextContent('Please enter your name');
  await user.type(input, 'Alex  ');
  await user.click(screen.getByRole('button', { name: /Continue/ }));
  expect(localStorage.getItem('planning-poker.name')).toBe('Alex');
  expect(screen.getByRole('heading', { name: 'Planning poker rooms' })).toBeInTheDocument();
  view.unmount();
  render(<App />);
  expect(screen.queryByLabelText('What should we call you?')).not.toBeInTheDocument();
});

function guestRoom(): RoomState {
  return {
    code,
    version: 2,
    round: 1,
    story: 'Sign-in page',
    revealed: false,
    hostId: 1,
    playerId: 2,
    yourVote: null,
    players: [
      { id: 1, name: 'Alex', hasVoted: true, vote: null },
      { id: 2, name: 'Sam', hasVoted: false, vote: null },
    ],
  };
}

test('an invite prompts for a name, joins the room, and lets a guest vote', async () => {
  history.replaceState(null, '', '/?room=' + code);
  const room = guestRoom();
  const fetchMock = vi.fn(async (url: string, request: RequestInit) => {
    if (url.endsWith('/join')) {
      expect(JSON.parse(request.body as string)).toEqual({ name: 'Sam' });
      return Response.json({ code, token, room });
    }
    if (url.endsWith('/vote')) {
      expect(request.method).toBe('PUT');
      expect((request.headers as Headers).get('Authorization')).toBe('Bearer ' + token);
      expect(JSON.parse(request.body as string)).toEqual({ round: 1, vote: '0' });
      return Response.json({ ...room, version: 3, yourVote: '0' });
    }
    return Response.json(room);
  });
  vi.stubGlobal('fetch', fetchMock);

  const user = userEvent.setup();
  render(<App />);
  await user.type(screen.getByLabelText('What should we call you?'), 'Sam');
  await user.click(screen.getByRole('button', { name: /Continue/ }));
  expect(screen.getByLabelText('Room code')).toHaveValue(code);
  expect(fetchMock).not.toHaveBeenCalled();
  await user.click(screen.getByRole('button', { name: 'Join room' }));

  const players = await screen.findByRole('list', { name: 'Players' });
  expect(within(players).getByText('Alex')).toBeInTheDocument();
  expect(within(players).getByText('Host · Voted')).toBeInTheDocument();
  expect(screen.getByText('Sign-in page')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /Reveal cards/ })).not.toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: '0 points' }));
  expect(screen.getByRole('button', { name: '0 points' })).toHaveAttribute('aria-pressed', 'true');
});

test('a stale room session returns the player to the room picker', async () => {
  history.replaceState(null, '', '/?room=' + code);
  localStorage.setItem('planning-poker.name', 'Sam');
  sessionStorage.setItem('planning-poker.session', JSON.stringify({ code, token }));
  vi.stubGlobal('fetch', vi.fn(async () => Response.json(
    { message: 'Room not found. Check the room code.' },
    { status: 404 },
  )));
  render(<App />);
  expect(await screen.findByRole('heading', { name: 'Planning poker rooms' })).toBeInTheDocument();
  expect(screen.getByRole('alert')).toHaveTextContent('Room not found');
  expect(sessionStorage.getItem('planning-poker.session')).toBeNull();
});
