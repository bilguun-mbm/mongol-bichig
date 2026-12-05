/**
 * 100% Дотоод болон Хөтчийн Нейро (WebGPU/WASM) AI хэл зүй, алдаа шалгагч, утга тайлбарлагч.
 * Төлбөргүй, сервергүй, хязгаарлалтгүйгээр бүх Монголчуудад нээлттэй ажиллана.
 */

const TRANSFORMERS_CDN = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.5.1';
const BROWSER_LLM_ID = 'onnx-community/Qwen2.5-0.5B-Instruct';

let browserGeneratorPromise = null;

export function detectBrowserAiSupport() {
  return {
    hasWebGpu: typeof navigator !== 'undefined' && Boolean(navigator.gpu),
    hasWasm: typeof WebAssembly !== 'undefined',
  };
}

export function getOllamaBaseUrl() {
  if (
    typeof window !== 'undefined' &&
    ['localhost', '127.0.0.1'].includes(window.location.hostname)
  ) {
    return '/ollama-api';
  }
  return 'http://localhost:11434';
}

export async function listLocalOllamaModels() {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 1500);
  try {
    const res = await fetch(`${getOllamaBaseUrl()}/api/tags`, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data.models)
      ? data.models.map((m) => m.name).filter(Boolean)
      : [];
  } catch {
    clearTimeout(timer);
    return [];
  }
}

function buildTutorPrompt({ cyrillicText, traditionalText, galigText, focusedWord, issues = [] }) {
  const targetSection = focusedWord
    ? `Сонгосон үг: «${focusedWord.cyrillic || focusedWord.coreWord || ''}» (Галиг: «${focusedWord.galig || ''}»).`
    : '';
  const issueSection =
    issues.length > 0
      ? `Илэрсэн зөв бичгийн анхааруулга: ${issues
          .slice(0, 5)
          .map((i) => `${i.word} → ${i.suggestions?.[0] || i.category}`)
          .join(', ')}`
      : '';

  return [
    'Чи бол Монгол бичиг болон Монгол хэлний зөв бичих зүйн багш.',
    'Дараах өгүүлбэрт буруу бичигдсэн үг эсвэл дүрмийн алдаа байвал эхлээд онцолж засаад, утга болон Монгол бичгийн бичлэгийн онцлогийг 3 товч өгүүлбэрээр Монгол хэлээр тайлбарла:',
    `Кирилл: ${cyrillicText || ''}`,
    `Үндэсний бичиг: ${traditionalText || ''}`,
    `Галиг: ${galigText || ''}`,
    targetSection,
    issueSection,
  ]
    .filter(Boolean)
    .join('\n');
}

/**
 * Хөтөч дотор 100% үнэгүй, сервергүй WebGPU/WASM Qwen2.5-0.5B AI ажиллуулах
 */
export async function interpretWithBrowserAi({
  cyrillicText,
  traditionalText,
  galigText,
  focusedWord = null,
  issues = [],
  onProgress = null,
}) {
  try {
    if (!browserGeneratorPromise) {
      browserGeneratorPromise = (async () => {
        const mod = await import(/* @vite-ignore */ TRANSFORMERS_CDN);
        const { pipeline, env } = mod;
        if (env) {
          env.allowLocalModels = false;
        }
        const { hasWebGpu } = detectBrowserAiSupport();
        return pipeline('text-generation', BROWSER_LLM_ID, {
          dtype: 'q4',
          device: hasWebGpu ? 'webgpu' : 'wasm',
          progress_callback: (info) => {
            if (onProgress) onProgress(info);
          },
        });
      })();
    }

    const generator = await browserGeneratorPromise;
    const prompt = buildTutorPrompt({
      cyrillicText,
      traditionalText,
      galigText,
      focusedWord,
      issues,
    });

    const out = await generator(
      [
        { role: 'system', content: 'Та Монгол хэл, үндэсний бичгийн туслах багш. Товч бөгөөд оновчтой Монгол хэлээр хариулна.' },
        { role: 'user', content: prompt },
      ],
      { max_new_tokens: 180, temperature: 0.3, do_sample: false }
    );

    const generated = out?.[0]?.generated_text;
    const text = Array.isArray(generated)
      ? generated[generated.length - 1]?.content || ''
      : String(generated || '');

    return {
      ok: true,
      model: 'Qwen2.5-0.5B (Хөтөч AI)',
      response: text.trim(),
    };
  } catch (err) {
    browserGeneratorPromise = null;
    return {
      ok: false,
      error: `Хөтчийн Нейро AI ачаалахад алдаа гарлаа: ${err?.message || 'WebGPU/WASM дэмжлэг эсвэл сүлжээг шалгана уу.'}`,
    };
  }
}

