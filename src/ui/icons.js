// Pop-up Atlas — ICONS from react-icons (Phosphor, bold), rendered once to static SVG markup for the plain-DOM UI.
// The game has no React tree; React is used here only to turn an icon component into an <svg> string.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  PiUsersThreeBold, PiSpeakerHighBold, PiSpeakerSlashBold, PiHandWavingBold, PiPencilSimpleBold, PiPlusBold, PiMinusBold,
} from 'react-icons/pi';

const ICONS = {
  players: PiUsersThreeBold, sound: PiSpeakerHighBold, muted: PiSpeakerSlashBold, talk: PiHandWavingBold,
  name: PiPencilSimpleBold, zoomIn: PiPlusBold, zoomOut: PiMinusBold,
};
const cache = new Map();

/** an icon as SVG markup (trusted, static): icon('players') / icon('talk', 28) */
export function icon(name, size = '1em') {
  const key = name + '|' + size;
  if (!cache.has(key)) cache.set(key, renderToStaticMarkup(createElement(ICONS[name], { size, 'aria-hidden': true, focusable: 'false', style: { display: 'block' } })));
  return cache.get(key);
}
