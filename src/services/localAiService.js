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
  try {
    const res = await fetch(`${getOllamaBaseUrl()}/api/tags`);
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data.models)
      ? data.models.map((m) => m.name).filter(Boolean)
      : [];
  } catch {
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
