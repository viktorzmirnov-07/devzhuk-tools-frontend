import { useEffect, useLayoutEffect, useState } from 'react';
import JsonConverter from './JsonConverter';
import PlanningPoker from './PlanningPoker';
import WordCount from './WordCount';
import './App.css';

type Theme = 'dark' | 'light';
const tools = [
  { id: 'poker', title: 'Planning Poker', description: 'Estimate work with your team.', mark: '♠', Page: PlanningPoker },
  { id: 'word-count', title: 'Word & Character Count', description: 'Count words and characters as you type.', mark: 'Aa', Page: WordCount },
  { id: 'json', title: 'JSON Converter', description: 'Format JSON or convert between JSON, YAML, and CSV.', mark: '{ }', Page: JsonConverter },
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
  const active = tools.find(tool => '#' + tool.id === hash);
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
    document.title = active ? active.title + ' · DevZhuk Tools' : 'DevZhuk Tools';
  }, [active]);

  function switchTheme() {
    setTheme(otherTheme);
    try {
      localStorage.setItem('devzhuk.theme', otherTheme);
    } catch {
      // Apply the theme for this page.
    }
  }

  return (
    <>
      <header className="site-header">
        <a className="site-brand" href="/">DevZhuk Tools</a>
        <div className="site-actions">
          <button className="secondary" type="button" onClick={switchTheme}>
            {otherTheme === 'light' ? 'Light mode' : 'Dark mode'}
          </button>
        </div>
      </header>
      {active ? <active.Page /> : (
        <main className="workspace tools-home">
          <h1>Tools</h1>
          <ul className="tool-list">
            {tools.map(tool => (
              <li key={tool.id}>
                <a href={'#' + tool.id}>
                  <span className="tool-mark" aria-hidden="true">{tool.mark}</span>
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
