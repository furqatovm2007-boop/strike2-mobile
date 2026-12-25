/** Inline SVG icons for touch buttons (stroke = currentColor so they follow button colour). */
const svg = (body: string, vb = '0 0 24 24') =>
  `<svg class="ticon" viewBox="${vb}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

export const ICONS = {
  /** Bullet with motion lines. */
  fire: svg('<path d="M14 6h3.5a3.5 3.5 0 0 1 0 7H14z" fill="currentColor" stroke="none"/><rect x="8" y="6" width="5" height="7" rx="0.6" fill="currentColor" stroke="none"/><path d="M2.5 7.5h3.5M2.5 11.5h3.5M4 9.5h2"/><path d="M6 17l2.5 2.5L11 17l2.5 2.5L16 17l2.5 2.5"/>'),
  /** Scope reticle. */
  scope: svg('<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="1.3" fill="currentColor"/><path d="M12 2v5M12 17v5M2 12h5M17 12h5"/>'),
  /** Knife blade. */
  stab: svg('<path d="M4 20l5.5-5.5"/><path d="M8 16l2 2"/><path d="M10.5 13.5L19.5 4.5c.8 2.7.2 5.6-1.8 7.6L13 16.8z" fill="currentColor" fill-opacity="0.35"/>'),
  /** Circular reload arrows around a magazine. */
  reload: svg('<path d="M20 12a8 8 0 0 1-13.7 5.7"/><path d="M4 12a8 8 0 0 1 13.7-5.7"/><path d="M17.7 2.5v3.8h-3.8"/><path d="M6.3 21.5v-3.8h3.8"/><rect x="10.3" y="8.5" width="3.4" height="7" rx="0.8" fill="currentColor" stroke="none"/>'),
  /** Crouching soldier. */
  crouch: svg('<circle cx="13" cy="4.5" r="2.2" fill="currentColor" stroke="none"/><path d="M12.5 7.5l-2.5 5 4 1.5-1 6"/><path d="M10 12.5l-3.5 2.5 1.5 5"/><path d="M12 9.5l4.5 1.5"/><path d="M4 21.5h16"/>'),
  /** Jumping arrow over the ground. */
  jump: svg('<path d="M12 18V5"/><path d="M6.5 10.5L12 5l5.5 5.5"/><path d="M4 21h16"/>'),
  /** Eye — inspect weapon. */
  inspect: svg('<path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'),
  /** Shopping cart — buy menu. */
  buy: svg('<path d="M2.5 3.5h3l2.4 11.2a1.6 1.6 0 0 0 1.6 1.3h8.2a1.6 1.6 0 0 0 1.6-1.2l1.7-7.3H6.6"/><circle cx="10" cy="20" r="1.4" fill="currentColor"/><circle cx="17.5" cy="20" r="1.4" fill="currentColor"/>'),
  /** Sprint (running figure). */
  sprint: svg('<circle cx="14.5" cy="4" r="2" fill="currentColor" stroke="none"/><path d="M8 9.5l4-2 3 3 3 .5"/><path d="M12 7.5l-2 6 4 3-1.5 5"/><path d="M10 13.5l-4 2-2.5-.5"/>'),
};
