// Shared environment configuration for image generation scripts
// Copy .env.example to .env and fill in your API key before running these scripts

export function readEnv() {
  const API_KEY = process.env.OPENAI_API_KEY;
  if (!API_KEY) {
    throw new Error(
      'OPENAI_API_KEY env var is not set. ' +
      'Copy .env.example to .env and fill in your key.'
    );
  }

  const BASE_URL = process.env.OPENAI_BASE_URL ?? 'http://newapi.wr.wstudio.work/v1';

  return { API_KEY, BASE_URL };
}
