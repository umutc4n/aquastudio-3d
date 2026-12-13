import type { FishSpecies } from '../../types/aquarium';

type Canvas = CanvasRenderingContext2D;
type Pattern = FishSpecies['pattern'];

// All skin painters work in the same 512 × 256 flank projection.
function spot(ctx: Canvas, x: number, y: number, rx: number, ry: number, color: string, angle = 0) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, angle, 0, 2 * Math.PI);
  ctx.fill();
}

function wash(ctx: Canvas, ...colors: string[]) {
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  colors.forEach((color, index) => g.addColorStop(index / (colors.length - 1), color));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 256);
}

function band(ctx: Canvas, x: number, width: number, bend: number, color: string) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(x, -12);
  ctx.bezierCurveTo(x + bend, 72, x + bend * 0.4, 190, x - bend, 280);
  ctx.stroke();
}

export function paintMarkings(ctx: Canvas, pattern: Pattern): void {
  switch (pattern) {
    case 'porcupine':
    case 'pea': {
      const pea = pattern === 'pea';
      wash(ctx, pea ? '#63722e' : '#80502c', pea ? '#c4bc31' : '#d69647',
        pea ? '#ffdf50' : '#ffd58d', '#fff3cd', '#fffbee');
      if (!pea) band(ctx, 54, 43, 14, '#59371ec4');
      for (const [x, y, r] of [[10, 12, 27], [108, 49, 24], [174, 9, 43], [202, 108, 16],
        [283, 52, 36], [337, 117, 22], [390, 5, 38], [440, 89, 22], [502, 32, 25]]) {
        spot(ctx, x, y, r, 1.28*r, pea ? '#364026' : '#613920', -0.45);
        spot(ctx, x + r / 2, y + r / 2, r * 0.82, r * 0.91, pea ? '#364026' : '#613920');
      }
      for (let i = 0; i < (pea ? 22 : 82); i++) {
        const x = (i * 211) % 512, y = 12 + (i * i * 53) % 156;
        spot(ctx, x, y, 3 + i%3, 4, pea ? '#ebff9d' : '#35221b');
      }
      break;
    }
    case 'guppy':
      wash(ctx, '#17356c', '#0ce7ed', '#3cbccc', '#c4ffe6', '#ffdcc4');
      for (const [x, y, r] of [[165, 70, 24], [235, 145, 20], [315, 47, 36], [413, 114, 28], [487, 43, 27]]) {
        spot(ctx, x, y, r, r*1.45, '#ff621e', 0.5);
        spot(ctx, x+17, y+19, r*0.68, r*0.9, '#101736');
      }
      break;
    case 'fantail':
      wash(ctx, '#ff5b08', '#ff8d19', '#ffbc49', '#fff1de', '#fffaf6');
      spot(ctx, 215, 133, 77, 109, '#fff5e6', 0.43);
      spot(ctx, 333, 222, 115, 76, '#fff5e6');
      spot(ctx, 20, 110, 114, 117, '#ff5415');
      spot(ctx, 364, 24, 121, 117, '#f4510b');
      spot(ctx, 404, 124, 54, 49, '#f4510b');
      break;
    case 'barb':
      wash(ctx, '#b75417', '#ffad40', '#ffce68', '#fff2bd');
      for (const x of [85, 201, 338, 458]) band(ctx, x, x === 85 ? 34 : 54, 16, '#191827');
      spot(ctx, 0, 135, 45, 112, '#fb3e15');
      break;
    case 'banggai':
      wash(ctx, '#a6b9be', '#e2eded', '#c0ccd7', '#ffffff');
      for (const x of [93, 244, 383]) band(ctx, x, 49, -13, '#111524');
      for (let i = 0; i < 49; i++) spot(ctx, 115+(i*67)%296, 15+(i*49)%219, 4.2, 4.2, '#fff');
      break;
    case 'copperband':
      wash(ctx, '#ffdd87', '#fffef8', '#f1f9ff', '#fff8dc');
      for (const x of [123, 238, 358, 470]) {
        const width = x === 123 ? 27 : 51;
        band(ctx, x, width+8, 14, '#8e4419');
        band(ctx, x, width, 14, '#ffab16');
        band(ctx, x-6, 6, 14, '#ffd652');
      }
      spot(ctx, 387, 51, 34, 36, '#fff');
      spot(ctx, 387, 51, 27, 29, '#111326');
      break;
    case 'emperor':
      wash(ctx, '#0c237c', '#204bd2', '#202cc2', '#5632a3');
      for (let y = -16; y < 305; y += 23) {
        ctx.strokeStyle = '#ffdf24';
        ctx.lineWidth = 11;
        ctx.beginPath();
        ctx.moveTo(150, y);
        ctx.bezierCurveTo(238, y-16, 336, y+2, 520, y+56);
        ctx.stroke();
      }
      band(ctx, 145, 83, 22, '#28eaff');
      band(ctx, 145, 66, 22, '#0c1024');
      spot(ctx, 44, 106, 97, 48, '#aae7f7', 0.38);
      spot(ctx, 44, 106, 97, 38, '#131432', 0.38);
      break;
    case 'lionfish':
      wash(ctx, '#f9cf95', '#fff7de', '#ffedd2');
      for (let i = 0; i < 9; i++) {
        const x = 23 + i * 59;
        band(ctx, x, 28, 26, '#84241e');
        band(ctx, x+21, 6, 25, '#b25029');
        band(ctx, x-5, 9, 24, '#571b20');
      }
      break;
  }
}

