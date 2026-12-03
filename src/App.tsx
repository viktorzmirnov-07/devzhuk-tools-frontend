import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Base64Tool, UrlTool } from './EncodingTools';
import JsonConverter from './JsonConverter';
import PlanningPoker from './PlanningPoker';
import WordCount from './WordCount';
import './App.css';

const PokerPreview = lazy(() => import('./PokerPreview'));

type Theme = 'dark' | 'light';
const tools = [
  { id: 'poker', label: 'Poker', title: 'Planning Poker', description: 'Estimate work with your team.' },
  { id: 'word-count', label: 'Word count', title: 'Word & Character Count', description: 'Count words and characters as you type.', Page: WordCount },
  { id: 'json', label: 'JSON', title: 'JSON Converter', description: 'Format JSON or convert between JSON, YAML, and CSV.', Page: JsonConverter },
  { id: 'url', label: 'URL', title: 'URL Encoder / Decoder', description: 'Encode and decode URL components.', Page: UrlTool },
  { id: 'base64', label: 'Base64', title: 'Base64 Encoder / Decoder', description: 'Convert between UTF-8 text and Base64.', Page: Base64Tool },
];

function initialTheme(): Theme {
  try {
    return localStorage.getItem('devzhuk.theme') === 'light' ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}

export default function App() {
  const [hash, setHash] = useState(location.hash);
  const [theme, setTheme] = useState<Theme>(initialTheme);
  const toolMenu = useRef<HTMLDialogElement>(null);
  const preview = hash === '#poker-preview';
  const active = tools.find(tool => preview ? tool.id === 'poker' : '#' + tool.id === hash);
  const otherTheme = theme === 'dark' ? 'light' : 'dark';

  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#111214' : '#f4f6f8');
  }, [theme]);

  useEffect(() => {
    const navigate = () => setHash(location.hash);
    window.addEventListener('hashchange', navigate);
    return () => window.removeEventListener('hashchange', navigate);
  }, []);

  useEffect(() => {
    document.title = (preview ? 'Poker lounge preview · ' : active ? active.title + ' · ' : '') + 'DevZhuk Tools';
  }, [active, preview]);

  function switchTheme() {
    setTheme(otherTheme);
    try {
      localStorage.setItem('devzhuk.theme', otherTheme);
    } catch {
      // Apply the theme for this page.
    }
  }

  function renderToolbar(profile?: ReactNode) {
    return (
      <header className="site-header">
        <button className="toolbar-button menu-toggle" type="button" aria-label="Open tools menu"
          aria-haspopup="dialog" aria-controls="tools-menu" onClick={() => toolMenu.current?.showModal()}>
          <span aria-hidden="true">☰</span>
        </button>
        <a className="site-brand" href="/">DevZhuk Tools</a>
        <nav className="site-nav" aria-label="Developer tools">
          {tools.map(tool => (
            <a key={tool.id} href={(active === tool ? '#' : '/#') + tool.id}
              aria-current={active === tool ? 'page' : undefined}>{tool.label}</a>
          ))}
        </nav>
        <dialog id="tools-menu" className="tools-drawer" ref={toolMenu} aria-labelledby="tools-menu-title"
          onClick={event => {
            if (event.target === event.currentTarget) event.currentTarget.close();
          }}>
          <div className="tools-drawer-content">
            <div className="tools-drawer-heading">
              <h2 id="tools-menu-title">Tools</h2>
              <button className="toolbar-button menu-close" type="button" aria-label="Close tools menu"
                onClick={() => toolMenu.current?.close()}><span aria-hidden="true">×</span></button>
            </div>
            <nav aria-label="Developer tools">
              <a href="/" aria-current={!active ? 'page' : undefined} onClick={() => toolMenu.current?.close()}>All tools</a>
              {tools.map(tool => (
                <a key={tool.id} href={(active === tool ? '#' : '/#') + tool.id}
                  aria-current={active === tool ? 'page' : undefined}
                  onClick={() => toolMenu.current?.close()}>{tool.title}</a>
              ))}
            </nav>
          </div>
        </dialog>
        <div className="site-actions">
          <button className="toolbar-button theme-button" type="button" onClick={switchTheme}
            aria-label={otherTheme === 'light' ? 'Light mode' : 'Dark mode'}
            title={otherTheme === 'light' ? 'Light mode' : 'Dark mode'}>
            <span aria-hidden="true">{otherTheme === 'light' ? '☀' : '☾'}</span>
          </button>
          {profile}
        </div>
      </header>
    );
  }

  if (preview) return <Suspense fallback={<main className="welcome" role="status">Opening the poker lounge…</main>}>
    <PokerPreview />
  </Suspense>;
  if (active?.id === 'poker') return <PlanningPoker renderToolbar={renderToolbar} />;

  return (
    <>
      {renderToolbar()}
      {active?.Page ? <active.Page /> : (
        <main className="workspace tools-home">
          <h1>Tools</h1>
          <ul className="tool-list">
            {tools.map(tool => (
              <li key={tool.id}>
                <a href={'#' + tool.id}>
                  <span className="tool-label"><strong>{tool.title}</strong><span>{tool.description}</span></span>
                  <span className="tool-arrow" aria-hidden="true">→</span>
                </a>
              </li>
            ))}
          </ul>
        </main>
      )}
    </>
  );
}
