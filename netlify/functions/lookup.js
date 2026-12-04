import { queryMongolToli } from '../../api/lookup.js';

export async function handler(event) {
  const word = event.queryStringParameters?.word || '';
  const result = await queryMongolToli(word);

  return {
    statusCode: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    },
    body: JSON.stringify(result),
  };
}
