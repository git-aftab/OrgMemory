import OpenAI from 'openai';

export const openai = new OpenAI({
  apiKey: process.env.OPENROUTER_API_KEY,
  baseURL: 'https://openrouter.ai/api/v1',
});

export const EMBEDDING_MODEL = 'openai/text-embedding-3-small';
export const LLM_MODEL = 'google/gemini-2.0-flash-001';