export function finishSkin(ctx: Canvas, species: FishSpecies) {
  const { bodyShape, pattern } = species;
  const smooth = ['shark', 'eel', 'puffer'].includes(bodyShape);
  if (!smooth) {
    const step = ['fantail', 'betta-veil', 'barb'].includes(pattern) ? 19 : 14;
    for (let row = 0; row < 256 / step; row++) {
      for (let x = 145 + row % 2 * step / 2; x < 488; x += step) {
        const y = row * step + Math.sin(x / 68) * 3.8;
        const glimmer = 0.09 + 0.1 * Math.cos(x * 7 + row * 39) ** 2;
        ctx.beginPath();
        ctx.ellipse(x, y, step * 0.67, step * 0.61, 0, -1.3, 1.3);
        ctx.strokeStyle = '#21121430';
        ctx.lineWidth = 2.1;
        ctx.stroke();
        spot(ctx, x+step*0.4, y-3, step*0.32, step*0.135, 'rgba(224, 255, 251, ' + glimmer + ')', 0.63);
      }
    }
  }
  wash(ctx, '#05162955', '#ffffff0c', '#fffbd51e', '#38221b12', '#fff9d829');
  if (!smooth) {
    ctx.beginPath();
    const gill = bodyShape === 'butterfly' ? 181 : 139;
    ctx.moveTo(gill-33, 51);
    ctx.bezierCurveTo(gill+48, 82, gill+24, 181, gill-12, 209);
    ctx.strokeStyle = '#210f175d';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.strokeStyle = '#fff7d883';
    ctx.lineWidth = 1.6;
    ctx.stroke();
  }
  if (pattern !== 'piranha') {
    const y = bodyShape === 'shark' ? 178 : 134;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.quadraticCurveTo(29, y+22, bodyShape === 'eel' ? 34 : 51, y+10);
    ctx.strokeStyle = '#271723c9';
    ctx.lineWidth = 4;
    ctx.stroke();
    spot(ctx, bodyShape === 'eel' ? 16 : 34, 91, 3, 4, '#21212fb8');
  }
}

// Root, midspan, trim, margin. The front and tail need different pigments.
type Palette = [string, string, string, string];
const colors: Record<Pattern, Palette> = {
  clown: ['#ff7312', '#ff8a12', '#161118', '#fffadd'],
  'tang-blue': ['#145bf6', '#2139bc', '#080d44', '#72e9ff'],
  'tang-yellow': ['#ffc51c', '#ffe41a', '#ffca17', '#fefaa4'],
  neon: ['#accbef', '#aed8db77', '#bff3fa', '#ecffff66'],
  'angel-stripes': ['#aaa99a', '#b0c2c9aa', '#18232e', '#d8faff'],
  'betta-veil': ['#3f137a', '#db104b', '#941458', '#39f6ff'],
  discus: ['#cf480d', '#ff7040', '#882625', '#2dfbf1'],
  cory: ['#917554', '#b78f5c99', '#402c1a', '#e2ce9f'],
  gramma: ['#7128be', '#b344dc', '#5f2095', '#ffa421'],
  firefish: ['#ffe3b8', '#ec4528', '#5a1349', '#ffad43'],
  pleco: ['#452a1b', '#976139', '#422619', '#ecbd81'],
  blenny: ['#716236', '#a1956c', '#4a422e', '#d3e9ad'],
  piranha: ['#c94824', '#aa3429', '#191523', '#e89845'],
  eel: ['#211524', '#6e2023', '#ff391d', '#ffb04d'],
  shark: ['#5e7589', '#869aaf', '#131c29', '#0a1322'],
  lionfish: ['#6b1411', '#dd7a49', '#792022', '#fff4e7'],
  pea: ['#dfac28', '#fae06d9c', '#879a39', '#fffadc'],
  porcupine: ['#b67b3a', '#ffd98cbf', '#844c2b', '#fffce1'],
  guppy: ['#22f4fa', '#ff7921', '#ef2826', '#151a35'],
  fantail: ['#ff5216', '#ffa646', '#fff6dcbb', '#fffef9'],
  barb: ['#9e1615', '#fa3614', '#15131a', '#f74119'],
  copperband: ['#fff6c9', '#ffbd3b', '#f6700d', '#fffed9'],
  emperor: ['#2532c8', '#3a61ff', '#171960', '#4af9ff'],
  banggai: ['#25212a', '#29292e', '#151521', '#f2f6ff'],
};

export function paintFin(ctx: Canvas, pattern: Pattern, tail: boolean) {
  let palette = colors[pattern];
  if (tail && ['gramma', 'emperor', 'tang-blue'].includes(pattern)) {
    palette = ['#ffa80a', '#ffe821', '#ffcc14', pattern === 'tang-blue' ? '#14162d' : '#fff477'];
  }
  const gradient = ctx.createLinearGradient(0, 0, 256, 0);
  [0, 0.64, 0.86, 0.97].forEach((stop, i) => gradient.addColorStop(stop, palette[i]));
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i <= 24; i++) {
    const y = i*256/24;
    ctx.fillStyle = i%2 ? '#240d2233' : '#27122952';
    ctx.fillRect(0, y, 256, 2.8);
    ctx.fillStyle = '#fffee380';
    ctx.fillRect(0, y+3, 256, 1.5);
    if (pattern === 'lionfish' || pattern === 'banggai' || pattern === 'guppy' || pattern === 'pleco') {
      for (let j = 0; j < 4; j++) {
        const x = 41 + j*55 + i%2 * 16;
        const light = pattern === 'banggai' || pattern === 'pleco';
        spot(ctx, x, y, light ? 5 : 10, 4.5, light ? '#ffffff' : '#1a0e1b');
      }
    }
  }
}
