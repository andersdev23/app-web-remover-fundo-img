import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hasVisibleAlpha, runWithGpuFallback } from '../src/imageProcessing.js';

test('detecta imagem transparente ou quase invisível sem descartar objetos pequenos', () => {
  assert.equal(hasVisibleAlpha(new Uint8Array([255, 255, 255, 0, 0, 0, 0, 0])), false);
  assert.equal(hasVisibleAlpha(new Uint8Array([0, 0, 0, 0, 255, 255, 255, 1])), false);
  assert.equal(hasVisibleAlpha(new Uint8Array([0, 0, 0, 255])), true);
  assert.equal(hasVisibleAlpha(new Uint8Array([0,0,0,255, 0,0,0,255, 0,0,0,255, 0,0,0,255, 0,0,0,0])), true);
});

test('tenta CPU quando GPU retorna resultado vazio', async () => {
  const attempts = [];
  const value = await runWithGpuFallback(async device => {
    attempts.push(device);
    return device === 'gpu' ? 'empty' : 'visible';
  }, true, async result => result === 'visible');
  assert.equal(value, 'visible');
  assert.deepEqual(attempts, ['gpu', 'cpu']);
});

test('informa falha quando o resultado da CPU também está vazio', async () => {
  await assert.rejects(runWithGpuFallback(async () => 'empty', false, async () => false), /não conseguiu identificar/);
});

test('usa CPU quando a GPU lança erro', async () => {
  const attempts = [];
  const value = await runWithGpuFallback(async device => {
    attempts.push(device);
    if (device === 'gpu') throw new Error('GPU indisponível');
    return 'visible';
  }, true, async result => result === 'visible');
  assert.equal(value, 'visible');
  assert.deepEqual(attempts, ['gpu', 'cpu']);
});
