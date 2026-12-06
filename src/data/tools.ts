export type Tool = { id: string; name: string; tag: string; description: string; placeholder: string };

export const tools: Tool[] = [
  { id: 'pdf-summarizer', name: 'PDF Summarizer', tag: 'Document', description: 'Upload a PDF or paste text to extract concise bullet summaries.', placeholder: 'Paste PDF text or choose a file above...' },
  { id: 'writing-assistant', name: 'Writing Assistant', tag: 'Writing', description: 'Polish tone, fix grammar, and run instant local readability checks.', placeholder: 'Paste your text to improve clarity and grammar...' },
  { id: 'code-debugger', name: 'Code Debugger', tag: 'Developer', description: 'Diagnose bugs in JavaScript, Python, HTML, or CSS with clear fixes.', placeholder: 'Paste your code and error message here...' },
  { id: 'translator', name: 'Translator', tag: 'Language', description: 'Translate cleanly across English, Bengali, Spanish, French, Arabic & more.', placeholder: 'Enter text and target language (e.g. Translate to Bengali)...' },
  { id: 'text-summarizer', name: 'Text Summarizer', tag: 'Productivity', description: 'Condense long articles, notes, or transcripts into key takeaways.', placeholder: 'Paste long text to summarize...' },
  { id: 'quiz-flashcards', name: 'Quiz & Flashcard Maker', tag: 'Study', description: 'Generate Q&A flashcards and practice quizzes from study notes.', placeholder: 'Paste notes or a topic...' },
  { id: 'json-converter', name: 'JSON Converter', tag: 'Local + AI', description: 'Format, validate, or convert key-value lines into JSON instantly.', placeholder: 'Paste JSON or key: value lines...' },
  { id: 'math-helper', name: 'Math Helper', tag: 'Local + AI', description: 'Evaluate math expressions locally or get step-by-step AI explanations.', placeholder: 'Enter an expression like (25 * 4) + sqrt(144)...' },
];
