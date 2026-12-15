import { createRoot } from 'react-dom/client';
import { useEffect } from 'react';
import { App } from '../App';
import { fitWindow } from './platform';
import '../styles.css';
import '../../../minitool/creator.js';
import '../../../minitool/creator.css';
import './shell.css';

const container = document.getElementById('root')!;
function Game() {
  useEffect(() => { container.setAttribute('aria-busy', 'false'); }, []);
  return <App />;
}
window.addEventListener('resize', fitWindow);
window.visualViewport?.addEventListener('resize', fitWindow);
void fitWindow();
requestAnimationFrame(() => {
  setTimeout(() => createRoot(container).render(<Game />), 0);
});
