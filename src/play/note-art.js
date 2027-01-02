export const COLORS = ['#35edff', '#ffd16a', '#ff53c5', '#b595ff', '#bef878', '#ffa565'];
function shape(ctx, lane) {
  ctx.beginPath();
  switch (lane) {
    case 0:
      ctx.arc(0, 0, 12, 0, Math.PI * 2);
      break;
    case 1:
      for (let i = 0; i < 10; i++) {
        const angle = i * Math.PI / 5 - Math.PI / 2;
        const radius = i % 2 ? 7 : 15;
        ctx.lineTo(Math.cos(angle) * radius, Math.sin(angle) * radius);
      }
      break;
    case 2:
      ctx.moveTo(0, 13);
      ctx.bezierCurveTo(-31, -8, -5, -20, 0, -6);
      ctx.bezierCurveTo(5, -20, 31, -8, 0, 13);
      break;
    case 3:
      ctx.moveTo(0, -14);
      ctx.lineTo(15, 0);
      ctx.lineTo(0, 14);
      ctx.lineTo(-15, 0);
      break;
    case 4:
      ctx.moveTo(0, -14);
      ctx.lineTo(15, 12);
      ctx.lineTo(-15, 12);
      break;
    case 5:
      ctx.rect(-11, -11, 22, 22);
      break;
  }
  ctx.closePath();
}

const WHITE = '#fff5ff';

function glowStroke(ctx, color, width, blur) {
  ctx.shadowColor = color;
  ctx.shadowBlur = blur;
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
  ctx.shadowBlur = 0;
}

