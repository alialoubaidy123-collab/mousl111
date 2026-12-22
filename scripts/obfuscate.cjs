// يشوّش ملفات js الخاصة بالنظام في مجلد الموقع الجاهز قبل نشره بمستودع عام.
// الاستخدام: node scripts/obfuscate.cjs <مجلد الواجهة الجاهز، مثل site/v3> [مسار مكتبة javascript-obfuscator]
const fs = require('fs'), path = require('path');
const dir = process.argv[2]; const lib = process.argv[3] || 'javascript-obfuscator';
const O = require(lib);
const opts = { compact: true, stringArray: true, stringArrayEncoding: ['base64'], stringArrayThreshold: 0.8, stringArrayRotate: true, stringArrayShuffle: true,
  identifierNamesGenerator: 'hexadecimal', renameGlobals: false, controlFlowFlattening: false, deadCodeInjection: false, selfDefending: false,
  transformObjectKeys: false, unicodeEscapeSequence: false, simplify: true, splitStrings: false, target: 'browser' };
const files = fs.readdirSync(path.join(dir, 'js')).filter(f => f.endsWith('.js')).map(f => path.join(dir, 'js', f));
if (fs.existsSync(path.join(dir, 'sw.js'))) files.push(path.join(dir, 'sw.js'));
for (const f of files) {
  const src = fs.readFileSync(f, 'utf8');
  const out = O.obfuscate(src, Object.assign({}, opts, f.endsWith('sw.js') || f.endsWith('xlsx-worker.js') ? { target: 'browser-no-eval' } : {})).getObfuscatedCode();
  fs.writeFileSync(f, out); console.log('شُوّش', path.relative(dir, f), src.length, '→', out.length);
}
