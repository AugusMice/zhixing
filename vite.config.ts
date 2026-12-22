import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
// @ts-ignore -- Node-only helper implemented in plain ESM, no type declarations needed here.
import { createPaperBank } from './api/paper-bank.js';

/**
 * 开发服务器只读提供私有卷库里的原卷图片。
 * 生产构建由 server.mjs 处理 /papers；两层都直接读 paper-bank/，不依赖 public/papers。
 */
function paperBankDevPlugin() {
  return {
    name: 'zhixing-paper-bank-dev',
    configureServer(server: any) {
      // 开发环境明确关闭远端回源与 token（/papers 是本地只读资源），
      // 目录仍遵循 ZHIXING_PAPER_BANK_DIR / 默认 ./paper-bank。
      const bank = createPaperBank({ remote: '', token: '', logger: console });
      server.middlewares.use((req: any, res: any, next: (err?: unknown) => void) => {
        const rawTarget = String(req.url || '/');
        const queryIndex = rawTarget.indexOf('?');
        const rawPathname = queryIndex === -1 ? rawTarget : rawTarget.slice(0, queryIndex);
        // WHATWG URL turns `/papers/%2e%2e/foo` into `/foo`; inspect the raw
        // target too, otherwise connect would continue and Vite could serve a
        // source file outside the bank.
        const rawPaperRequest = rawPathname === '/papers' || rawPathname.startsWith('/papers/');
        let pathname = '';
        try {
          pathname = new URL(rawTarget, 'http://localhost').pathname;
        } catch {
          next();
          return;
        }
        if (!rawPaperRequest && pathname !== '/papers' && !pathname.startsWith('/papers/')) {
          next();
          return;
        }
        // handleLegacy 是纯本地只读路径：GET/HEAD、白名单、防穿越、ETag/immutable 缓存、
        // HEAD 与 SVG 压缩都在与生产相同的实现里；不存在时 404，绝不回退到 index.html。
        // 原始路径以 `/papers` 开头时传未归一化的 pathname，让白名单拒绝点段。
        Promise.resolve(bank.handleLegacy(req, res, rawPaperRequest ? { pathname: rawPathname } : { pathname })).catch(next);
      });
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [react(), paperBankDevPlugin()],
  server: {
    host: '0.0.0.0',
    port: 5173,
    // 截图用的无头浏览器配置目录很大，别让 Vite 监听它，否则会反复触发整页刷新
    watch: { ignored: ['**/.edge-profile/**', '**/shots/**', '**/.tmp-esbuild/**', '**/work/**'] },
  },
  preview: {
    host: '0.0.0.0',
    port: 4173,
  },
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 1200,
    rollupOptions: {
      output: {
        // 题库会持续增长，把不会随内容变化的依赖单独切出来，
        // 这样更新题库时只失效一个 chunk，其余走缓存。
        manualChunks(id: string) {
          if (id.includes('node_modules/katex')) return 'katex';
          if (id.includes('node_modules/marked')) return 'marked';
          if (id.includes('node_modules/react')) return 'react';
          // 题库/知识点按 ?raw 懒加载，合并成两个块：
          // 否则每个 JSON 各占一个请求，HTTP/1.1 下启动会排队
          if (id.includes('content/questions/')) return 'qbank';
          if (id.includes('content/knowledge/')) return 'knowledge';
          return undefined;
        },
      },
    },
  },
});
