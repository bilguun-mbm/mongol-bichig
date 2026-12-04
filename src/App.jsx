import React, { useState } from 'react';
import Header from './components/Header.jsx';
import Translator from './components/Translator.jsx';
import LetterLab from './components/LetterLab.jsx';
import SyllableMatrix from './components/SyllableMatrix.jsx';
import ErrorSpotter from './components/ErrorSpotter.jsx';
import DictionaryView from './components/DictionaryView.jsx';
import { AlkhanKheeStrip, UlziiDivider } from './components/TraditionalPatternsSVG.jsx';

export default function App() {
  const [activeTab, setActiveTab] = useState('translator');
  const [fontStyle, setFontStyle] = useState('print');
  const [inputText, setInputText] = useState('Монгол улсын түүх, дээл ба сургуулиудаасаа');
  const [direction, setDirection] = useState('cyr-to-trad');

  function handleSendToTranslator(word, targetDir = 'cyr-to-trad') {
    setDirection(targetDir);
    setInputText(word);
    setActiveTab('translator');
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F8F5EE] text-[#1C1917]">
      <Header
        activeTab={activeTab}
        onChangeTab={setActiveTab}
        fontStyle={fontStyle}
        onToggleFontStyle={setFontStyle}
      />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6">
        {activeTab === 'translator' && (
          <Translator
            inputText={inputText}
            setInputText={setInputText}
            direction={direction}
            setDirection={setDirection}
            fontStyle={fontStyle}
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

      <footer className="mt-8 bg-[#FBF8F1] border-t border-[#E5DEC9]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5">
          <UlziiDivider label="Монгол өв соёл — Үндэсний бичиг" />
          <div className="flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#57534E]">
            <p>
              Кирилл болон Үндэсний бичгийн хөрвүүлэгч, үгийн бүтцийн задлал ба сургалтын цахим талбар.
            </p>
            <p className="mongol-inline text-sm text-[#786B59]">
              ᠮᠣᠩᠭᠣᠯ ᠦᠨᠳᠦᠰᠦᠨ ᠦ ᠪᠢᠴᠢᠭ
            </p>
          </div>
        </div>
        <AlkhanKheeStrip color="#C2831A" />
      </footer>
    </div>
  );
}
