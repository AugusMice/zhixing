import fs from 'node:fs';

const sourcePath = 'content/questions/geography-v08.json';
const source = JSON.parse(fs.readFileSync(sourcePath, 'utf8'));
const groups = ['earth', 'hydro', 'human', 'region'];
const rewritten = new Map();
for (const group of groups) {
  const batch = JSON.parse(fs.readFileSync(`work/geo-v08-${group}.json`, 'utf8'));
  for (const question of batch) {
    if (rewritten.has(question.id)) throw new Error(`Duplicate rewritten id: ${question.id}`);
    rewritten.set(question.id, question);
  }
}
if (source.length !== 224 || rewritten.size !== 224) throw new Error('Expected exactly 224 original and rewritten questions');
const output = source.map((original) => {
  const question = rewritten.get(original.id);
  if (!question) throw new Error(`Missing rewritten question: ${original.id}`);
  for (const key of ['subjectId', 'type', 'source']) {
    if (question[key] !== original[key]) throw new Error(`${original.id}: ${key} changed`);
  }
  if (JSON.stringify(question.kpIds) !== JSON.stringify(original.kpIds)) throw new Error(`${original.id}: kpIds changed`);
  return question;
});
fs.writeFileSync(sourcePath, `${JSON.stringify(output, null, 2)}\n`, 'utf8');
console.log('Merged 224 rewritten geography questions; IDs/order/subjectId/type/kpIds/source preserved.');
