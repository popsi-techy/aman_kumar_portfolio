/**
 * Four engraved marks, one for each thing the portfolio is about: a key for
 * identity, a device for endpoints, candles for trading, a pencil for design.
 */
const paths = [
  'M40 50a13 13 0 1 0-.1 0M49 41l28 28M66 58l9-9M74 66l7-7',
  'M26 32h48v31H26zM18 72h64',
  'M34 24v12M34 62v14M27 36h14v26H27zM64 22v10M64 54v16M57 32h14v22H57z',
  'M28 72l5-17 32-32 12 12-32 32zM58 30l12 12',
];

export function drawIcons(size = 128) {
  const canvas = document.createElement('canvas');
  canvas.width = size * 4;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, canvas.width, size);
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 5;
  ctx.lineCap = ctx.lineJoin = 'round';
  paths.forEach((d, i) => {
    ctx.setTransform(size / 100, 0, 0, size / 100, i * size, 0);
    ctx.stroke(new Path2D(d));
  });
  return canvas;
}
