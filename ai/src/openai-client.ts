import OpenAI from 'openai';

export function createOpenAIClient(apiKey?: string): OpenAI {
  const key = apiKey ?? process.env.OPENAI_API_KEY;
  if (!key) {
    throw new Error('OPENAI_API_KEY is not configured. Set it in apps/api/.env.');
  }
  return new OpenAI({ apiKey: key });
}
