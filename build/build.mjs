import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const compatDir = path.join(root, 'src', 'compat');
const partNames = [
  '00-bootstrap.js',
  '01-config-and-diagnostics.js',
  '02-tool-and-message-rules.js',
  '03-message-normalizer.js',
  '04-input-normalizer.js',
  '05-tokenizer-bridge.js',
  '06-usage-database-a.js',
  '07-usage-database-b.js',
  '08-network-guard.js',
  '09-network-adapters.js',
  '10-ui-style-a.js',
  '11-ui-style-b.js',
  '12-ui-style-c.js',
  '13-ui-events-and-boot.js',
];
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const source = partNames.map(name => fs.readFileSync(path.join(compatDir, name), 'utf8')).join('');
const workerDir = path.join(root, 'assets', 'deepseek-worker');
const workerParts = fs.readdirSync(workerDir).filter(name => name.endsWith('.jsfrag')).sort();
if (!workerParts.length) throw new Error('Tokenizer worker fragments are missing');
const worker = workerParts.map(name => fs.readFileSync(path.join(workerDir, name), 'utf8')).join('');
if (!source.includes('__STSG_TOKENIZER_SOURCE__')) throw new Error('Tokenizer placeholder is missing');
const content = source.replace('__STSG_TOKENIZER_SOURCE__', () => JSON.stringify(worker));
if (/const DEEPSEEK_WORKER_SOURCE = __STSG_TOKENIZER_SOURCE__/.test(content)) throw new Error('Tokenizer placeholder was not replaced');

const output = {
  type: 'script',
  enabled: true,
  name: 'SillyTavern · 发送检查与用量统计 v19（液态玻璃·固定输出 Token）',
  id: 'st-send-guard-usage-stats-v19',
  content,
  info: 'v19：保留发送检查、完整用量统计与诊断功能；新增固定输出 Token 处理、测试模式统计与液态玻璃 UI。',
  button: { enabled: true, buttons: [] },
  data: {},
  export_with: { data: true, button: true },
};
const destination = path.join(root, 'dist', 'sillytavern-send-guard-v19.json');
fs.mkdirSync(path.dirname(destination), { recursive: true });
fs.writeFileSync(destination, JSON.stringify(output, null, 2) + '\n');
console.log(`Built ${path.relative(root, destination)} (${content.length.toLocaleString()} JS bytes)`);
