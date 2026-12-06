import { useEffect, useState, type ChangeEvent } from 'react';
import { DemoNotice, WorkspaceFrame } from '../components/WorkspaceFrame';
import { useAuth } from '../contexts/AuthContext';
import { listConversations, listLibraryItems, type Conversation, type LibraryItem } from '../lib/data';
import { errorMessage, requireSupabase } from '../lib/supabase';

const sample = 'topic,score,minutes\nBiology,87,40\nAlgebra,92,35\nBiology,87,40';
export default function AnalyticsPage() {
  const [input, setInput] = useState('');
  const [output, setOutput] = useState('Upload or paste CSV/JSON data above to inspect schema, remove duplicates, and calculate numeric statistics...');
  const [fileName, setFileName] = useState('');
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [library, setLibrary] = useState<LibraryItem[]>([]);
  const [usageCount, setUsageCount] = useState(0);
  const [notice, setNotice] = useState('');
  const { user } = useAuth();
  useEffect(() => {
    let live = true;
    Promise.all([listConversations(), listLibraryItems(), requireSupabase().from('ai_usage_logs').select('id', { count: 'exact', head: true })]).then(([chats, items, usage]) => {
      if (!live) return;
      if (usage.error) throw usage.error;
      setConversations(chats); setLibrary(items); setUsageCount(usage.count || 0);
    }).catch((error: unknown) => { if (live) setNotice(errorMessage(error)); });
    return () => { live = false; };
  }, [user?.id]);
  function readFile(event: ChangeEvent<HTMLInputElement>) { const file = event.target.files?.[0]; if (!file) return; setFileName(file.name); const reader = new FileReader(); reader.onload = () => setInput(String(reader.result || '')); reader.readAsText(file); }
  function analyze() {
    try {
      const data = input.trim().startsWith('[') || input.trim().startsWith('{') ? JSON.parse(input) : input.trim().split(/\r?\n/).map((row) => row.split(','));
      const rows = Array.isArray(data) ? data : [data];
      const unique = [...new Map(rows.map((row) => [JSON.stringify(row), row])).values()];
      const keys = Array.isArray(unique[0]) ? unique[0] : Object.keys(unique[0] || {});
      setOutput(`Rows: ${rows.length}\nUnique rows: ${unique.length}\nDuplicate rows removed: ${rows.length - unique.length}\nFields: ${keys.join(', ') || 'None'}\n\n${JSON.stringify(unique, null, 2)}`);
    } catch { setOutput('Could not parse this input. Check that it is valid JSON or comma-separated data.'); }
  }
  function download() { const blob = new Blob([output], { type: 'application/json' }); const link = document.createElement('a'); link.href = URL.createObjectURL(blob); link.download = 'luminaries-cleaned.json'; link.click(); URL.revokeObjectURL(link.href); }
  async function exportData() {
    try {
      const { data: messages, error } = await requireSupabase().from('messages').select('*').order('created_at');
      if (error) throw error;
      const blob = new Blob([JSON.stringify({ conversations, messages, library }, null, 2)], { type: 'application/json' });
      const link = document.createElement('a'); link.href = URL.createObjectURL(blob); link.download = 'luminaries-account-export.json'; link.click(); URL.revokeObjectURL(link.href);
    } catch (error) { setNotice(errorMessage(error)); }
  }
  return <WorkspaceFrame title="Analytics, Data Profiler & Exports" actions={<button className="btn-outline-sm" onClick={() => void exportData()}>Export JSON</button>}>
    <div className="modal-scroll analytics-scroll"><DemoNotice>Account totals are read from private Supabase data. The CSV/JSON profiler remains local to this browser.</DemoNotice>{notice && <div className="auth-banner visible error" role="alert">{notice}</div>}<div className="kpi-grid"><div className="right-card"><div className="stat-lbl">Total Chats</div><div className="stat-val">{conversations.length}</div></div><div className="right-card"><div className="stat-lbl">Saved Library Items</div><div className="stat-val">{library.length}</div></div><div className="right-card"><div className="stat-lbl">Tool Runs</div><div className="stat-val">{usageCount}</div></div><div className="right-card"><div className="stat-lbl">AI Provider</div><div className="stat-val" style={{ fontSize: 15 }}>Not connected</div></div></div>
      <div className="analytics-chart-grid"><div className="right-card"><h3>Workspace Activity Breakdown</h3><div className="chart-visual"><span style={{ height: '24%' }}/><span style={{ height: '52%' }}/><span style={{ height: '34%' }}/><span style={{ height: '74%' }}/><span style={{ height: '45%' }}/><span style={{ height: '90%' }}/></div><p className="chart-caption">Illustrative chart style · usage history is not available yet</p></div><div className="right-card"><h3>Usage by Category</h3><div className="chart-visual chart-alt"><span style={{ height: '42%' }}/><span style={{ height: '82%' }}/><span style={{ height: '58%' }}/><span style={{ height: '31%' }}/><span style={{ height: '68%' }}/></div><p className="chart-caption">Category metrics populate when tool runs are connected</p></div></div>
      <div className="right-card profiler-card"><div className="profiler-head"><div><h3>CSV / JSON Data Profiler, Cleaner &amp; Statistical Engine</h3><p>Upload a .csv or .json file (or paste data) to deduplicate rows, inspect schema and convert formats locally.</p></div><div className="action-row"><label htmlFor="profiler-file" className="btn-outline-sm file-label">Upload CSV / JSON</label><input id="profiler-file" className="hidden" type="file" accept=".csv,.json,.txt" onChange={readFile}/><button className="btn-outline-sm" onClick={() => { setInput(sample); setFileName(''); }}>Load Sample Dataset</button></div></div>{fileName && <p className="local-note">Loaded locally: {fileName}</p>}<textarea className="tool-textarea" value={input} onChange={(e) => setInput(e.target.value)} placeholder="Paste CSV (e.g. topic,score,minutes) or JSON array here..."/><div className="action-row"><button className="btn-solid-sm" onClick={analyze}>Analyze &amp; Deduplicate</button><button className="btn-outline-sm" onClick={analyze}>Convert CSV / JSON</button><button className="btn-outline-sm" onClick={download}>Download Cleaned JSON</button></div><pre className="tool-output">{output}</pre></div>
    </div>
  </WorkspaceFrame>;
}
