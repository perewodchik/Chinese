/**
 * 西游记, chapter 7 — 脱难师从唐三藏: the last three of its five pictures. The
 * first two were generated in Antigravity before its quota ran out; these are
 * drawn with the kit and dressed to sit beside them: warm sky, green and ochre
 * crags in mist, old pines, Wukong in ochre with a red scarf and a spotted
 * skirt, the monk in a red mantle. The pencil strokes are fainter than usual.
 *
 *   node scripts/texts/art/render.mjs scripts/texts/art/stories/xyj-ch7.mjs <out dir>
 */
import { flowers, grassTufts, H, INK, marks, svg, W } from '../kit.mjs';
import { cloud, HERO, ink, limb, monkey, place, shade, shadow, sky } from './xyj-ch1.mjs';
import { person } from './xyj-ch2.mjs';

const page = (inner) => svg(inner).replace('mask="url(#coloured)" opacity="0.5"', 'mask="url(#coloured)" opacity="0.2"');

/* ---------------------------------------------------------------- people */

/** Wukong on the road west. `band`: the golden band on his head (from ¶5 on). */
const HIPS = { stand: -60, sit: -24, jump: -47 };
const wukong = ({ band = false, ...o }) => {
  const { x, y, s = 1, flip = false, legs = 'stand', lean = 0 } = o;
  const hip = HIPS[legs];
  const top = hip - 66;
  const hy = top - 30;
  const spots = [[-24, 2], [-12, 11], [0, 3], [12, 12], [24, 3], [-20, 18], [2, 19], [22, 18]];
  const skirt = `<path d="M-32 ${hip - 12} Q0 ${hip - 4} 32 ${hip - 12} L40 ${hip + 22} q-10 8 -20 0 q-10 8 -20 0 q-10 8 -20 0 q-10 8 -20 0 Z" fill="#e9b04c" ${ink(2.5)}/>
    ${spots.map(([dx, dy]) => `<ellipse cx="${dx}" cy="${hip + dy}" rx="3.6" ry="2.8" fill="#6b4425"/>`).join('')}
    <path d="M-32 ${hip - 12} Q0 ${hip - 4} 32 ${hip - 12}" stroke="${INK}" stroke-width="10" fill="none" stroke-linecap="round"/><path d="M-32 ${hip - 12} Q0 ${hip - 4} 32 ${hip - 12}" stroke="#7a4a2c" stroke-width="6" fill="none" stroke-linecap="round"/>`;
  const scarf = `<path d="M-24 ${top + 1} Q0 ${top + 14} 24 ${top + 1} L20 ${top + 13} Q0 ${top + 24} -20 ${top + 13} Z" fill="#c8402f" ${ink(2.5)}/><path d="M-4 ${top + 16} l-9 20 l10 -3 l4 9 l5 -26 Z" fill="#c8402f" ${ink(2.2)}/>`;
  const ring = band ? `<path d="M-27 ${hy - 17} Q0 ${hy - 31} 27 ${hy - 17}" stroke="${INK}" stroke-width="11" fill="none" stroke-linecap="round"/><path d="M-27 ${hy - 17} Q0 ${hy - 31} 27 ${hy - 17}" stroke="#f7cf3e" stroke-width="6.5" fill="none" stroke-linecap="round"/><circle cx="0" cy="${hy - 25}" r="5" fill="#f7cf3e" ${ink(2)}/>` : '';
  return monkey({ fur: HERO, hero: true, robe: '#dba53c', ...o }) + place(x, y, s, flip, `<g transform="rotate(${lean} 0 ${hip})">${skirt}${scarf}${ring}</g>`);
};

