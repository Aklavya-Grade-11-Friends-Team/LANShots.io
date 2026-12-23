// Small drawings for the powers (SVG, 24 x 24, drawn in the colour of the text around them).
const L = 'fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"';
const DRAW = {
  dash: `<path ${L} d="M5 5l7 7-7 7M13 5l7 7-7 7"/>`,
  heal: '<path fill="currentColor" d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6z"/>',
  smoke: '<path fill="currentColor" d="M7 19a5 5 0 0 1-.6-9.96A6 6 0 0 1 18 9.6 4.8 4.8 0 0 1 17.500 19z"/>',
  flash: '<path fill="currentColor" d="M12 1l2.300 6.200L20.500 4 17.300 9.900 23 12l-5.700 2.100L20.500 20l-6.200-3.200L12 23l-2.300-6.200L3.500 20l3.200-5.900L1 12l5.700-2.100L3.500 4l6.200 3.200z"/>',
  scan: `<circle cx="12" cy="12" r="2.600" fill="currentColor"/><path ${L} d="M7.200 7.200a6.800 6.800 0 0 0 0 9.600M16.800 7.200a6.800 6.800 0 0 1 0 9.600M3.800 3.800a11.600 11.600 0 0 0 0 16.400M20.200 3.800a11.600 11.600 0 0 1 0 16.400"/>`,
  shield: '<path fill="currentColor" d="M12 2l8 3v6c0 5-3.300 9-8 11-4.700-2-8-6-8-11V5z"/>',
  boom: `<circle cx="10.500" cy="14.500" r="7" fill="currentColor"/><path ${L} d="M15.500 9l2-2c1-1 2.500-.5 3 .8"/>`,
};
export const icon = id => `<svg viewBox="0 0 24 24" aria-hidden="true">${DRAW[id] || ''}</svg>`;
export const iconURL = (id, color = '#ffffff') => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24" color="${color}">${DRAW[id] || ''}</svg>`);
