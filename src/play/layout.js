export function createLayout({ width, height, lanes, safeBottom = 0 }) {
  const stageWidth = Math.min(560, width);
  const laneWidth = stageWidth / lanes;
  const left = (width - stageWidth) / 2;
  const stageBottom = height - safeBottom;
  const judgeY = stageBottom - Math.max(120, height * 0.18);

  return {
    laneWidth, left, judgeY, stageBottom,
    laneX: pos => left + (pos + 0.5) * laneWidth,
    yAt: (noteTime, now, approach) => (1 - (noteTime - now) / approach) * judgeY,
    lanePosAt: x => Math.max(0, Math.min(lanes - 1e-9, (x - left) / laneWidth)),
  };
}
