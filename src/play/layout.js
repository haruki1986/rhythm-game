const FAR = 0.34;
const DEPTH = 1 / FAR - 1;

export function createLayout({ width, height, lanes, safeBottom = 0 }) {
  const stageWidth = Math.min(560, width);
  const laneWidth = stageWidth / lanes;
  const left = (width - stageWidth) / 2;
  const stageBottom = height - safeBottom;
  const judgeY = stageBottom - Math.max(120, height * 0.18);
  const topY = height * 0.43;
  const vy = (topY - FAR * judgeY) / (1 - FAR);
  const depthY = judgeY - vy;
  const center = width / 2;
  const laneX = pos => left + (pos + 0.5) * laneWidth;

  return {
    lanes, laneWidth, left, judgeY, stageBottom, topY, laneX,
    pointAt(pos, noteTime, now, approach, point = {}) {
      const offset = (noteTime - now) / approach;
      const scale = offset >= 0 ? 1 / (1 + offset * DEPTH) : 1 - offset * DEPTH;
      point.x = offset === 0 ? laneX(pos) : center + (laneX(pos) - center) * scale;
      point.y = offset === 0 ? judgeY : topY + (scale - FAR) * depthY;
      point.scale = scale;
      return point;
    },
    lanePosAt(x, y) {
      if (y < judgeY) {
        const scale = y <= topY ? FAR : (y - vy) / depthY;
        x = center + (x - center) / scale;
      }
      return Math.max(0, Math.min(lanes - 1e-9, (x - left) / laneWidth));
    },
  };
}
