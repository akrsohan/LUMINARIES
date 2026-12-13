import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { Icon } from '../components/Icons';
import { WorkspaceFrame } from '../components/WorkspaceFrame';
import { useAuth } from '../contexts/AuthContext';
import { addMessage, createConversation, createLibraryItem, listConversations, listMessages, type ChatMessage, type Conversation } from '../lib/data';
import { ChatGatewayError, requestChatReply } from '../lib/ai';
import { remainingCooldownSeconds, startCooldownTimer } from '../lib/retryCooldown';
import { errorMessage } from '../lib/supabase';

type PendingAiReply = { conversationId: string; retryAt: number; outcomeUnknown?: boolean };

export default function ChatPage({ category = 'Chat' }: { category?: string }) {
  const { conversationId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const initialPrompt = (location.state as { initialPrompt?: string } | null)?.initialPrompt || '';
  const [chats, setChats] = useState<Conversation[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState(initialPrompt);
  const [query, setQuery] = useState('');
  const [toast, setToast] = useState('');
  const [busy, setBusy] = useState(false);
  const [retryRequests, setRetryRequests] = useState<Record<string, PendingAiReply>>({});
  const [retryOwner, setRetryOwner] = useState<string | null>(null);
  const [clockNow, setClockNow] = useState(() => Date.now());
  const submissionLock = useRef(false);
  const endRef = useRef<HTMLDivElement>(null);

  const active = useMemo(() => chats.find((chat) => chat.id === conversationId), [chats, conversationId]);
  const hasPendingReply = Boolean(conversationId && Object.values(retryRequests).some((retry) => retry.conversationId === conversationId));
  useEffect(() => {
    if (!user?.id) { setRetryRequests({}); setRetryOwner(null); return; }
    try {
      const stored = sessionStorage.getItem(`luminaries:ai-chat-retries:${user.id}`);
      const parsed: unknown = stored ? JSON.parse(stored) : {};
      const valid: Record<string, PendingAiReply> = {};
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        for (const [messageId, value] of Object.entries(parsed)) {
          if (typeof value === 'string') {
            valid[messageId] = { conversationId: value, retryAt: 0 };
          } else if (value && typeof value === 'object' && 'conversationId' in value && typeof value.conversationId === 'string') {
            const retryAt = 'retryAt' in value && typeof value.retryAt === 'number' && Number.isFinite(value.retryAt)
              ? value.retryAt
              : 0;
            const outcomeUnknown = 'outcomeUnknown' in value && value.outcomeUnknown === true;
            valid[messageId] = { conversationId: value.conversationId, retryAt, outcomeUnknown };
          }
        }
      }
      setRetryRequests(valid);
    } catch { setRetryRequests({}); }
    setRetryOwner(user.id);
  }, [user?.id]);
  useEffect(() => {
    if (!user?.id || retryOwner !== user.id) return;
    try { sessionStorage.setItem(`luminaries:ai-chat-retries:${user.id}`, JSON.stringify(retryRequests)); } catch { /* Retry remains available for this page session. */ }
  }, [retryRequests, retryOwner, user?.id]);
  useEffect(() => startCooldownTimer(retryRequests, setClockNow), [retryRequests]);
  useEffect(() => { let live = true; listConversations().then((rows) => { if (live) setChats(rows); }).catch((error: unknown) => setToast(errorMessage(error))); return () => { live = false; }; }, [user?.id]);
  useEffect(() => {
    if (!conversationId) { setMessages([]); return; }
    let live = true;
    setMessages([]);
    listMessages(conversationId).then((rows) => {
      if (live) setMessages((current) => {
        const loadedIds = new Set(rows.map((message) => message.id));
        return [...rows, ...current.filter((message) => !loadedIds.has(message.id))];
      });
    }).catch((error: unknown) => { if (live) setToast(errorMessage(error)); });
    return () => { live = false; };
  }, [conversationId]);
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages.length]);
  useEffect(() => { if (initialPrompt) navigate(location.pathname, { replace: true, state: null }); }, [initialPrompt, location.pathname, navigate]);

  function showToast(text: string) { setToast(text); window.setTimeout(() => setToast(''), 2600); }
  async function newChat(nextCategory = category) {
    if (submissionLock.current) return;
    try {
      const chat = await createConversation(nextCategory);
      setChats((current) => [chat, ...current]);
      setMessages([]);
      navigate(`/chat/${chat.id}`);
    } catch (error) { showToast(errorMessage(error)); }
  }
  async function generateReply(targetConversationId: string, messageId: string, retryUnknown = false) {
    try {
      const assistantMessage = await requestChatReply(targetConversationId, messageId, { retryUnknown });
      setMessages((current) => current.some((message) => message.id === assistantMessage.id)
        ? current
        : [...current, assistantMessage]);
      setRetryRequests((current) => {
        if (!(messageId in current)) return current;
        const next = { ...current };
        delete next[messageId];
        return next;
      });
    } catch (aiError) {
      const gatewayError = aiError instanceof ChatGatewayError ? aiError : null;
      const retryAfter = gatewayError?.retryAfterSeconds ?? null;
      setRetryRequests((current) => ({
        ...current,
        [messageId]: {
          conversationId: targetConversationId,
          retryAt: retryAfter === null ? 0 : Date.now() + retryAfter * 1000,
          outcomeUnknown: gatewayError?.outcomeUnknown ?? false,
        },
      }));
      showToast(errorMessage(aiError));
    }
  }
  async function retryReply(messageId: string, targetConversationId: string) {
    const retry = retryRequests[messageId];
    if (
      submissionLock.current
      || !retry
      || retry.conversationId !== targetConversationId
      || remainingCooldownSeconds(retry.retryAt) > 0
    ) return;
    const retryUnknown = retry.outcomeUnknown === true;
    if (retryUnknown && !window.confirm('Gemini may already have completed this reply. Trying again can trigger a duplicate Gemini generation and usage charge. Generate another reply anyway?')) return;
    submissionLock.current = true;
    setBusy(true);
    try { await generateReply(targetConversationId, messageId, retryUnknown); }
    finally { submissionLock.current = false; setBusy(false); }
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    const content = draft.trim();
    if (!content || submissionLock.current || hasPendingReply) return;
    submissionLock.current = true;
    setBusy(true);
    try {
      const chat = active || await createConversation(category, content.slice(0, 80));
      const userMessage = await addMessage(chat, content);
      setChats((current) => [({ ...chat, title: chat.title.startsWith('New ') ? content.slice(0, 80) : chat.title, updated_at: new Date().toISOString() }), ...current.filter((item) => item.id !== chat.id)]);
      setMessages((current) => current.some((message) => message.id === userMessage.id) ? current : [...current, userMessage]);
      if (!conversationId) navigate(`/chat/${chat.id}`, { replace: true });
      setDraft('');
      await generateReply(chat.id, userMessage.id);
    } catch (error) { showToast(errorMessage(error)); }
    finally { submissionLock.current = false; setBusy(false); }
  }
  async function saveMessage(message: ChatMessage) {
    try { await createLibraryItem({ title: 'Saved chat message', content: message.content, category: 'Saved AI Responses', source_message_id: message.id }); showToast('Saved to your library'); }
    catch (error) { showToast(errorMessage(error)); }
  }

  return <WorkspaceFrame title={`Lumin-1.2 — ${active?.category || category}`} className="chat-workspace" actions={<button className="btn-outline-sm" type="button" onClick={() => void newChat()} disabled={busy}>+ New Chat</button>}>
    <div className="chat-layout">
      <div className="chat-sidebar"><div className="sidebar-section-lbl" style={{ paddingLeft: 2 }}>Saved Chats</div>{chats.filter((chat) => chat.title.toLowerCase().includes(query.toLowerCase())).map((chat) => <button key={chat.id} className={`recent-row ${chat.id === conversationId ? 'active' : ''}`} onClick={() => navigate(`/chat/${chat.id}`)} disabled={busy}><span className="recent-ico">◌</span><span className="recent-meta"><span className="recent-title">{chat.title}</span><span className="recent-time">{chat.category}</span></span></button>)}<input className="ws-input" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search chats..." /></div>
      <div className="chat-main"><div className="demo-notice" role="note"><span>Workspace</span>Powered by Lumin-1.2 · Your conversations are saved securely.</div><div className="chat-messages">
        {!messages.length && <div className="chat-empty"><div className="card-icon-box"><Icon name="explore"/></div><h3>{active?.category || category} workspace</h3><p>Ask Lumin-1.2 anything to get started.</p></div>}
        {messages.map((message) => {
          const pendingRetry = retryRequests[message.id];
          const retrySeconds = pendingRetry ? remainingCooldownSeconds(pendingRetry.retryAt, clockNow) : 0;
          return <div className={`msg-bubble ${message.role === 'assistant' ? 'ai' : 'user'}`} key={message.id}>
            <div>{message.content}</div>
            {message.role === 'user' && pendingRetry?.conversationId === conversationId && <div className="msg-acts">
              {pendingRetry.outcomeUnknown && <p role="note">Gemini may have completed this reply. Trying again can trigger another generation.</p>}
              <button className="msg-act-btn" type="button" onClick={() => void retryReply(message.id, pendingRetry.conversationId)} disabled={busy || retrySeconds > 0}>
                {retrySeconds > 0 ? `Retry in ${retrySeconds}s` : busy ? 'Checking response…' : pendingRetry.outcomeUnknown ? 'Try again anyway' : 'Retry AI response'}
              </button>
            </div>}
            {message.role === 'assistant' && <div className="msg-acts"><button className="msg-act-btn" onClick={() => navigator.clipboard?.writeText(message.content)}>Copy</button><button className="msg-act-btn" onClick={() => void saveMessage(message)}>Save to Library</button></div>}
          </div>;
        })}{busy && <div className="msg-bubble ai" role="status">Lumin-1.2 is thinking…</div>}<div ref={endRef}/>
      </div><form className="chat-composer" onSubmit={submit}><input value={draft} onChange={(event) => setDraft(event.target.value)} placeholder={conversationId && hasPendingReply ? 'Retry the pending AI response first…' : 'Message Lumin-1.2...'} maxLength={12000}/><button type="submit" className="btn-solid-sm" disabled={busy || !draft.trim() || hasPendingReply}>{busy ? 'Thinking…' : 'Send'}</button></form></div>
    </div>{toast && <div className="toast show" role="status">{toast}</div>}
  </WorkspaceFrame>;
}
