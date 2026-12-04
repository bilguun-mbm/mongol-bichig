import React, { useEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import Header from './components/Header.jsx';
import Translator from './components/Translator.jsx';
import OcrReader from './components/OcrReader.jsx';
import DevsgerGrammar from './components/DevsgerGrammar.jsx';
import LetterLab from './components/LetterLab.jsx';
import SyllableMatrix from './components/SyllableMatrix.jsx';
import ErrorSpotter from './components/ErrorSpotter.jsx';
import DictionaryView from './components/DictionaryView.jsx';
import LiquidGlassOrb from './components/LiquidGlassOrb.jsx';
import { AlkhanKheeStrip, UlziiDivider } from './components/TraditionalPatternsSVG.jsx';

export default function App() {
  const [activeTab, setActiveTab] = useState('translator');
  const [fontStyle, setFontStyle] = useState('print');
  const [theme, setTheme] = useState(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('mongol-bichig-theme') || 'light';
    }
    return 'light';
  });
  const [fallbackRadial, setFallbackRadial] = useState(null);
  const [inputText, setInputText] = useState(
    'Монгол улсын түүх, соёл, уламжлалт бичиг ба баатарлаг ард түмэн.\nӨвөг дээдэс маань эрдэм мэдлэг, төрөлх хэл бичгээ нандигнан хадгалж ирсэн билээ.'
  );
  const [direction, setDirection] = useState('cyr-to-trad');

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('mongol-bichig-theme', theme);
  }, [theme]);

  function handleToggleTheme(event) {
    const nextTheme = theme === 'dark' ? 'light' : 'dark';
    let x = window.innerWidth / 2;
    let y = 36;
    if (event?.currentTarget) {
      const rect = event.currentTarget.getBoundingClientRect();
      x = rect.left + rect.width / 2;
      y = rect.top + rect.height / 2;
    }

    const maxRadius = Math.hypot(
      Math.max(x, window.innerWidth - x),
      Math.max(y, window.innerHeight - y)
    );

    if (typeof document.startViewTransition === 'function') {
      const transition = document.startViewTransition(() => {
        flushSync(() => {
          document.documentElement.dataset.theme = nextTheme;
          setTheme(nextTheme);
        });
      });

      transition.ready.then(() => {
        document.documentElement.animate(
          {
            clipPath: [
              `circle(0px at ${x}px ${y}px)`,
              `circle(${maxRadius}px at ${x}px ${y}px)`,
            ],
          },
          {
            duration: 620,
            easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
            pseudoElement: '::view-transition-new(root)',
          }
        );
      });
    } else {
      setFallbackRadial({
        x,
        y,
        bg: nextTheme === 'dark' ? '#0c1018' : '#f7f2e7',
      });
      setTheme(nextTheme);
      setTimeout(() => setFallbackRadial(null), 580);
    }
  }

  function handleSendToTranslator(word, targetDir = 'cyr-to-trad') {
    setDirection(targetDir);
    setInputText(word);
    setActiveTab('translator');
  }

  const wordCount = inputText.trim() ? inputText.trim().split(/[ \t\r\n]+/).length : 0;

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-canvas)] text-[var(--ink-primary)] transition-colors duration-200">
      {fallbackRadial && (
        <div
          className="fixed inset-0 z-[9999] pointer-events-none radial-fallback-overlay"
          style={{
            backgroundColor: fallbackRadial.bg,
            opacity: 0.28,
            '--rx': `${fallbackRadial.x}px`,
            '--ry': `${fallbackRadial.y}px`,
          }}
        />
      )}

      <Header
        activeTab={activeTab}
        onChangeTab={setActiveTab}
        fontStyle={fontStyle}
        onToggleFontStyle={setFontStyle}
        theme={theme}
        onToggleTheme={handleToggleTheme}
      />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-7">
        {activeTab === 'translator' && (
          <Translator
            inputText={inputText}
            setInputText={setInputText}
            direction={direction}
            setDirection={setDirection}
            fontStyle={fontStyle}
          />
        )}
        {activeTab === 'ocr' && (
          <OcrReader
            fontStyle={fontStyle}
            onSendToTranslator={handleSendToTranslator}
          />
        )}
        {activeTab === 'devsger' && (
          <DevsgerGrammar
            fontStyle={fontStyle}
            onSendToTranslator={handleSendToTranslator}
          />
        )}
        {activeTab === 'letters' && <LetterLab fontStyle={fontStyle} />}
        {activeTab === 'syllables' && <SyllableMatrix fontStyle={fontStyle} />}
        {activeTab === 'quiz' && <ErrorSpotter fontStyle={fontStyle} />}
        {activeTab === 'dictionary' && (
          <DictionaryView
            fontStyle={fontStyle}
            onSendToTranslator={handleSendToTranslator}
          />
        )}
      </main>

      <LiquidGlassOrb
        theme={theme}
        onToggleTheme={handleToggleTheme}
        fontStyle={fontStyle}
        onChangeFontStyle={setFontStyle}
        onOpenOcr={() => setActiveTab('ocr')}
        wordCount={wordCount}
      />

      <footer className="mt-10 bg-[var(--bg-surface)] border-t border-[var(--line-hairline)]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6">
          <UlziiDivider label="Монгол өв соёл — Үндэсний бичиг" />
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[var(--ink-muted)]">
            <p>
              Кирилл болон Үндэсний бичгийн хөрвүүлэгч, дэвсгэр үсгийн зүй ба зураг таних цахим талбар.
            </p>
            <p className="mongol-inline text-sm text-[var(--ink-secondary)]">
              ᠮᠣᠩᠭᠣᠯ ᠦᠨᠳᠦᠰᠦᠨ ᠦ ᠪᠢᠴᠢᠭ
            </p>
          </div>

          {/* Perspo. лого — Төгсгөлийн цэг нь том, улбар шар өнгөтэй */}
          <div className="mt-5 pt-4 border-t border-[var(--line-hairline)] flex justify-center">
            <span className="font-serif-mn text-xl font-bold tracking-tight text-[var(--ink-primary)] select-none">
              Perspo
              <span
                className="inline-block leading-none"
                style={{ color: '#F97316', fontSize: '1.55em', marginLeft: '1px' }}
              >
                .
              </span>
            </span>
          </div>
        </div>
        <AlkhanKheeStrip />
      </footer>
    </div>
  );
}
