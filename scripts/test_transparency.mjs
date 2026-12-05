import fs from 'node:fs';

async function testTransparentBackground() {
  const API_KEY = 'sk-u7lRYLYZLai1HJCBlcaDuCzA4vS99YyOX31URxl06On3xZSS';
  const BASE_URL = 'http://newapi.wr.wstudio.work/v1';

  console.log("Testing API transparency...");

  try {
    const res = await fetch(`${BASE_URL}/images/generations`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${API_KEY}`,
      },
      body: JSON.stringify({
        model: 'gpt-image-2.6-sunburst',
        prompt: '1girl, anime girl, solo, white shirt, blue skirt, high quality, flat 2d style',
        // 猜测支持的参数，实际取决于 API 实现
        extra_params: {
            background: "transparent",
            format: "png"
        },
        n: 1,
        size: '1024x1024',
      }),
    });

    const data = await res.json();
    console.log("Response:", JSON.stringify(data, null, 2));
  } catch (e) {
    console.error("Error:", e.message);
  }
}

testTransparentBackground();
