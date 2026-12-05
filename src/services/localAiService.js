/**
 * 100% Дотоод (Орон нутгийн Ollama) AI хэл зүй ба утга тайлбарлагч холбогч.
 * Үүлэн (Cloud) API огт ашиглахгүй, зөвхөн хэрэглэгчийн компьютер дээрх localhost:11434 сервер рүү хандана.
 */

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

export async function interpretWithLocalOllama({
  cyrillicText,
  traditionalText,
  galigText,
  focusedWord = null,
  model = 'gemma3:4b',
  endpoint = `${getOllamaBaseUrl()}/api/generate`,
}) {
  const targetSection = focusedWord
    ? `Сонгосон үг: «${focusedWord.cyrillic || focusedWord.coreWord || ''}» (Галиг: «${focusedWord.galig || ''}»).`
    : '';

  const prompt = [
    'Чи бол Монгол бичиг болон Монгол хэлний зөв бичих зүйн багш.',
    'Дараах өгүүлбэрийн утга ба зөв бичгийн онцлогийг зөвхөн 3 товч өгүүлбэрээр Монгол хэлээр тайлбарла:',
    `Өгүүлбэр: ${cyrillicText || ''}`,
    `Үсэгчилсэн галиг: ${galigText || ''}`,
    targetSection,
  ]
    .filter(Boolean)
    .join('\n');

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
          ? 'Вэб хувилбар (HTTPS) дээр орчуулга ба 64px OCR бүхэлдээ хөтөч дотор ажиллана. Харин Ollama AI нь зөвхөн өөрийн компьютер дээр localhost (http://localhost:11434) асаалттай үед эсвэл гарал үүслийн зөвшөөрөл (OLLAMA_ORIGINS) олгосон үед холбогдоно.'
          : 'Дотоод Ollama AI (http://localhost:11434) асаагүй байна. Суулгах ба загвар сургах зааврыг ocr_training/AI_GUIDE.md файлаас үзнэ үү.',
    };
  } finally {
    clearTimeout(timer);
  }
}
