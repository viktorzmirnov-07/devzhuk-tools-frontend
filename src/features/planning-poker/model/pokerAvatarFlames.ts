export type PokerAvatarFlamesEvent = {
  id: number;
  playerId: number;
  elapsedMs: number;
  receivedAt?: number;
};

export const pokerAvatarFlameDurationMs = 12_000;

export const avatarFlamesAge = (event: PokerAvatarFlamesEvent, now = performance.now()) =>
  Math.max(0, event.elapsedMs + now - (event.receivedAt ?? now));
