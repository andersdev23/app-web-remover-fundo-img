// Background removal runs in the browser. The smaller model is optional because
// speed and model size come at the expense of detail in some images.
export async function removeImageBackground(file, { mode = 'quality', onProgress } = {}) {
  const { removeBackground } = await import('@imgly/background-removal');
  const config = {
    model: mode === 'fast' ? 'isnet_quint8' : 'isnet_fp16',
    output: { format: 'image/png' },
    progress: onProgress,
  };

  let gpuAvailable = false;
  try {
    gpuAvailable = Boolean(await globalThis.navigator?.gpu?.requestAdapter());
  } catch {
    // Unsupported or blocked WebGPU: use the CPU implementation.
  }
  return runWithGpuFallback(device => removeBackground(file, { ...config, device }), gpuAvailable);
}

export async function runWithGpuFallback(run, gpuAvailable) {
  if (gpuAvailable) {
    try {
      return await run('gpu');
    } catch (error) {
      console.warn('Aceleração gráfica indisponível; usando processamento padrão.', error);
    }
  }
  return run('cpu');
}

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Não foi possível abrir a imagem para ajustes.'));
    image.src = url;
  });
}

// Keep the editing canvas at the original resolution; CSS may scale its preview.
export async function createRetouchCanvas(originalUrl, resultUrl) {
  const [originalImage, resultImage] = await Promise.all([loadImage(originalUrl), loadImage(resultUrl)]);
  const canvas = document.createElement('canvas');
  canvas.width = originalImage.naturalWidth;
  canvas.height = originalImage.naturalHeight;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('O navegador não conseguiu abrir o editor.');
  context.drawImage(resultImage, 0, 0, canvas.width, canvas.height);
  return { canvas, originalImage };
}

// Coordinates and radius use canvas pixels, not CSS pixels. Restore copies only
// the painted region from the original; erase makes only that region transparent.
export function paintRetouchStroke(canvas, originalImage, from, to, radius, mode) {
  const ctx = canvas.getContext('2d');
  if (!ctx || !from || !to || !(radius > 0)) return;
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const length = Math.hypot(dx, dy);
  const nx = length ? -dy / length * radius : 0;
  const ny = length ? dx / length * radius : 0;
  ctx.save();
  ctx.beginPath();
  ctx.arc(from.x, from.y, radius, 0, Math.PI * 2);
  if (length) {
    ctx.moveTo(from.x + nx, from.y + ny);
    ctx.lineTo(from.x - nx, from.y - ny);
    ctx.lineTo(to.x - nx, to.y - ny);
    ctx.lineTo(to.x + nx, to.y + ny);
    ctx.closePath();
    ctx.moveTo(to.x + radius, to.y);
    ctx.arc(to.x, to.y, radius, 0, Math.PI * 2);
  }
  ctx.clip();
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (mode === 'restore') ctx.drawImage(originalImage, 0, 0, canvas.width, canvas.height);
  ctx.restore();
}

export function canvasToPng(canvas) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Não foi possível salvar a imagem.')), 'image/png');
  });
}
