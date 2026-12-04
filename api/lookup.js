/**
 * Vercel Serverless Function: /api/lookup?word=<үг>
 * mongoltoli.mn сайтын хайлтаас үгийн тайлбар авч CORS-гүйгээр буцаана.
 */
function stripHtml(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&#(\d+);/g, (_, num) => String.fromCharCode(Number(num)))
    .replace(/[ \t\r\n]+/g, ' ')
    .trim();
}

export async function queryMongolToli(word) {
  const cleanWord = String(word || '').trim();
  if (!cleanWord) {
    return { found: false, word: '', message: 'Хайх үгээ оруулна уу.' };
  }

  const targetUrl = `https://mongoltoli.mn/search.php?opt=1&txt=${encodeURIComponent(cleanWord)}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4500);

  try {
    const response = await fetch(targetUrl, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'MongolBichigLearningApp/1.0',
        Accept: 'text/html,application/xhtml+xml',
      },
    });
    clearTimeout(timer);

    if (!response.ok) {
      return {
        found: false,
        fallback: true,
        word: cleanWord,
        message: 'Монгол толь руу холбогдоход түр саатал гарлаа.',
      };
    }

    const html = await response.text();
    // Тайлбар эсвэл дэлгэрэнгүй холбоос хайх
    const detailMatch = html.match(/href=["']([^"']*\/dictionary\/detail\/\d+[^"']*)["']/i);
    const meaningBlock =
      html.match(/<div[^>]*class=["'][^"']*(?:meaning|tailbar|desc|word_desc|content)[^"']*["'][^>]*>([\s\S]*?)<\/div>/i) ||
      html.match(/<p[^>]*class=["'][^"']*(?:meaning|tailbar|desc)[^"']*["'][^>]*>([\s\S]*?)<\/p>/i);

    let extracted = meaningBlock ? stripHtml(meaningBlock[1]) : '';
    if (!extracted && detailMatch) {
      const detailUrl = detailMatch[1].startsWith('http')
        ? detailMatch[1]
        : `https://mongoltoli.mn${detailMatch[1].startsWith('/') ? '' : '/'}${detailMatch[1]}`;
      const detailCtrl = new AbortController();
      const detailTimer = setTimeout(() => detailCtrl.abort(), 3500);
      try {
        const dRes = await fetch(detailUrl, { signal: detailCtrl.signal });
        clearTimeout(detailTimer);
        if (dRes.ok) {
          const dHtml = await dRes.text();
          const dBlock =
            dHtml.match(/<div[^>]*class=["'][^"']*(?:meaning|tailbar|desc|detail|entry)[^"']*["'][^>]*>([\s\S]*?)<\/div>/i) ||
            dHtml.match(/<ol[^>]*>([\s\S]*?)<\/ol>/i);
          if (dBlock) {
            extracted = stripHtml(dBlock[1]).slice(0, 380);
          }
        }
      } catch {
        clearTimeout(detailTimer);
      }
    }

    if (extracted && extracted.length > 5) {
      return {
        found: true,
        word: cleanWord,
        meaning: extracted.slice(0, 420),
        pos: 'Толь бичгийн тайлбар',
        url: targetUrl,
        source: 'mongoltoli',
      };
    }

    return {
      found: false,
      fallback: true,
      word: cleanWord,
      url: targetUrl,
      message: 'Монгол толь дээр шууд илэрц олдсонгүй. Дотоод задлалаар тайлбарлав.',
    };
  } catch {
    clearTimeout(timer);
    return {
      found: false,
      fallback: true,
      word: cleanWord,
      message: 'Сүлжээний хязгаарлалттай тул дотоод хэл зүйн задлалыг ашиглав.',
    };
  }
}

export default async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 's-maxage=3600, stale-while-revalidate=86400');

  const word = req.query?.word || '';
  const result = await queryMongolToli(word);
  res.status(200).json(result);
}
