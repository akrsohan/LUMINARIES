import { useMemo, useState, type ChangeEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { tools } from '../data/tools';
import { DemoNotice, WorkspaceFrame } from '../components/WorkspaceFrame';
import { createLibraryItem, deleteDocument, getDocumentUrl, uploadDocument } from '../lib/data';
import { errorMessage } from '../lib/supabase';

function LocalMath({ expression }: { expression: string }) {
  const tokens = expression.replace(/sqrt\s*\(/gi, 'sqrt(').match(/sqrt|\d+(?:\.\d+)?|[()+\-*/^]/gi);
  if (!tokens || tokens.join('').replace(/\s/g, '') !== expression.replace(/\s/g, '')) throw new Error('Use numbers, parentheses, + − × ÷, ^, and sqrt().');
  let i = 0;
  const primary = (): number => {
    const token = tokens[i++];
    if (token === '(') { const value = expr(); if (tokens[i++] !== ')') throw new Error('Missing closing parenthesis.'); return value; }
    if (token?.toLowerCase() === 'sqrt') { if (tokens[i++] !== '(') throw new Error('Use sqrt(number).'); const value = expr(); if (tokens[i++] !== ')') throw new Error('Missing closing parenthesis.'); return Math.sqrt(value); }
    if (token === '-') return -primary();
    const value = Number(token); if (!Number.isFinite(value)) throw new Error('Expression is incomplete.'); return value;
  };
  const power = (): number => { let a = primary(); if (tokens[i] === '^') { i++; a **= power(); } return a; };
  const term = (): number => { let a = power(); while (tokens[i] === '*' || tokens[i] === '/') { const op = tokens[i++]; const b = power(); a = op === '*' ? a * b : a / b; } return a; };
  const expr = (): number => { let a = term(); while (tokens[i] === '+' || tokens[i] === '-') { const op = tokens[i++]; const b = term(); a = op === '+' ? a + b : a - b; } return a; };
  const result = expr(); if (i !== tokens.length || !Number.isFinite(result)) throw new Error('Could not calculate that expression.'); return result;
}

export default function ToolsPage({ forcedToolId }: { forcedToolId?: string }) {
  const { toolId } = useParams();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [input, setInput] = useState('');
  const [output, setOutput] = useState('Results will appear here...');
  const [toast, setToast] = useState('');
  const [busy, setBusy] = useState(false);
  const [uploaded, setUploaded] = useState<{ id: string; file_name: string; object_path: string } | null>(null);
  const selectedToolId = forcedToolId || toolId;
  const tool = tools.find((item) => item.id === selectedToolId);
  const visibleTools = useMemo(() => tools.filter((item) => `${item.name} ${item.description}`.toLowerCase().includes(query.toLowerCase())), [query]);

  function runLocal() {
    if (!input.trim()) { setOutput('Enter input first.'); return; }
    try {
      if (tool?.id === 'json-converter') {
        let parsed: unknown;
        try { parsed = JSON.parse(input); }
        catch { parsed = Object.fromEntries(input.split('\n').filter(Boolean).map((line, index) => { const split = line.indexOf(':'); return split > 0 ? [line.slice(0, split).trim(), line.slice(split + 1).trim()] : [`item_${index + 1}`, line.trim()]; })); }
        setOutput(JSON.stringify(parsed, null, 2));
      } else if (tool?.id === 'math-helper') {
        setOutput(`Expression: ${input}\nResult: ${LocalMath({ expression: input })}`);
      } else if (tool?.id === 'writing-assistant') {
        setOutput(`Local Check — Words: ${input.split(/\s+/).filter(Boolean).length} • AI rewrite is unavailable in this demo.`);
      } else setOutput('This tool requires an AI provider. It is not connected in this frontend milestone.');
    } catch (error) { setOutput(error instanceof Error ? error.message : 'Input could not be processed.'); }
  }
  const isLocalTool = tool?.id === 'writing-assistant' || tool?.id === 'json-converter' || tool?.id === 'math-helper';
  function runTool() {
    if (isLocalTool) runLocal();
    else setOutput('AI provider is not connected. No request was sent in this frontend milestone.');
  }
  async function save() {
    if (!output || output === 'Results will appear here...') { setToast('Run the tool first'); return; }
    try { await createLibraryItem({ title: `${tool?.name || 'Tool'} Output`, category: 'Saved AI Responses', content: output }); setToast('Saved to your library'); }
    catch (error) { setToast(errorMessage(error)); }
    window.setTimeout(() => setToast(''), 2600);
  }
  async function handleUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]; if (!file) return;
    setBusy(true); setToast('');
    try { const result = await uploadDocument(file) as { id: string; file_name: string; object_path: string }; setUploaded(result); setToast('File saved privately to your account'); }
    catch (error) { setToast(errorMessage(error)); }
    finally { setBusy(false); event.target.value = ''; }
  }
  async function openDocument() {
    if (!uploaded) return;
    try { const url = await getDocumentUrl(uploaded.object_path); window.open(url, '_blank', 'noopener,noreferrer'); }
    catch (error) { setToast(errorMessage(error)); }
  }
  async function removeDocument() {
    if (!uploaded) return;
    try { await deleteDocument(uploaded.id, uploaded.object_path); setUploaded(null); setToast('Private file deleted'); }
    catch (error) { setToast(errorMessage(error)); }
  }

  if (!selectedToolId) return <WorkspaceFrame title="Tools Dashboard (8 Dedicated Tools)"><div className="modal-scroll"><input className="ws-input" style={{ width: '100%' }} value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search tools (PDF, Writing, Code, Translator, JSON, Math)..."/><div className="tools-grid">{visibleTools.map((item) => <button key={item.id} className="tool-card" onClick={() => navigate(`/tools/${item.id}`)}><span className="tag-pill">{item.tag}</span><h3 style={{ fontSize: 15, fontWeight: 700 }}>{item.name}</h3><p style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.45 }}>{item.description}</p></button>)}</div></div></WorkspaceFrame>;
  if (!tool) return null;

  return <WorkspaceFrame title={tool.name} className="tool-workspace" actions={<button className="btn-outline-sm" onClick={() => navigate('/tools')}>← Back to Tools</button>}>
    <div className="modal-scroll"><div className="tool-detail"><p style={{ fontSize: 13.5, color: 'var(--text-secondary)' }}>{tool.description}</p><DemoNotice>Saved content is private to your account. AI provider requests are not enabled.</DemoNotice>
      <textarea className="tool-textarea" value={input} onChange={(event) => setInput(event.target.value)} placeholder={tool.placeholder}/>
      {tool.id === 'pdf-summarizer' && <><label className="btn-outline-sm file-label" htmlFor="private-document">{busy ? 'Uploading…' : 'Upload Private File'}</label><input id="private-document" className="hidden" type="file" accept="application/pdf,text/plain,text/csv,application/json" onChange={handleUpload}/>{uploaded && <div className="action-row"><span className="local-note">{uploaded.file_name}</span><button className="msg-act-btn" type="button" onClick={() => void openDocument()}>Open private file</button><button className="msg-act-btn" type="button" onClick={() => void removeDocument()}>Delete file</button></div>}<p className="local-note">Files are stored privately in your account. Text extraction is not part of this milestone.</p></>}
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}><button className="btn-solid-sm" onClick={runTool}>{isLocalTool ? 'Instant Local Run' : `Run ${tool.name}`}</button><button className="btn-outline-sm" onClick={() => void save()}>Save Result to Library</button></div>
      <div className="tool-output">{output}</div>
      {toast && <div className="toast show">{toast}</div>}
    </div></div>
  </WorkspaceFrame>;
}
