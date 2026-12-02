import React, { useState, useRef, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { ArrowDownToLine, ArrowRight, Check, Copy, Eraser, ImagePlus, LoaderCircle, Moon, Paintbrush, RotateCcw, Sun, Upload, X } from 'lucide-react';
import { removeImageBackground, createRetouchCanvas, paintRetouchStroke, canvasToPng } from './imageProcessing';
import './style.css';

function App() {
  const [theme, setTheme] = useState(() => { try { return localStorage.getItem('recorte-theme') || 'dark'; } catch { return 'dark'; } });
  const [original, setOriginal] = useState(null);
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState('');
  const [error, setError] = useState('');
  const [copyMessage, setCopyMessage] = useState('');
  const [view, setView] = useState('result');
  const [dragging, setDragging] = useState(false);
  const [quality, setQuality] = useState('quality');
  const [brush, setBrush] = useState(null);
  const [brushSize, setBrushSize] = useState(24);
  const [canUndo, setCanUndo] = useState(false);
  const input = useRef(null), active = useRef(0), edit = useRef(null), preview = useRef(null), drawing = useRef(null), undo = useRef(null);

  useEffect(() => { document.documentElement.dataset.theme = theme; try { localStorage.setItem('recorte-theme', theme); } catch { /* Storage may be unavailable. */ } }, [theme]);
  useEffect(() => () => { if (original?.url) URL.revokeObjectURL(original.url); }, [original]);
  useEffect(() => () => { if (result) URL.revokeObjectURL(result); }, [result]);
  useEffect(() => { drawPreview(); }, [result, view, brush]);

  function drawPreview() {
    if (!preview.current || !edit.current) return;
    const source = edit.current.canvas, target = preview.current;
    if (target.width !== source.width || target.height !== source.height) { target.width = source.width; target.height = source.height; }
    target.getContext('2d').clearRect(0, 0, target.width, target.height);
    target.getContext('2d').drawImage(source, 0, 0);
  }
  async function processFile(file) {
    if (!file) return;
    if (!['image/jpeg','image/png','image/webp'].includes(file.type)) { setError('Escolha uma imagem JPG, PNG ou WebP.'); return; }
    if (file.size > 20 * 1024 * 1024) { setError('A imagem precisa ter no máximo 20 MB.'); return; }
    const run = ++active.current, originalUrl = URL.createObjectURL(file);
    edit.current = null; undo.current = null; setCanUndo(false); setBrush(null);
    setError(''); setCopyMessage(''); setResult(null); setView('result'); setOriginal({ url: originalUrl, name: file.name }); setBusy(true); setProgress('Preparando sua imagem…');
    try {
      const blob = await removeImageBackground(file, { mode: quality, onProgress: (key, current, total) => {
        if (run !== active.current) return;
        if (key.includes('fetch')) setProgress(total ? `Baixando modelo de IA… ${Math.round(current / total * 100)}%` : 'Baixando modelo de IA…');
        else setProgress('Removendo o fundo…');
      }});
      if (run !== active.current) return;
      const resultUrl = URL.createObjectURL(blob);
      try {
        const editor = await createRetouchCanvas(originalUrl, resultUrl);
        if (run !== active.current) { URL.revokeObjectURL(resultUrl); return; }
        edit.current = editor; setResult(resultUrl); setProgress('');
      } catch (e) { URL.revokeObjectURL(resultUrl); throw e; }
    } catch (e) {
      console.error(e);
      if (run === active.current) setError(e?.code === 'EMPTY_RESULT'
        ? 'Não foi possível identificar o produto nesta imagem. Tente outra imagem ou uma foto com mais contraste.'
        : 'Não foi possível processar a imagem. Confira sua conexão e tente novamente.');
    } finally { if (run === active.current) setBusy(false); }
  }
  function reset() { active.current++; edit.current = null; undo.current = null; drawing.current = null; setCanUndo(false); setBrush(null); setOriginal(null); setResult(null); setBusy(false); setError(''); setCopyMessage(''); setProgress(''); if (input.current) input.current.value = ''; }
  async function currentBlob() { return edit.current ? canvasToPng(edit.current.canvas) : (await fetch(result)).blob(); }
  async function download() {
    try { const blob = await currentBlob(); const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = `${original.name.replace(/\.[^.]+$/, '')}-sem-fundo.png`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); }
    catch { setError('Não foi possível gerar o PNG. Tente novamente.'); }
  }
  async function copyImage() {
    setCopyMessage('');
    try {
      if (!navigator.clipboard?.write || typeof ClipboardItem === 'undefined') throw new Error('Clipboard unavailable');
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': currentBlob() })]);
      setCopyMessage('Imagem copiada! Agora você pode colá-la onde quiser.');
    } catch { setCopyMessage('Não foi possível copiar. Verifique a permissão do navegador ou baixe o PNG.'); }
  }
  function point(e) {
    const rect = e.currentTarget.getBoundingClientRect(), canvas = edit.current.canvas;
    return { x: (e.clientX - rect.left) * canvas.width / rect.width, y: (e.clientY - rect.top) * canvas.height / rect.height };
  }
  function paint(e, first = false) {
    if (!brush || !edit.current) return;
    const pos = point(e), canvas = edit.current.canvas;
    if (first) {
      const snapshot = document.createElement('canvas'); snapshot.width = canvas.width; snapshot.height = canvas.height;
      snapshot.getContext('2d').drawImage(canvas, 0, 0); undo.current = snapshot; setCanUndo(true);
      drawing.current = pos; e.currentTarget.setPointerCapture(e.pointerId);
    }
    if (!drawing.current) return;
    const radius = brushSize * canvas.width / e.currentTarget.getBoundingClientRect().width / 2;
    paintRetouchStroke(canvas, edit.current.originalImage, drawing.current, pos, radius, brush);
    drawing.current = pos; drawPreview();
  }
  function stopPainting() { drawing.current = null; }
  function undoStroke() { if (!undo.current || !edit.current) return; const canvas = edit.current.canvas, ctx = canvas.getContext('2d'); ctx.clearRect(0, 0, canvas.width, canvas.height); ctx.drawImage(undo.current, 0, 0); undo.current = null; setCanUndo(false); drawPreview(); }

  return <div className="app">
    <header className="header"><a className="brand" href="/" aria-label="Recorte, início"><span className="brand-mark"><span></span><span></span><span></span><span></span></span>recorte<span className="brand-dot">.</span></a><div className="header-actions"><span className="header-note"><span className="status-dot"></span> Seu estúdio de imagens</span><button className="theme-toggle" type="button" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} aria-label={theme === 'dark' ? 'Ativar tema claro' : 'Ativar tema escuro'} title={theme === 'dark' ? 'Ativar tema claro' : 'Ativar tema escuro'}>{theme === 'dark' ? <Sun size={18}/> : <Moon size={18}/>}<span>{theme === 'dark' ? 'Tema claro' : 'Tema escuro'}</span></button></div></header>
    <main>
      <section className="intro"><div><h1>Seu produto em destaque<span className="headline-dot">.</span></h1><p>Remova o fundo das suas imagens e crie recortes prontos para usar em qualquer lugar.</p></div><div className="intro-aside"><span className="aside-line"></span><p>SEU ESTÚDIO CRIATIVO<br/><strong>Simples. Direto. Seu.</strong></p></div></section>
      <section className="workspace" aria-label="Editor de imagem"><div className="workspace-head"><h2>{original ? 'Sua imagem' : 'Comece por aqui'}</h2><span className="format-label">JPG, PNG ou WEBP <span>·</span> até 20 MB</span></div>
        <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={e => { processFile(e.target.files?.[0]); e.target.value=''; }}/>
        {!original ? <><div className={`dropzone ${dragging ? 'dragging' : ''}`} onDragOver={e => {e.preventDefault(); setDragging(true)}} onDragLeave={() => setDragging(false)} onDrop={e => {e.preventDefault(); setDragging(false); processFile(e.dataTransfer.files?.[0])}}><div className="upload-art"><div className="upload-art-inner"><ImagePlus size={27} strokeWidth={1.5}/></div></div><h3>Solte sua imagem aqui</h3><p>ou escolha um arquivo do seu dispositivo</p><button className="primary" onClick={() => input.current?.click()}><Upload size={17}/> Escolher imagem <ArrowRight size={17}/></button><span className="drop-hint">Sua imagem é processada no seu navegador.</span></div><fieldset className="quality-options"><legend>Como deseja processar?</legend><label><input type="radio" name="quality" value="quality" checked={quality === 'quality'} onChange={() => setQuality('quality')}/><span><strong>Mais detalhes</strong><small>Recomendado para produtos e bordas delicadas</small></span></label><label><input type="radio" name="quality" value="fast" checked={quality === 'fast'} onChange={() => setQuality('fast')}/><span><strong>Mais rápido</strong><small>Modelo menor, que pode perder detalhes</small></span></label></fieldset></> : <div className="editor"><div className="editor-toolbar"><div className="tabs" role="group" aria-label="Visualização"><button aria-pressed={view === 'result'} className={view === 'result' ? 'active' : ''} onClick={() => setView('result')}>Sem fundo</button><button aria-pressed={view === 'original'} className={view === 'original' ? 'active' : ''} onClick={() => setView('original')}>Original</button></div><button className="text-button" aria-label="Remover imagem" onClick={reset}><X size={16}/> Remover imagem</button></div><div className="preview">{view === 'original' || !result ? <img src={original.url} alt="Imagem original"/> : <canvas ref={preview} className={brush ? 'painting' : ''} aria-label="Imagem com fundo removido" onPointerDown={e => paint(e, true)} onPointerMove={e => paint(e)} onPointerUp={stopPainting} onPointerCancel={stopPainting}/>}{busy && <div className="loading" role="status"><LoaderCircle className="spin" size={28}/><strong>{progress}</strong><span>Na primeira vez, o download do modelo pode levar alguns minutos.</span></div>}</div>{result && <div className="retouch"><div className="retouch-heading"><div><strong>Ajustar recorte</strong><p>Recupere ou apague partes com o pincel. Use um tamanho pequeno nas bordas para não trazer o fundo de volta.</p></div></div><div className="retouch-controls"><div className="tabs" role="group" aria-label="Ferramenta de ajuste"><button className={brush === 'restore' ? 'active' : ''} aria-pressed={brush === 'restore'} onClick={() => {setView('result'); setBrush(brush === 'restore' ? null : 'restore')}}><Paintbrush size={15}/> Recuperar</button><button className={brush === 'erase' ? 'active' : ''} aria-pressed={brush === 'erase'} onClick={() => {setView('result'); setBrush(brush === 'erase' ? null : 'erase')}}><Eraser size={15}/> Apagar</button></div><label className="brush-size">Tamanho <input type="range" min="6" max="100" value={brushSize} onChange={e => setBrushSize(Number(e.target.value))} disabled={!brush}/></label><button className="text-button undo" disabled={!canUndo} onClick={undoStroke}><RotateCcw size={15}/> Desfazer último traço</button></div></div>}<div className="editor-footer"><div><strong>{result ? 'Seu recorte está pronto' : busy ? 'Estamos cuidando disso.' : 'Sua imagem está aqui.'}</strong><p>{result ? 'Revise o resultado antes de baixar.' : 'O processamento acontece no seu navegador.'}</p></div><div className="actions">{!busy && !result && <button className="secondary" onClick={() => input.current?.click()}><RotateCcw size={16}/> Tentar outra imagem</button>}<button className="secondary" disabled={!result || busy} onClick={copyImage}><Copy size={16}/> Copiar imagem</button><button className="primary" disabled={!result || busy} onClick={download}><ArrowDownToLine size={17}/> Baixar PNG</button></div></div></div>}
        {copyMessage && <p className="copy-message" role="status">{copyMessage}</p>}{error && <div className="error" role="alert">{error} <button onClick={() => input.current?.click()}>Escolher imagem</button></div>}
      </section>
      <div className="benefits"><div><span className="benefit-icon"><Check size={15}/></span><p><strong>Fundo transparente</strong><br/>Pronto para usar em qualquer lugar</p></div><div><span className="benefit-icon"><Check size={15}/></span><p><strong>Direto no navegador</strong><br/>Sua imagem fica no seu dispositivo</p></div><div><span className="benefit-icon"><Check size={15}/></span><p><strong>Ajuste quando precisar</strong><br/>Recupere detalhes manualmente</p></div></div>
    </main><footer><span>recorte<span className="brand-dot">.</span></span><p>Feito para dar espaço às suas ideias.</p><span>CRIE COM LIBERDADE</span></footer>
  </div>
}

createRoot(document.getElementById('root')).render(<App/>);

