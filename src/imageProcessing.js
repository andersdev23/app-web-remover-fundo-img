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
  return runWithGpuFallback(
    device => removeBackground(file, { ...config, device }),
    gpuAvailable,
    hasVisibleContent,
  );
}

// Some graphics drivers can return a valid PNG with an empty mask without
// throwing. Check the actual pixels before treating a GPU attempt as a success.
export async function runWithGpuFallback(run, gpuAvailable, validate = async () => true) {
  if (gpuAvailable) {
    try {
      const result = await run('gpu');
      if (await validate(result)) return result;
      console.warn('A aceleração gráfica produziu um resultado vazio; tentando novamente.');
    } catch (error) {
      console.warn('Aceleração gráfica indisponível; usando processamento padrão.', error);
    }
  }
  const result = await run('cpu');
  if (!await validate(result)) {
    const error = new Error('O modelo não conseguiu identificar o objeto. Tente outra imagem ou ajuste o contraste.');
    error.code = 'EMPTY_RESULT';
    throw error;
  }
  return result;
}

// A nearly invisible mask must not be presented as a successful cutout.
// Four faint pixels are enough to pass, avoiding rejection of small subjects.
export function hasVisibleAlpha(pixels) {
  const required = Math.min(4, pixels.length / 4);
  let visible = 0;
  for (let i = 3; i < pixels.length; i += 4) {
    if (pixels[i] >= 16 && ++visible >= required) return true;
  }
  return false;
}

async function hasVisibleContent(blob) {
  const url = URL.createObjectURL(blob);
  try {
    const image = await loadImage(url);
    const canvas = document.createElement('canvas');
    if (!image.naturalWidth || !image.naturalHeight) throw new Error('Não foi possível verificar o resultado.');
    // Bound canvas memory for photos from modern high-resolution cameras.
    const scale = Math.min(1, 1024 / Math.max(image.naturalWidth, image.naturalHeight));
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) throw new Error('Não foi possível verificar o resultado.');
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return hasVisibleAlpha(context.getImageData(0, 0, canvas.width, canvas.height).data);
  } finally {
    URL.revokeObjectURL(url);
  }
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
