import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Icon } from '../components/Icons';
import { useAuth } from '../contexts/AuthContext';

const cards = [
  { title: 'Writing', description: 'Emails, stories and content', icon: 'write', route: '/writing' },
  { title: 'Research', description: 'Explore ideas and information', icon: 'search', route: '/research' },
  { title: 'Coding', description: 'Code, debug and build', icon: 'code', route: '/tools/code-debugger' },
  { title: 'Study', description: 'Learn any subject', icon: 'study', route: '/tools/quiz-flashcards' },
  { title: 'Business', description: 'Plans, ideas and strategy', icon: 'business', route: '/chat' },
  { title: 'Creativity', description: 'Brainstorm and create', icon: 'creative', route: '/writing' },
  { title: 'Productivity', description: 'Plan and organize your day', icon: 'productivity', route: '/tools' },
  { title: 'Image Studio', description: 'Create visual concepts', icon: 'image', route: '/image-studio' },
] as const;

export function ExploreCards() {
  const navigate = useNavigate();
  return <div className="explore-grid">{cards.map((card) => <button key={card.title} className="explore-card" onClick={() => navigate(card.route)}><span className="card-icon-box"><Icon name={card.icon} size={19}/></span><h3>{card.title}</h3><p>{card.description}</p><span className="card-arrow">→</span></button>)}</div>;
}

export default function DashboardPage({ exploreOnly = false }: { exploreOnly?: boolean }) {
  const { profile, user } = useAuth();
  const [prompt, setPrompt] = useState('');
  const navigate = useNavigate();
  const quick = [
    { label: 'Write', icon: 'write', route: '/writing' },
    { label: 'Code', icon: 'code', route: '/tools/code-debugger' },
    { label: 'Research', icon: 'search', route: '/research' },
    { label: 'Create Image', icon: 'image', route: '/image-studio' },
    { label: 'Upload File', icon: 'file', route: '/tools/pdf-summarizer' },
  ] as const;
  return <>
    {!exploreOnly && <>
      <section className="hero-block"><div className="hero-greeting">GOOD EVENING, {(profile?.display_name || user?.email?.split('@')[0] || 'USER').toUpperCase()}</div><h1 className="hero-title"><span style={{ color: 'var(--text-primary)' }}>Imagine more,</span> <span>do anything.</span></h1><p className="hero-desc">Chat, create, learn, solve — all in one place.</p></section>
      <form className="prompt-bar" onSubmit={(event) => { event.preventDefault(); navigate('/chat', { state: { initialPrompt: prompt } }); }}><Icon name="search" size={22}/><input value={prompt} onChange={(e) => setPrompt(e.target.value)} placeholder="Ask anything. Imagine everything..."/><button className="prompt-send-btn" aria-label="Send prompt" type="submit"><Icon name="send" size={17}/></button></form>
      <div className="quick-chips">{quick.map((item, index) => <button className={`quick-chip ${index === 1 ? 'active' : ''}`} key={item.label} onClick={() => navigate(item.route)}><Icon name={item.icon} size={15}/><span>{item.label}</span></button>)}</div>
    </>}
    <div className="section-head"><h2>{exploreOnly ? 'Explore Luminaries' : 'Explore Luminaries'}</h2>{!exploreOnly && <button className="view-all-link" onClick={() => navigate('/tools')}>View all →</button>}</div>
    <ExploreCards/>
  </>;
}