export function paintNote(ctx, lane) {
  const color = COLORS[lane];
  const glass = ctx.createLinearGradient(0, -16, 0, 16);
  glass.addColorStop(0, color + 'dc');
  glass.addColorStop(0.62, color + '64');
  glass.addColorStop(1, '#131235');
  ctx.beginPath();
  ctx.ellipse(0, 0, 24, 14, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#151236';
  ctx.fill();
  ctx.fillStyle = glass;
  ctx.fill();
  glowStroke(ctx, color, 4, 8);
  ctx.strokeStyle = WHITE;
  ctx.lineWidth = 1.35;
  ctx.stroke();

  ctx.save();
  ctx.scale(0.72, 0.61);
  shape(ctx, lane);
  ctx.fillStyle = WHITE;
  ctx.fill();
  glowStroke(ctx, color, 1.5, 4);
  ctx.restore();
}

export function paintRing(ctx, lane) {
  ctx.beginPath();
  ctx.ellipse(0, 0, 26, 15, 0, 0, Math.PI * 2);
  glowStroke(ctx, COLORS[lane], 5, 8);
  ctx.strokeStyle = WHITE;
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

export function paintSparks(ctx, lane) {
  for (let i = 0; i < 16; i++) {
    ctx.save();
    ctx.rotate(i * Math.PI / 8 + (i % 3) * 0.07);
    const distance = 27 + (i % 4) * 3;
    const length = i % 3 ? 5 + (i % 4) : 14;
    ctx.beginPath();
    ctx.moveTo(distance, 0);
    ctx.lineTo(distance + length, -1.5);
    ctx.lineTo(distance + length - 2, 1.6);
    ctx.closePath();
    ctx.fillStyle = i % 3 ? COLORS[lane] : WHITE;
    ctx.fill();
    ctx.restore();
  }
}

function plate(ctx, x, y, width, height, cut) {
  ctx.beginPath();
  ctx.moveTo(x + cut, y);
  ctx.lineTo(x + width - cut, y);
  ctx.lineTo(x + width, y + cut);
  ctx.lineTo(x + width - 4, y + height - cut);
  ctx.lineTo(x + width - cut - 4, y + height);
  ctx.lineTo(x + cut, y + height);
  ctx.lineTo(x, y + height - cut);
  ctx.lineTo(x + 4, y + cut);
  ctx.closePath();
}

export function paintKey(ctx, lane, width, height, lit) {
  const color = COLORS[lane];
  const cut = Math.min(12, width * 0.19);
  plate(ctx, 2, 1, width - 4, height - 2, cut);
  ctx.fillStyle = '#12112c';
  ctx.fill();
  ctx.strokeStyle = lit ? WHITE : '#8f83b3';
  ctx.lineWidth = 1;
  ctx.stroke();

  const glass = ctx.createLinearGradient(0, 4, width * 0.4, height - 4);
  glass.addColorStop(0, color + (lit ? 'fa' : '8c'));
  glass.addColorStop(0.34, lit ? '#2e2856' : '#211b46');
  glass.addColorStop(1, color + (lit ? 'de' : '72'));
  plate(ctx, 6, 5, width - 12, height - 10, cut - 2);
  ctx.fillStyle = glass;
  ctx.fill();
  glowStroke(ctx, color, lit ? 3 : 1.8, lit ? 10 : 5);

  ctx.save();
  ctx.translate(width / 2, height / 2);
  const iconScale = Math.min(width * 0.53, height * 0.55, 49) / 30;
  ctx.scale(iconScale, iconScale);
  shape(ctx, lane);
  if (lit) {
    ctx.fillStyle = color;
    ctx.fill();
  }
  glowStroke(ctx, color, 4.5, lit ? 8 : 4);
  ctx.strokeStyle = WHITE;
  ctx.lineWidth = 2.1;
  ctx.stroke();
  ctx.restore();
}

export function paintTrack(ctx, layout) {
  const { left, laneWidth, lanes, judgeY, stageBottom, topY } = layout;
  const width = laneWidth * lanes;
  const farLeft = layout.pointAt(-0.5, 1, 0, 1).x;
  const farRight = layout.pointAt(lanes - 0.5, 1, 0, 1).x;
  const shade = ctx.createLinearGradient(0, topY, 0, stageBottom);
  shade.addColorStop(0, '#10133800');
  shade.addColorStop(0.16, '#12153d9e');
  shade.addColorStop(0.72, '#15173ddb');
  shade.addColorStop(1, '#100d27f7');
  ctx.fillStyle = shade;
  ctx.beginPath();
  ctx.moveTo(farLeft, topY);
  ctx.lineTo(farRight, topY);
  ctx.lineTo(left + width, judgeY);
  ctx.lineTo(left + width, stageBottom);
  ctx.lineTo(left, stageBottom);
  ctx.lineTo(left, judgeY);
  ctx.closePath();
  ctx.fill();

  for (let boundary = 0; boundary <= lanes; boundary++) {
    const farX = layout.pointAt(boundary - 0.5, 1, 0, 1).x;
    const x = left + boundary * laneWidth;
    const edge = boundary === 0 || boundary === lanes;
    const color = boundary === 0 ? COLORS[0] : boundary === lanes ? COLORS[2] : '#bcaae9';
    const line = ctx.createLinearGradient(0, topY, 0, judgeY);
    line.addColorStop(0, color + '00');
    line.addColorStop(0.24, color + (edge ? '9a' : '40'));
    line.addColorStop(1, color + (edge ? 'ff' : 'ae'));
    ctx.beginPath();
    ctx.moveTo(farX, topY);
    ctx.lineTo(x, judgeY);
    ctx.lineTo(x, stageBottom);
    if (edge) {
      ctx.strokeStyle = line;
      ctx.globalAlpha = 0.3;
      ctx.lineWidth = 7;
      ctx.shadowColor = color;
      ctx.shadowBlur = 12;
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.shadowBlur = 0;
    }
    ctx.strokeStyle = line;
    ctx.lineWidth = edge ? 2.5 : 1;
    ctx.stroke();
  }

  const halo = ctx.createLinearGradient(0, judgeY - 15, 0, judgeY + 15);
  halo.addColorStop(0, '#bd6fff00');
  halo.addColorStop(0.5, '#bc61ffe0');
  halo.addColorStop(1, '#bd6fff00');
  ctx.fillStyle = halo;
  ctx.fillRect(left, judgeY - 15, width, 30);
  ctx.fillStyle = '#e5adff';
  ctx.fillRect(left, judgeY - 2, width, 4);
  ctx.fillStyle = WHITE;
  ctx.fillRect(left, judgeY - 1, width, 2);

  const rail = ctx.createLinearGradient(left, 0, left + width, 0);
  rail.addColorStop(0, COLORS[0]);
  rail.addColorStop(0.17, '#51477e');
  rail.addColorStop(0.83, '#51477e');
  rail.addColorStop(1, COLORS[2]);
  ctx.fillStyle = '#100f2b';
  ctx.fillRect(left, stageBottom - 12, width, 12);
  ctx.fillStyle = rail;
  ctx.fillRect(left, stageBottom - 12, width, 1);
}
