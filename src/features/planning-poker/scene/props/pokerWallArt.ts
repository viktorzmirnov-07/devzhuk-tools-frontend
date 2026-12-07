const panoramaWidth = 1024, panoramaHeight = 256;

// A single panorama spans the three decorative frames.
export const paintPokerLandscape = (ctx: CanvasRenderingContext2D) => {
  const sky = ctx.createLinearGradient(0, 0, 0, panoramaHeight);
  sky.addColorStop(0, '#b6bbae'); sky.addColorStop(.64, '#e8c69a');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, panoramaWidth, panoramaHeight);
  ctx.fillStyle = '#d9854f'; ctx.beginPath(); ctx.arc(715, 86, 37, 0, Math.PI * 2); ctx.fill();
  ['#aa9f86', '#9a8571', '#788983', '#476d68', '#345451'].forEach((color, i) => {
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.moveTo(0, panoramaHeight);
    for (let x = 0; x <= panoramaWidth; x += 4) {
      const y = 98 + i * 23 + Math.sin(x * .008 + i * 2.1) * 21 + Math.cos(x * .018 - i) * 10
        + Math.sin(x * .036 + i) * 3;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(panoramaWidth, panoramaHeight); ctx.fill();
  });
};
