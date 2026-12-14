import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { AppShell } from './components/AppShell';
import { useAuth } from './contexts/AuthContext';
import AnalyticsPage from './pages/AnalyticsPage';
import AuthPage from './pages/AuthPage';
import ChatPage from './pages/ChatPage';
import DashboardPage from './pages/DashboardPage';
import LibraryPage from './pages/LibraryPage';
import ImageStudioPage from './pages/ImageStudioPage';
import NotFoundPage from './pages/NotFoundPage';
import ProfilePage from './pages/ProfilePage';
import SettingsPage from './pages/SettingsPage';
import ToolsCatalogPage from './pages/tools/ToolsCatalogPage';
import WritingAssistantPage from './pages/tools/WritingAssistantPage';
import PdfSummarizerPage from './pages/tools/PdfSummarizerPage';
import CodeDebuggerPage from './pages/tools/CodeDebuggerPage';
import TranslatorPage from './pages/tools/TranslatorPage';
import TextSummarizerPage from './pages/tools/TextSummarizerPage';
import QuizFlashcardsPage from './pages/tools/QuizFlashcardsPage';
import JsonConverterPage from './pages/tools/JsonConverterPage';
import MathHelperPage from './pages/tools/MathHelperPage';

function RequireAuth() {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <div className="auth-gate auth-route" aria-live="polite"><div className="auth-card">Restoring your secure session…</div></div>;
  return user ? <Outlet/> : <Navigate to="/login" replace state={{ from: location.pathname }}/>;
}

export default function App() {
  return <Routes>
    <Route path="/login" element={<AuthPage/>}/>
    <Route path="/signup" element={<AuthPage signup/>}/>
    <Route element={<RequireAuth/>}>
    <Route element={<AppShell/>}>
      <Route index element={<Navigate to="/dashboard" replace/>}/>
      <Route path="dashboard" element={<DashboardPage/>}/>
      <Route path="explore" element={<DashboardPage exploreOnly/>}/>
      <Route path="chat" element={<ChatPage/>}/>
      <Route path="chat/:conversationId" element={<ChatPage/>}/>
      <Route path="writing" element={<ChatPage category="Writing"/>}/>
      <Route path="research" element={<ChatPage category="Research"/>}/>
      <Route path="image-studio" element={<ImageStudioPage/>}/>
      <Route path="tools" element={<ToolsCatalogPage/>}/>
      <Route path="tools/writing-assistant" element={<WritingAssistantPage/>}/>
      <Route path="tools/pdf-summarizer" element={<PdfSummarizerPage/>}/>
      <Route path="tools/code-debugger" element={<CodeDebuggerPage/>}/>
      <Route path="tools/translator" element={<TranslatorPage/>}/>
      <Route path="tools/text-summarizer" element={<TextSummarizerPage/>}/>
      <Route path="tools/quiz-flashcards" element={<QuizFlashcardsPage/>}/>
      <Route path="tools/json-converter" element={<JsonConverterPage/>}/>
      <Route path="tools/math-helper" element={<MathHelperPage/>}/>
      <Route path="analytics" element={<AnalyticsPage/>}/>
      <Route path="library" element={<LibraryPage/>}/>
      <Route path="profile" element={<ProfilePage/>}/>
      <Route path="settings" element={<SettingsPage/>}/>
    </Route>
    </Route>
    <Route path="*" element={<NotFoundPage/>}/>
  </Routes>;
}