/** Tang Seng: a young monk, shaven head, ochre robe, a red mantle with gold seams over one shoulder. */
const tangSeng = (o) => {
  const top = o.legs === 'sit' ? -104 : -150;
  const foot = o.legs === 'sit' ? -30 : -8;
  const mantle = `<path d="M-27 ${top} C-42 ${top + 50} -47 ${foot - 30} -48 ${foot} L30 ${foot} C34 ${foot - 40} 24 ${top + 60} 12 ${top + 30} Q2 ${top + 6} -10 ${top - 5} Z" fill="#c4442f" ${ink(2.5)}/>
    <path d="M-34 ${top + 38} Q-8 ${top + 48} 18 ${top + 42} ${foot - top > 100 ? `M-42 ${top + 78} Q-8 ${top + 88} 28 ${top + 82} M-46 ${top + 114} Q-8 ${top + 122} 31 ${top + 117}` : ''} M-16 ${top + 4} C-22 ${top + 40} -20 ${foot - 20} -20 ${foot} M2 ${top + 16} C6 ${top + 50} 6 ${foot - 20} 6 ${foot}" stroke="#eebc55" stroke-width="2.6" fill="none"/>`;
  return person({ robe: '#d39a45', trim: '#f0dcae', hair: 'none', wear: mantle, ...o });
};

const dragonKing = (o) => person({ robe: '#5f9a7a', trim: '#f4c430', hair: 'none', hat: 'dragon', beard: true, beardColour: '#e8e2c8', skin: '#e6d4b0', ...o });
/** The old woman, who is Guanyin in disguise: grey hair, a plain mauve robe. */
const oldWoman = (o) => person({ robe: '#9a8fae', trim: '#e8dcc2', hair: 'none', hat: 'granny', ...o });

/* ------------------------------------------------------------- the props */

/** The flowered cap: a red dome with a gold rim and little flowers, resting on the hand. */
const flowerCap = (hx, hy) => `<g transform="translate(${hx + 6} ${hy - 9})"><path d="M-27 0 C-27 -40 27 -40 27 0 Z" fill="#d9503c" ${ink(2.5)}/><path d="M-30 0 H30" stroke="${INK}" stroke-width="12" stroke-linecap="round"/><path d="M-30 0 H30" stroke="#f4c430" stroke-width="7" stroke-linecap="round"/>
  <circle cx="0" cy="-32" r="5" fill="#f4c430" ${ink(2)}/>${flowers([[-13, -13, '#fff4ee'], [1, -19, '#f7b6c4'], [14, -13, '#fff4ee']])}</g>`;

