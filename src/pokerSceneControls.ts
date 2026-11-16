import {
  AmbientLight, CanvasTexture, DirectionalLight, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, PerspectiveCamera, Scene, SRGBColorSpace,
} from 'three';
import type { Material, WebGLRenderer } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { RoomState } from './pokerApi';
import { numericEstimate } from './pokerDecks';

export type WorldCommand = 'vote' | 'reveal' | 'next' | 'toss' | 'room' | 'story' | 'players';
const number = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });

export function estimateLabel(card: string) {
  if (card === '?') return 'Not sure';
  if (card === '☕') return 'Coffee break';
  const value = numericEstimate(card);
  return value === null ? card : number.format(value) + ' points';
}

/** A camera-attached, physical card rail. Native buttons supply touch and keyboard input. */
export function createPokerConsole(
  viewport: HTMLElement,
  onCommand: (action: WorldCommand, value?: string) => void,
  invalidate: () => void,
) {
  const scene = new Scene();
  const camera = new PerspectiveCamera(32, 1, .1, 12);
  scene.add(new AmbientLight(0xffffff, 2));
  const light = new DirectionalLight(0xddebf5, 2.2);
  light.position.set(-3, 5, 4);
  scene.add(light);
  const targets = document.createElement('div');
  targets.className = 'poker-world-actions';
  targets.setAttribute('role', 'group');
  targets.setAttribute('aria-label', '3D table controls');
  Object.assign(targets.style, { position: 'absolute', inset: '0', pointerEvents: 'none' });
  viewport.append(targets);
  const announcement = document.createElement('span');
  announcement.className = 'poker-world-announcement';
  announcement.setAttribute('role', 'status');
  Object.assign(announcement.style, {
    position: 'absolute', width: '1px', height: '1px', padding: '0', overflow: 'hidden',
    clipPath: 'inset(50%)', whiteSpace: 'nowrap',
  });
  targets.append(announcement);

  let width = 800, height = 650, unit = 1;
  let current: RoomState | null = null;
  let pending = false;
  let page = 0;
  let pageSize = 13;
  let lastToss = -Infinity;
  let cooldown: ReturnType<typeof setTimeout> | undefined;

  function plate(click?: () => void, card = false) {
    const canvas = document.createElement('canvas');
    canvas.width = 1; canvas.height = 1;
    const context = canvas.getContext('2d')!;
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    const edge = new MeshStandardMaterial({ color: card ? 0xc7d8dc : 0x17262f, roughness: .8, metalness: .08 });
    const face = new MeshBasicMaterial({ map: texture });
    const surfaces = [edge, edge, edge, edge, face, edge];
    const object = new Mesh(new RoundedBoxGeometry(1, 1, 1, 2, .1), surfaces);
    scene.add(object);
    const button = click ? document.createElement('button') : null;
    const caption = button ?? document.createElement('div');
    const captionTitle = document.createElement('span');
    const captionDetail = document.createElement('small');
    caption.append(captionTitle, captionDetail);
    Object.assign(caption.style, {
      position: 'absolute', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
      background: 'transparent', color: '#edf5f8', font: '600 14px system-ui', lineHeight: '1.15',
      padding: '0 7px', margin: '0', boxSizing: 'border-box', pointerEvents: button ? 'auto' : 'none',
    });
    Object.assign(captionTitle.style, { maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' });
    Object.assign(captionDetail.style, { fontSize: '10px', fontWeight: '500', color: '#9eb6c3', marginTop: '3px', maxWidth: '100%', overflow: 'hidden', whiteSpace: 'nowrap' });
    targets.append(caption);
    if (button) {
      button.type = 'button';
      button.className = 'poker-world-hit';
      Object.assign(button.style, {
        border: '2px solid transparent', borderRadius: '10px',
        minHeight: '44px', cursor: 'pointer', outline: 'none', touchAction: 'manipulation',
      });
      button.addEventListener('click', click!);
      button.addEventListener('focus', () => { button.style.borderColor = '#a9f5e0'; });
      button.addEventListener('blur', () => { button.style.borderColor = 'transparent'; });
    }
    let paintKey = '';
    return {
      object, button,
      layout(x: number, y: number, w: number, h: number, angle = 0) {
        const textureWidth = Math.round(w * 3), textureHeight = Math.round(h * 3);
        if (canvas.width !== textureWidth || canvas.height !== textureHeight) {
          canvas.width = textureWidth;
          canvas.height = textureHeight;
          texture.dispose();
          texture.needsUpdate = true;
          object.geometry.dispose();
          // Keep generous face corners and compress only the depth of the rounded solid.
          object.geometry = new RoundedBoxGeometry(w, h, 32, 3, card ? 9 : Math.min(13, h / 3));
          paintKey = '';
        }
        object.position.set((x - width / 2) * unit, (height / 2 - y) * unit, -4);
        object.scale.set(unit, unit, (card ? 3 : 5) * unit / 32);
        object.rotation.set(.035, 0, angle);
        Object.assign(caption.style, {
          left: (x - w / 2) + 'px', top: (y - h / 2) + 'px', width: w + 'px', height: h + 'px',
          transform: `rotate(${-angle}rad)`,
        });
      },
      paint(label: string, options: { selected?: boolean; disabled?: boolean; accent?: boolean; compact?: boolean; subtitle?: string; aria?: string } = {}) {
        const key = JSON.stringify([label, options]);
        if (key === paintKey) return;
        paintKey = key;
        const { selected, disabled, accent, subtitle } = options;
        const w = canvas.width, h = canvas.height;
        context.clearRect(0, 0, canvas.width, canvas.height);
        const gradient = context.createLinearGradient(0, 0, 0, canvas.height);
        gradient.addColorStop(0, card ? selected ? '#b2f4de' : '#f8fbfc' : accent ? '#9aeed3' : '#293b46');
        gradient.addColorStop(1, card ? selected ? '#83dfc3' : '#e8f0f4' : accent ? '#7bd9bd' : '#24343e');
        context.fillStyle = gradient; context.fillRect(0, 0, canvas.width, canvas.height);
        context.strokeStyle = card ? selected ? '#50b69e' : '#d8e6ed' : accent ? '#8de5cc' : '#354b58';
        context.lineWidth = 2;
        if (label) {
          context.beginPath();
          context.roundRect(2, 2, w - 4, h - 4, card ? 25 : Math.min(36, h / 3));
          context.stroke();
        }
        context.globalAlpha = 1;
        context.fillStyle = card || accent ? '#123b39' : '#edf5f8';
        context.textAlign = 'center'; context.textBaseline = 'middle';
        // Crisp native captions are aligned to the physical controls. Geometry never moves on hover or pending requests.
        captionTitle.textContent = label;
        captionTitle.style.whiteSpace = card && label.length > 4 ? 'normal' : 'nowrap';
        captionTitle.style.overflowWrap = card ? 'anywhere' : 'normal';
        captionDetail.textContent = subtitle ?? '';
        captionDetail.hidden = !subtitle;
        caption.style.color = card || accent ? '#123b39' : '#edf5f8';
        caption.style.fontSize = card ? (label.length > 4 ? '13px' : '24px') : options.compact ? '12px' : '14px';
        if (card) {
          context.fillStyle = selected ? '#1b7c65' : '#a8bec9';
          context.beginPath();
          context.arc(w / 2, h * .82, selected ? 5 : 3, 0, Math.PI * 2);
          context.fill();
        }
        context.globalAlpha = 1;
        texture.needsUpdate = true;
        if (button) {
          button.setAttribute('aria-label', options.aria || label);
          button.title = options.aria || label;
          button.disabled = !!disabled;
          button.style.opacity = '1';
          if (card) button.setAttribute('aria-pressed', String(!!selected));
          button.style.cursor = disabled ? 'default' : 'pointer';
        }
      },
      visible(visible: boolean) { object.visible = visible; caption.hidden = !visible; caption.style.display = visible ? 'flex' : 'none'; },
      dispose() { object.geometry.dispose(); texture.dispose(); new Set<Material>(surfaces).forEach(surface => surface.dispose()); },
    };
  }

  const rail = plate();
  rail.paint('');
  const hand = plate();
  const previous = plate(() => { page = Math.max(0, page - 1); refresh(); });
  const next = plate(() => { page++; refresh(); });
  const round = plate(() => current && onCommand(current.revealed ? 'next' : 'reveal'));
  const toss = plate(() => {
    if (pending || performance.now() - lastToss < 750) return;
    lastToss = performance.now();
    onCommand('toss');
    refresh();
    cooldown = setTimeout(refresh, 760);
  });
  const cards = Array.from({ length: 13 }, (_, index) => plate(() => {
    const value = current?.deck[page * pageSize + index];
    if (value !== undefined) onCommand('vote', value);
  }, true));
  const all = [rail, hand, previous, next, round, toss, ...cards];

  function refresh() {
    if (!current) return;
    pageSize = Math.max(3, Math.min(13, Math.floor((width - 90) / 53)));
    const pages = Math.ceil(current.deck.length / pageSize);
    page = Math.max(0, Math.min(page, pages - 1));
    const count = Math.min(pageSize, current.deck.length - page * pageSize);
    const cardWidth = Math.min(61, (width - 90) / Math.max(count, 1) - 7);
    const cardGap = cardWidth + 7;
    const host = current.playerId === current.hostId;
    const votes = current.players.filter(player => player.hasVoted).length;

    const chipCount = current.chipTossCount ?? 0;
    rail.layout(width / 2, height - 105, Math.min(width - 12, 900), 198);
    rail.paint('');
    // A single matte tray supports the hand without a second decorative frame.
    rail.object.position.z = -4.12;
    hand.layout(width / 2, height - 185, Math.min(width - 105, 440), 29);
    hand.object.visible = false;
    hand.paint(current.revealed ? 'Round complete' : current.yourVote === null ? 'Choose your estimate' : 'Your estimate: ' + current.yourVote,
      { subtitle: pages > 1 ? `CARDS ${page * pageSize + 1}–${page * pageSize + count} OF ${current.deck.length}` : undefined });
    cards.forEach((card, index) => {
      const value = current!.deck[page * pageSize + index];
      const visible = index < count && value !== undefined;
      card.visible(visible);
      if (!visible) return;
      const offset = index - (count - 1) / 2;
      const selected = value === current!.yourVote;
      card.layout(width / 2 + offset * cardGap, height - 121, cardWidth, 78);
      card.paint(value, { selected, disabled: pending || current!.revealed, aria: estimateLabel(value) });
    });
    previous.visible(pages > 1); next.visible(pages > 1);
    previous.layout(24, height - 122, 44, 53); previous.paint('‹', { disabled: page === 0, aria: 'Previous estimate cards' });
    next.layout(width - 24, height - 122, 44, 53); next.paint('›', { disabled: page >= pages - 1, aria: 'More estimate cards' });
    const actionWidth = Math.min(220, Math.floor((width - 36) * .57));
    const tossWidth = Math.min(160, width - actionWidth - 36);
    const actionsWidth = actionWidth + tossWidth + 10;
    round.layout((width - actionsWidth) / 2 + actionWidth / 2, height - 38, actionWidth, 48);
    round.paint(host ? current.revealed ? 'Next round →' : 'Reveal cards' : current.revealed ? 'Waiting for host' : votes + ' / ' + current.players.length + ' voted',
      { accent: host, disabled: pending || !host || (!current.revealed && votes === 0), aria: host ? current.revealed ? 'Start next round' : 'Reveal cards' : 'Waiting for the host' });
    toss.layout((width + actionsWidth) / 2 - tossWidth / 2, height - 38, tossWidth, 48);
    toss.paint('Toss chip', { disabled: pending || performance.now() - lastToss < 750, aria: 'Toss chip' });
    const numericVotes = current.players.map(player => player.vote === null ? null : numericEstimate(player.vote))
      .filter((value): value is number => value !== null);
    const average = numericVotes.length ? number.format(numericVotes.reduce((sum, value) => sum + value, 0) / numericVotes.length) : 'No numeric votes';
    const message = `Round ${current.round}. ${current.story || 'No story added'}. ${votes} of ${current.players.length} voted. `
      + (current.revealed ? `Average estimate: ${average}. ` : '') + `${chipCount} ${chipCount === 1 ? 'chip' : 'chips'} on the table.`;
    if (announcement.textContent !== message) announcement.textContent = message;
    viewport.dataset.chipCount = String(current.chipTossCount ?? 0);
    invalidate();
  }

  return {
    announceDeparture(names: string[]) { announcement.textContent = names.join(', ') + ' left the room.'; },
    update(value: RoomState, isPending: boolean) { current = value; pending = isPending; refresh(); },
    resize(w: number, h: number) {
      width = w; height = h;
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      unit = 2 * Math.tan(camera.fov * Math.PI / 360) * 4 / height;
      refresh();
    },
    render(renderer: WebGLRenderer) { renderer.clearDepth(); renderer.render(scene, camera); },
    dispose() { clearTimeout(cooldown); all.forEach(item => item.dispose()); targets.remove(); },
  };
}
