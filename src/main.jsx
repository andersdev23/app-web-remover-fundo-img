import React, { useState, useRef, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { ArrowDownToLine, ArrowRight, Check, Copy, ImagePlus, LoaderCircle, RotateCcw, Sparkles, Upload, X } from 'lucide-react';
import './style.css';

function App() {
  const [original, setOriginal] = useState(null);
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState('');
  const [error, setError] = useState('');
  const [copyMessage, setCopyMessage] = useState('');
  const [view, setView] = useState('result');
  const [dragging, setDragging] = useState(false);
  const input = useRef(null);
  const active = useRef(0);
  useEffect(() => () => { if (original?.url) URL.revokeObjectURL(original.url); }, [original]);
  useEffect(() => () => { if (result) URL.revokeObjectURL(result); }, [result]);

  async function processFile(file) {
    if (!file) return;
    if (!['image/jpeg','image/png','image/webp'].includes(file.type)) { setError('Escolha uma imagem JPG, PNG ou WebP.'); return; }
    if (file.size > 20 * 1024 * 1024) { setError('A imagem precisa ter no máximo 20 MB.'); return; }
    const run = ++active.current;
    setError(''); setCopyMessage(''); setResult(null); setView('result'); setOriginal({ url: URL.createObjectURL(file), name: file.name }); setBusy(true); setProgress('Preparando sua imagem…');
    try {
      const { removeBackground } = await import('@imgly/background-removal');
      const blob = await removeBackground(file, { progress: (key, current, total) => {
        if (run !== active.current) return;
        if (key.includes('fetch')) setProgress(total ? `Baixando modelo de IA… ${Math.round(current / total * 100)}%` : 'Baixando modelo de IA…');
        else setProgress('Removendo o fundo…');
      }});
      if (run === active.current) { setResult(URL.createObjectURL(blob)); setProgress(''); }
    } catch (e) {
      console.error(e);
      if (run === active.current) setError('Não foi possível processar a imagem. Confira sua conexão e tente novamente.');
    } finally { if (run === active.current) setBusy(false); }
  }
  function reset() { active.current++; setOriginal(null); setResult(null); setBusy(false); setError(''); setCopyMessage(''); setProgress(''); if (input.current) input.current.value = ''; }
  function download() { const a = document.createElement('a'); a.href = result; a.download = `${original.name.replace(/\.[^.]+$/, '')}-sem-fundo.png`; a.click(); }
  async function copyImage() {
    setCopyMessage('');
    try {
      if (!navigator.clipboard?.write || typeof ClipboardItem === 'undefined') throw new Error('Clipboard unavailable');
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': fetch(result).then(response => response.blob()) })]);
      setCopyMessage('Imagem copiada! Agora você pode colá-la onde quiser.');
    } catch {
      setCopyMessage('Não foi possível copiar. Verifique a permissão do navegador ou baixe o PNG.');
    }
  }
  return <div className="app">
    <header className="header"><a className="brand" href="/" aria-label="Recorte, início"><span className="brand-mark"><span></span><span></span><span></span><span></span></span>recorte<span className="brand-dot">.</span></a><span className="header-note"><span className="status-dot"></span> Seu estúdio de imagens</span></header>
    <main>
      <section className="intro"><div><div className="pill"><Sparkles size={14}/> SIMPLES ASSIM</div><h1>Uma imagem.<br/><em>Novas possibilidades.</em></h1><p>Remova o fundo das suas imagens em poucos instantes e deixe suas ideias em destaque.</p></div><div className="intro-aside"><span className="asterisk">✳</span><p>O essencial fica.<br/><strong>O fundo vai embora.</strong></p></div></section>
      <section className="workspace" aria-label="Editor de imagem"><div className="workspace-head"><div><span className="workspace-label">SEU ESPAÇO DE CRIAÇÃO</span><h2>{original ? 'Sua imagem' : 'Comece por aqui'}</h2></div><span className="format-label">JPG, PNG ou WEBP <span>·</span> até 20 MB</span></div>
        <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={e => { processFile(e.target.files?.[0]); e.target.value=''; }}/>
        {!original ? <div className={`dropzone ${dragging ? 'dragging' : ''}`} onDragOver={e => {e.preventDefault(); setDragging(true)}} onDragLeave={() => setDragging(false)} onDrop={e => {e.preventDefault(); setDragging(false); processFile(e.dataTransfer.files?.[0])}}><div className="upload-art"><div className="upload-art-inner"><ImagePlus size={27} strokeWidth={1.5}/></div><span className="art-spark">✦</span></div><h3>Solte sua imagem aqui</h3><p>ou escolha um arquivo do seu dispositivo</p><button className="primary" onClick={() => input.current?.click()}><Upload size={17}/> Escolher imagem <ArrowRight size={17}/></button><span className="drop-hint">A mágica começa com uma imagem.</span></div> : <div className="editor"><div className="editor-toolbar"><div className="tabs" role="group" aria-label="Visualização"><button className={view === 'result' ? 'active' : ''} onClick={() => setView('result')}>Sem fundo</button><button className={view === 'original' ? 'active' : ''} onClick={() => setView('original')}>Original</button></div><button className="text-button" onClick={reset}><X size={16}/> Remover imagem</button></div><div className="preview"><img src={view === 'original' || !result ? original.url : result} alt={view === 'original' || !result ? 'Imagem original' : 'Imagem com fundo removido'}/>{busy && <div className="loading"><LoaderCircle className="spin" size={28}/><strong>{progress}</strong><span>Na primeira vez, o download do modelo pode levar alguns minutos.</span></div>}</div><div className="editor-footer"><div><strong>{result ? 'Prontinho!' : busy ? 'Estamos cuidando disso.' : 'Sua imagem está aqui.'}</strong><p>{result ? 'Sua imagem está pronta para usar onde quiser.' : 'O processamento acontece no seu navegador.'}</p></div><div className="actions">{!busy && !result && <button className="secondary" onClick={() => input.current?.click()}><RotateCcw size={16}/> Tentar outra imagem</button>}<button className="secondary" disabled={!result || busy} onClick={copyImage}><Copy size={16}/> Copiar imagem</button><button className="primary" disabled={!result || busy} onClick={download}><ArrowDownToLine size={17}/> Baixar PNG</button></div></div></div>}
        {copyMessage && <p className="copy-message" role="status">{copyMessage}</p>}
        {error && <div className="error" role="alert">{error} <button onClick={() => input.current?.click()}>Escolher imagem</button></div>}
      </section>
      <div className="benefits"><div><span className="benefit-icon"><Check size={15}/></span><p><strong>Fundo transparente</strong><br/>Pronto para usar em qualquer lugar</p></div><div><span className="benefit-icon"><Check size={15}/></span><p><strong>Direto no navegador</strong><br/>Sua imagem fica no seu dispositivo</p></div><div><span className="benefit-icon"><Check size={15}/></span><p><strong>Sem complicação</strong><br/>Envie, recorte e baixe</p></div></div>
    </main><footer><span>recorte<span className="brand-dot">.</span></span><p>Feito para dar espaço às suas ideias.</p><span>CRIAR É SIMPLES ✳</span></footer>
  </div>
}

createRoot(document.getElementById('root')).render(<App/>);
