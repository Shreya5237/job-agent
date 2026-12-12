import OpenAI from 'openai';
import { zodResponseFormat } from 'openai/helpers/zod';
import type { z } from 'zod';

export type AIProvider = 'nvidia' | 'openai';

export const NVIDIA_DEFAULT_BASE_URL = 'https://integrate.api.nvidia.com/v1';
export const NVIDIA_DEFAULT_MODEL = 'nvidia/llama-3.3-nemotron-super-49b-v1.5';
export const OPENAI_DEFAULT_MODEL = 'gpt-4o-mini';

export interface ResolvedAIConfig {
  provider: AIProvider;
  apiKey: string;
  baseURL?: string;
  model: string;
}

export function resolveAIConfig(overrides: { apiKey?: string; model?: string } = {}): ResolvedAIConfig {
  const explicitProvider = process.env.AI_PROVIDER?.toLowerCase();
  const hasNvidiaKey = Boolean(
    process.env.NVIDIA_API_KEY && process.env.NVIDIA_API_KEY !== 'nvapi-YOUR_NVIDIA_API_KEY'
  );
  const hasOpenAiKey = Boolean(
    process.env.OPENAI_API_KEY && process.env.OPENAI_API_KEY !== 'sk-YOUR_OPENAI_API_KEY'
  );

  const provider: AIProvider =
    explicitProvider === 'nvidia'
      ? 'nvidia'
      : explicitProvider === 'openai'
        ? 'openai'
        : hasNvidiaKey || !hasOpenAiKey
          ? 'nvidia'
          : 'openai';

  if (provider === 'nvidia') {
    const apiKey = overrides.apiKey ?? process.env.NVIDIA_API_KEY ?? '';
    if (!apiKey || apiKey === 'nvapi-YOUR_NVIDIA_API_KEY') {
      throw new Error(
        'NVIDIA_API_KEY is not configured. Get an nvapi-... key from https://build.nvidia.com and set it in apps/api/.env.'
      );
    }
    return {
      provider: 'nvidia',
      apiKey,
      baseURL: process.env.NVIDIA_BASE_URL || NVIDIA_DEFAULT_BASE_URL,
      model:
        overrides.model ??
        process.env.AI_MODEL ??
        process.env.NVIDIA_MODEL ??
        NVIDIA_DEFAULT_MODEL,
    };
  }

  const apiKey = overrides.apiKey ?? process.env.OPENAI_API_KEY ?? '';
  if (!apiKey || apiKey === 'sk-YOUR_OPENAI_API_KEY') {
    throw new Error('OPENAI_API_KEY is not configured. Set it in apps/api/.env.');
  }

  return {
    provider: 'openai',
    apiKey,
    baseURL: process.env.OPENAI_BASE_URL || undefined,
    model:
      overrides.model ??
      process.env.AI_MODEL ??
      process.env.OPENAI_RESUME_MODEL ??
      OPENAI_DEFAULT_MODEL,
  };
}

export function createOpenAIClient(apiKey?: string): OpenAI {
  const config = resolveAIConfig({ apiKey });
  return new OpenAI({
    apiKey: config.apiKey,
    ...(config.baseURL ? { baseURL: config.baseURL } : {}),
  });
}

export function extractJsonFromModelText(rawContent: string): unknown {
  // Strip reasoning <think>...</think> blocks emitted by reasoning Nemotron variants
  const withoutThink = rawContent.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  const fencedMatch = withoutThink.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const jsonText = (fencedMatch ? fencedMatch[1]! : withoutThink).trim();
  const firstBrace = jsonText.indexOf('{');
  const lastBrace = jsonText.lastIndexOf('}');
  const sliced =
    firstBrace !== -1 && lastBrace > firstBrace
      ? jsonText.slice(firstBrace, lastBrace + 1)
      : jsonText;
  return JSON.parse(sliced);
}

export async function runStructuredCompletion<TSchema extends z.ZodTypeAny>(params: {
  client?: OpenAI;
  apiKey?: string;
  model?: string;
  temperature?: number;
  systemPrompt: string;
  userPrompt: string;
  schema: TSchema;
  schemaName: string;
}): Promise<z.infer<TSchema>> {
  const config = !params.client ? resolveAIConfig({ apiKey: params.apiKey, model: params.model }) : null;
  const client =
    params.client ??
    new OpenAI({
      apiKey: config!.apiKey,
      ...(config!.baseURL ? { baseURL: config!.baseURL } : {}),
    });
  const model = params.model ?? config?.model ?? NVIDIA_DEFAULT_MODEL;
  const temperature = params.temperature ?? 0;
  const responseFormat = zodResponseFormat(params.schema, params.schemaName);

  try {
    const completion = await client.beta.chat.completions.parse({
      model,
      temperature,
      messages: [
        { role: 'system', content: params.systemPrompt },
        { role: 'user', content: params.userPrompt },
      ],
      response_format: responseFormat,
    });

    const message = completion.choices[0]?.message;
    if (!message) {
      throw new Error('Model returned an empty response.');
    }
    if (message.refusal) {
      throw new Error(`Model refused request: ${message.refusal}`);
    }
    if (message.parsed) {
      return params.schema.parse(message.parsed);
    }
    if (message.content) {
      const parsedJson = extractJsonFromModelText(message.content);
      return params.schema.parse(parsedJson);
    }
  } catch (err) {
    // If a provider/model rejects strict json_schema format, fall back to JSON prompt + Zod validation
    const isRefusal = err instanceof Error && err.message.startsWith('Model refused');
    if (isRefusal || !client.chat?.completions?.create) {
      throw err;
    }

    const schemaDescription = JSON.stringify(responseFormat.json_schema.schema);
    const fallback = await client.chat.completions.create({
      model,
      temperature,
      messages: [
        {
          role: 'system',
          content: `${params.systemPrompt}\n\nReturn ONLY valid JSON matching this JSON Schema (no extra commentary):\n${schemaDescription}`,
        },
        { role: 'user', content: params.userPrompt },
      ],
    });

    const content = fallback.choices[0]?.message?.content;
    if (!content) {
      throw err;
    }
    const parsedJson = extractJsonFromModelText(content);
    return params.schema.parse(parsedJson);
  }

  throw new Error('Model did not return structured JSON data.');
}
