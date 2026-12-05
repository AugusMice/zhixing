import fs from 'node:fs';
import path from 'node:path';

const API_KEY = 'sk-u7lRYLYZLai1HJCBlcaDuCzA4vS99YyOX31URxl06On3xZSS';
const BASE_URL = 'https://newapi.wr.wstudio.work/v1';

async function testApi() {
  console.log('Testing models endpoint...');
  try {
    const res = await fetch(`${BASE_URL}/models`, {
      headers: { Authorization: `Bearer ${API_KEY}` },
    });
    console.log('Models status:', res.status);
    if (res.ok) {
      const data = await res.json();
      const imageModels = data.data?.filter(m => m.id.includes('image') || m.id.includes('gpt') || m.id.includes('sunburst')) || [];
      console.log('Found models:', imageModels.map(m => m.id));
    } else {
      console.log('Models response:', await res.text());
    }
  } catch (e) {
    console.error('Models err:', e.message);
  }

  console.log('\nTesting images/generations endpoint with gpt-image-2.6-sunburst...');
  try {
    const res = await fetch(`${BASE_URL}/images/generations`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${API_KEY}`,
      },
      body: JSON.stringify({
        model: 'gpt-image-2.6-sunburst',
        prompt: '1girl, sci-fi anime style, solo, simple light background',
        n: 1,
        size: '1024x1024',
      }),
    });
    console.log('Image gen status:', res.status);
    const text = await res.text();
    console.log('Image gen raw response snippet:', text.slice(0, 300));
  } catch (e) {
    console.error('Image gen err:', e.message);
  }
}

testApi();