/** The white horse, saddled, facing left; its hooves at y. `graze`: its head down in the grass. */
const horse = ({ x, y, s = 1, flip = false }) => {
  const COAT = '#fbf8f0';
  const FAR = '#ddd8cc';
  const leg = (a, b, c, colour) => limb([a, b], 17, colour) + limb([b, c], 12, colour) + `<path d="M${c[0] - 9} ${c[1] + 6} l3 -11 h12 l3 11 Z" fill="#5a4a40" ${ink(2.2)}/>`;
  const tail = `M80 -104 C112 -100 104 -60 112 -28`;
  return place(x, y, s, flip, `<ellipse cx="0" cy="2" rx="110" ry="13" fill="#2b3a2a" opacity="0.16"/>
    <path d="${tail}" stroke="${INK}" stroke-width="22" fill="none" stroke-linecap="round"/><path d="${tail}" stroke="#efe9dc" stroke-width="16" fill="none" stroke-linecap="round"/>
    ${leg([-40, -74], [-34, -40], [-38, -8], FAR)}${leg([50, -74], [62, -42], [54, -8], FAR)}
    ${leg([-58, -76], [-60, -40], [-58, -6], COAT)}${leg([66, -78], [78, -42], [72, -6], COAT)}
    <path d="M-76 -92 C-70 -128 -20 -118 14 -118 C54 -124 92 -114 90 -84 C86 -56 44 -58 6 -56 C-40 -52 -82 -58 -76 -92 Z" fill="${COAT}" ${ink()}/>
    <path d="M-40 -117 C-82 -122 -108 -92 -120 -56 C-128 -40 -140 -26 -138 -14 C-136 -4 -122 -2 -114 -12 C-106 -24 -98 -34 -92 -46 C-84 -60 -74 -66 -60 -66" fill="${COAT}" ${ink()}/>
    <path d="M-44 -112 L-60 -70 L-30 -66 L-20 -112 Z" fill="${COAT}"/>
    <path d="M-34 -122 C-78 -130 -110 -98 -121 -62" stroke="${INK}" stroke-width="17" fill="none" stroke-linecap="round"/><path d="M-34 -122 C-78 -130 -110 -98 -121 -62" stroke="#e9e1d0" stroke-width="11" fill="none" stroke-linecap="round"/>
    <path d="M-112 -62 l-3 -20 l13 12 Z" fill="${COAT}" ${ink(2.5)}/>
    <ellipse cx="-116" cy="-42" rx="3" ry="4" fill="${INK}"/><path d="M-131 -14 h0.1" ${ink(4)}/><path d="M-128 -28 L-108 -26 M-118 -27 L-104 -52" stroke="#8a4a2c" stroke-width="4" stroke-linecap="round"/>
    <path d="M-14 -119 C-16 -92 -12 -84 -8 -78 L38 -78 C42 -92 42 -108 38 -121 Z" fill="#c4442f" ${ink(2.5)}/><path d="M-10 -86 H38" stroke="#eebc55" stroke-width="4"/>
    <path d="M-12 -119 Q-10 -138 2 -128 Q14 -120 28 -130 Q40 -138 40 -120 Q14 -106 -12 -119 Z" fill="#9a6238" ${ink(2.5)}/>`);
};

/** A golden-banded red staff between two points. */
const staff = (x1, y1, x2, y2, w = 12) => {
  const t = (k) => `${x1 + (x2 - x1) * k} ${y1 + (y2 - y1) * k}`;
  const l = (a, b, c, sw) => `<path d="M${t(a)} L${t(b)}" stroke="${c}" stroke-width="${sw}" stroke-linecap="round"/>`;
  return l(0, 1, INK, w + 6) + l(0, 1, '#b8392b', w) + l(0, 0.14, '#f4c430', w) + l(0.86, 1, '#f4c430', w);
};

/* ----------------------------------------------------------- the scenery */

const washes = `<defs><radialGradient id="mist"><stop offset="0.2" stop-color="#fdf8ea" stop-opacity="0.95"/><stop offset="1" stop-color="#fdf8ea" stop-opacity="0"/></radialGradient>
  <linearGradient id="crag" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7fa08c"/><stop offset="0.45" stop-color="#b9b48e"/><stop offset="1" stop-color="#dfe3d2"/></linearGradient>
  <linearGradient id="cragFar" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b4c6ba"/><stop offset="1" stop-color="#eef0e2"/></linearGradient>
  <linearGradient id="grass" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#a9c088"/><stop offset="1" stop-color="#7f9f66"/></linearGradient></defs>`;
/** A steep crag, its foot lost in mist. */
const crag = (x, top, w, base, far = false) => `<path d="M${x - w / 2} ${base} C${x - w * 0.46} ${top + (base - top) * 0.5} ${x - w * 0.36} ${top + 90} ${x - w * 0.22} ${top + 34} Q${x - w * 0.1} ${top - 6} ${x + w * 0.04} ${top} Q${x + w * 0.2} ${top + 14} ${x + w * 0.26} ${top + 80} C${x + w * 0.4} ${top + 150} ${x + w * 0.44} ${top + (base - top) * 0.6} ${x + w / 2} ${base} Z" fill="url(#${far ? 'cragFar' : 'crag'})" ${far ? '' : ink(2)} filter="url(#wash)"/>
  ${far ? '' : [[-0.14, 0.12, 0.45], [0.02, 0.08, 0.38], [0.15, 0.2, 0.5], [-0.27, 0.36, 0.3]].map(([dx, a, l]) => `<path d="M${x + w * dx} ${top + (base - top) * a} q${w * 0.05} ${(base - top) * l * 0.5} ${-w * 0.03} ${(base - top) * l}" stroke="#6f8573" stroke-width="3" fill="none" stroke-linecap="round" opacity="0.6"/>`).join('')}`;