export async function interpretWithLocalOllama({
  cyrillicText,
  traditionalText,
  galigText,
  focusedWord = null,
  issues = [],
  model = 'gemma3:4b',
  endpoint = `${getOllamaBaseUrl()}/api/generate`,
}) {
  const prompt = buildTutorPrompt({
    cyrillicText,
    traditionalText,
    galigText,
    focusedWord,
    issues,
  });

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 120000);

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        model,
        prompt,
        stream: false,
        options: {
          num_predict: 220,
          temperature: 0.3,
        },
      }),
    });

    if (!res.ok) {
      return {
        ok: false,
        error: `Дотоод AI сервер алдаа буцаалаа (HTTP ${res.status}). Ollama дотор «${model}» загвар татагдсан эсэхийг шалгана уу.`,
      };
    }

    const data = await res.json();
    return {
      ok: true,
      model,
      response: (data.response || '').trim(),
    };
  } catch (err) {
    const aborted = err?.name === 'AbortError';
    const isHttpsRemote =
      typeof window !== 'undefined' && window.location.protocol === 'https:';
    return {
      ok: false,
      error: aborted
        ? 'Дотоод Ollama сервер хариу өгөх хугацаа хэтэрлээ (120 сек).'
        : isHttpsRemote
          ? 'Вэб хувилбар (HTTPS) дээр «Хөтчийн Нейро AI» горимыг сонговол ямар ч сервергүйгээр үнэгүй ажиллана. Харин Ollama AI нь зөвхөн өөрийн компьютер дээр localhost асаалттай үед холбогдоно.'
          : 'Дотоод Ollama AI (http://localhost:11434) асаагүй байна. «Хөтчийн Нейро AI» горимыг ашиглах эсвэл ollama serve ажиллуулна уу.',
    };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * 4 хатуу дүрэмтэй OCR текст цэвэрлэгч ба орчуулагч (Хөтчийн AI эсвэл Дотоод Ollama)
 */
export async function refineOcrWithAi({
  rawTraditional,
  rawCyrillic,
  mode = 'browser',
  model = 'gemma3:4b',
  onProgress = null,
}) {
  const strictPrompt = [
    'You are an expert Mongolian OCR and translation assistant. Clean and translate the OCR text accurately.',
    'STRICT RULES:',
    '1. SCRIPT: Output all Mongolian text strictly in standard Mongolian Cyrillic (including Ө, Ү, С, М). NEVER output Latin transliteration (галиг).',
    '2. LINE CONTINUITY: Treat the text as continuous sentences with proper punctuation (dots and commas). Automatically merge words or suffixes that were split across line breaks.',
    '3. HANDWRITING & LEGIBILITY: If the extracted text is completely illegible gibberish or unsupported, stop immediately and reply ONLY with: "This text format or handwriting is not supported."',
    '4. EFFICIENCY: Output ONLY the final cleaned Mongolian Cyrillic text. Do not include greetings, filler, or explanations.',
    '',
    `OCR Traditional: ${rawTraditional || ''}`,
    `OCR Draft Cyrillic: ${rawCyrillic || ''}`,
  ].join('\n');

  if (mode === 'ollama') {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    try {
      const res = await fetch(`${getOllamaBaseUrl()}/api/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          model,
          prompt: strictPrompt,
          stream: false,
          options: { num_predict: 360, temperature: 0.15 },
        }),
      });
      if (!res.ok) return { ok: false, error: `Ollama HTTP ${res.status}` };
      const data = await res.json();
      return { ok: true, response: (data.response || '').trim() };
    } catch {
      return { ok: false, error: 'Дотоод Ollama холбогдсонгүй.' };
    } finally {
      clearTimeout(timer);
    }
  }

  try {
    if (!browserGeneratorPromise) {
      browserGeneratorPromise = (async () => {
        const mod = await import(/* @vite-ignore */ TRANSFORMERS_CDN);
        const { pipeline, env } = mod;
        if (env) env.allowLocalModels = false;
        const { hasWebGpu } = detectBrowserAiSupport();
        return pipeline('text-generation', BROWSER_LLM_ID, {
          dtype: 'q4',
          device: hasWebGpu ? 'webgpu' : 'wasm',
          progress_callback: (info) => {
            if (onProgress) onProgress(info);
          },
        });
      })();
    }
    const generator = await browserGeneratorPromise;
    const out = await generator(
      [
        { role: 'system', content: 'Output ONLY clean standard Mongolian Cyrillic sentences with proper punctuation. No filler.' },
        { role: 'user', content: strictPrompt },
      ],
      { max_new_tokens: 280, temperature: 0.15, do_sample: false }
    );
    const generated = out?.[0]?.generated_text;
    const text = Array.isArray(generated)
      ? generated[generated.length - 1]?.content || ''
      : String(generated || '');
    return { ok: true, response: text.trim() };
  } catch (err) {
    browserGeneratorPromise = null;
    return {
      ok: false,
      error: `Хөтчийн AI цэвэрлэхэд алдаа гарлаа: ${err?.message || ''}`,
    };
  }
}
