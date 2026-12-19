import test from 'node:test';
import assert from 'node:assert/strict';
import { decodeHtml, extractImages, extractArticleLinks } from '../scripts/fetch_51test_papers.mjs';
import { filterFiles } from '../scripts/fetch_deekur_papers.mjs';

test('51test decodes GB18030 Chinese article text', () => {
  const bytes = Uint8Array.from([0xca, 0xfd, 0xd1, 0xa7]); // GB18030: 数学
  assert.equal(decodeHtml(bytes, 'text/html; charset=gb18030'), '数学');
});
test('51test extracts lazy and regular image URLs, deduplicated', () => {
  const html = '<img src="/placeholder.gif" data-original="https://img.wykw.com/uploadfile/tiku/a.jpg"><img src="https://img.wykw.com/uploadfile/tiku/a.jpg"><img data-src="/paper/p2.png">';
  assert.deepEqual(extractImages(html, 'https://www.51test.net/show/1.html'), ['https://img.wykw.com/uploadfile/tiku/a.jpg', 'https://www.51test.net/paper/p2.png']);
});
test('51test article/page links resolve against source', () => {
  assert.deepEqual(extractArticleLinks('<a href="/show/1_2.html">next</a><a href="https://elsewhere.test/a.html">x</a>', 'https://www.51test.net/show/1.html'), ['https://www.51test.net/show/1_2.html']);
});
test('deekur filters 2025/2026 PDFs and TeX by keyword', () => {
  const files = [
    { path: '2025/全国2/数学.pdf' }, { path: '2026/重庆/物理.tex' },
    { path: '2024/全国2/数学.pdf' }, { path: '2026/四川/化学.pdf' },
  ];
  assert.deepEqual(filterFiles(files, { years: [2025, 2026], keywords: ['全国2', '重庆'] }).map(x => x.path), ['2025/全国2/数学.pdf', '2026/重庆/物理.tex']);
});