const mist = (x, y, rx, ry = 34) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="url(#mist)"/>`;
/** An old mountain pine: a bent trunk and flat clouds of needles. Its foot at (x, y); dir leans it. */
const oldPine = (x, y, h, dir = 1) => {
  const X = (k) => x + dir * h * k;
  const trunk = `M${x} ${y} C${X(-0.08)} ${y - h * 0.3} ${X(0.14)} ${y - h * 0.45} ${X(0.05)} ${y - h * 0.7} C${X(0.02)} ${y - h * 0.8} ${X(0.08)} ${y - h * 0.88} ${X(0.12)} ${y - h * 0.94}`;
  const boughs = `M${X(0.06)} ${y - h * 0.5} Q${X(0.2)} ${y - h * 0.58} ${X(0.32)} ${y - h * 0.56} M${X(0.05)} ${y - h * 0.68} Q${X(-0.1)} ${y - h * 0.78} ${X(-0.2)} ${y - h * 0.74}`;
  const both = (d, w) => `<path d="${d}" stroke="${INK}" stroke-width="${w + 5}" fill="none" stroke-linecap="round"/><path d="${d}" stroke="#8b6547" stroke-width="${w}" fill="none" stroke-linecap="round"/>`;
  const clump = (cx, cy, r) => `<path d="M${cx - r} ${cy} q${r * 0.06} ${-r * 0.34} ${r * 0.42} ${-r * 0.34} q${r * 0.2} ${-r * 0.3} ${r * 0.56} ${-r * 0.24} q${r * 0.4} ${-r * 0.06} ${r * 0.5} ${r * 0.26} q${r * 0.44} ${0} ${r * 0.52} ${r * 0.34} q${-r} ${r * 0.22} ${-2 * r} ${-r * 0.02} Z" fill="#5f8560" ${ink(2.5)}/><path d="M${cx - r * 0.45} ${cy - r * 0.22} q${r * 0.3} ${-r * 0.2} ${r * 0.62} ${-r * 0.12}" stroke="#8fb085" stroke-width="${r * 0.09}" fill="none" stroke-linecap="round"/>`;
  return both(boughs, h * 0.022) + both(trunk, h * 0.05) + clump(X(0.34), y - h * 0.55, h * 0.17) + clump(X(-0.2), y - h * 0.73, h * 0.18) + clump(X(0.24), y - h * 0.77, h * 0.17) + clump(X(0.08), y - h * 0.94, h * 0.2);
};
const stone = (x, y, w, h) => `<path d="M${x - w / 2} ${y} L${x - w * 0.44} ${y - h * 0.6} L${x - w * 0.2} ${y - h} L${x + w * 0.24} ${y - h} L${x + w * 0.46} ${y - h * 0.5} L${x + w / 2} ${y} Z" fill="#aaa79c" ${ink(2.5)}/><path d="M${x - w * 0.2} ${y - h} L${x - w * 0.1} ${y - h * 0.5} L${x - w * 0.18} ${y - 4} M${x + w * 0.24} ${y - h} L${x + w * 0.2} ${y - h * 0.55}" stroke="#7f7c74" stroke-width="3" fill="none" stroke-linecap="round"/>`;
/** The mountain road the chapter walks: sky, crags in mist, grass and a track across it. */
const road = (track) => `${washes}${sky('#f3e4bd', '#fbf3dc', [760, 120])}
  ${crag(420, 210, 260, 560, true)}${crag(640, 170, 240, 560, true)}
  ${crag(110, 60, 360, 600)}${crag(930, 40, 380, 600)}${crag(770, 230, 210, 590)}
  ${mist(480, 520, 560, 120)}${mist(120, 550, 300, 100)}${mist(900, 550, 320, 100)}
  <path d="M0 768 L0 548 C200 528 420 552 620 540 C800 530 920 538 1024 550 L1024 768 Z" fill="url(#grass)" ${ink(2.5)}/>
  <path d="${track}" fill="#e2cb9d" stroke="#b79c6c" stroke-width="3" filter="url(#wash)"/>`;

/* ---------------------------------------------------------------- scenes */

const pillar = (x) => `<rect x="${x - 26}" y="90" width="52" height="500" fill="#c25a48" ${ink(2.5)}/><path d="M${x - 10} 100 V580" stroke="#dd8671" stroke-width="7" stroke-linecap="round"/><rect x="${x - 36}" y="574" width="72" height="24" rx="4" fill="#8f3f35" ${ink(2.5)}/>`;
const cup = (x, y) => `<path d="M${x - 12} ${y - 16} h24 q-2 16 -12 16 q-10 0 -12 -16 Z" fill="#eaf4f0" ${ink(2.5)}/><path d="M${x} ${y - 24} q-6 -8 0 -14 q6 -8 0 -14" stroke="#ffffff" stroke-width="3" fill="none" stroke-linecap="round" opacity="0.9"/>`;
const coral = (x, y, h, c) => { const d = `M${x} ${y} q-6 ${-h * 0.5} 2 ${-h} M${x - 2} ${y - h * 0.4} q-22 ${-h * 0.08} -24 ${-h * 0.36} M${x} ${y - h * 0.55} q22 ${-h * 0.06} 24 ${-h * 0.32}`; return `<path d="${d}" stroke="${INK}" stroke-width="16" fill="none" stroke-linecap="round"/><path d="${d}" stroke="${c}" stroke-width="10" fill="none" stroke-linecap="round"/>`; };
const cushion = (x, y, c) => `<ellipse cx="${x}" cy="${y}" rx="146" ry="24" fill="${c}" ${ink(2.5)}/><path d="M${x - 120} ${y - 1} q120 20 240 0" stroke="${shade(c, 0.35)}" stroke-width="4" fill="none" stroke-linecap="round"/>`;

/** ¶3 In the Dragon Palace over tea, the Dragon King tells Wukong not to leave a thing half done; he thinks. */
const p3 = page(`<defs><linearGradient id="deep" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9ed4d2"/><stop offset="1" stop-color="#4f93a2"/></linearGradient></defs>
  <rect width="${W}" height="${H}" fill="url(#deep)"/>
  <path d="M250 560 V300 Q512 130 774 300 V560 Z" fill="#c9ece6" opacity="0.55" ${ink(2)}/>
  ${[330, 480, 640].map((x) => `<path d="M${x} 0 h60 L${x + 130} 570 h-190 Z" fill="#f2fffb" opacity="0.2"/>`).join('')}
  <path d="M310 560 q30 -120 90 -90 q30 -90 110 -60 q90 -40 120 50 q70 -10 90 100 Z" fill="#7fb7ae" opacity="0.7" filter="url(#wash)"/>
  ${pillar(120)}${pillar(904)}
  <path d="M20 100 Q512 10 1004 100 L1004 132 Q512 46 20 132 Z" fill="#e3b04a" ${ink(2.5)}/>
  <path d="M0 768 L0 588 C300 566 720 566 1024 588 L1024 768 Z" fill="#dfe9df" ${ink(2.5)}/>
  <path d="M120 768 L300 584 M512 768 V574 M904 768 L724 584 M0 660 H1024" stroke="#b9cdc4" stroke-width="3"/>
  ${coral(48, 640, 130, '#e58a76')}${coral(984, 646, 150, '#eeb0a0')}
  ${cushion(270, 706, '#b8453a')}${cushion(764, 706, '#c98f3a')}
  ${dragonKing({ x: 270, y: 700, s: 1.8, legs: 'sit', arms: 'teach', face: 'smile', look: 'right' })}
  ${wukong({ x: 764, y: 700, s: 1.8, legs: 'sit', arms: 'lap', face: 'worried', look: 'left', flip: false, shadowless: true })}
  <path d="M446 682 v34 M590 682 v34" ${ink(12)}/><ellipse cx="518" cy="676" rx="104" ry="20" fill="#9a6238" ${ink(2.5)}/><ellipse cx="518" cy="670" rx="98" ry="16" fill="#b87c4c"/>
  <path d="M490 668 C478 640 494 626 516 626 C540 626 554 640 542 668 Z" fill="#5f9aa8" ${ink(2.5)}/><path d="M543 650 q18 -2 22 -18" ${ink(7)} fill="none"/><path d="M491 642 q-20 2 -4 20" ${ink(4)} fill="none"/><path d="M500 627 h32" ${ink(4)}/><circle cx="516" cy="620" r="5" fill="#f4c430" ${ink(2)}/>
  ${cup(450, 672)}${cup(592, 672)}
  ${[[410, 250, 10], [436, 210, 6], [640, 300, 9], [664, 262, 6], [200, 220, 7], [826, 230, 8]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#ffffff" opacity="0.4" stroke="#ffffff" stroke-width="2"/>`).join('')}`);

/** ¶4 By the road the old woman holds out the flowered cap to Tang Seng, who sits on a stone. */
const p4 = page(`${road('M0 700 C240 660 600 690 1024 640 L1024 740 C700 760 300 770 0 768 Z')}
  ${oldPine(130, 600, 520, 1)}
  ${horse({ x: 838, y: 610, s: 1.0, flip: true })}
  ${stone(360, 700, 250, 74)}
  ${tangSeng({ x: 360, y: 632, s: 1.38, legs: 'sit', arms: 'pray', face: 'smile', look: 'right', shadowless: true })}
  ${oldWoman({ x: 610, y: 716, s: 1.34, flip: true, arms: 'offer', lean: 0, face: 'smile', look: 'right', hold: flowerCap })}
  ${grassTufts([[60, 640], [230, 660], [760, 640], [960, 640], [80, 756], [900, 756]], '#5f7f4c')}
  ${flowers([[190, 640, '#f6f0e8'], [720, 650, '#f2a6b4'], [980, 756, '#f6f0e8'], [40, 745, '#f2a6b4']])}`);

/** ¶5 The cap has become a golden band; Wukong rolls on the ground with his head in his hands while the monk chants. */
const fallen = { x: 560, y: 690 };
const p5 = page(`${road('M0 640 C260 620 700 610 1024 620 L1024 760 C700 768 300 768 0 768 Z')}
  ${oldPine(900, 604, 500, -1)}
  ${horse({ x: 480, y: 582, s: 0.62 })}
  ${tangSeng({ x: 230, y: 722, s: 1.42, arms: 'pray', face: 'stern', look: 'right' })}
  <ellipse cx="620" cy="708" rx="170" ry="17" fill="#2b3a2a" opacity="0.18"/>
  <g transform="rotate(-74 ${fallen.x + 130} ${fallen.y - 20})">${wukong({ x: fallen.x + 130, y: fallen.y + 20, s: 1.4, legs: 'jump', arms: 'head', face: 'pain', band: true, shadowless: true })}</g>
  ${staff(766, 752, 990, 706, 13)}
  ${grassTufts([[60, 620], [420, 620], [980, 640], [470, 760]], '#5f7f4c')}${flowers([[340, 630, '#f6f0e8'], [800, 640, '#f2a6b4']])}`);

export const pictures = [
  { name: 'p3', svg: p3 },
  { name: 'p4', svg: p4 },
  { name: 'p5', svg: p5 },
];
