const fs = require('fs'), path = require('path');
const DIR = path.join(__dirname, '..', '..', 'data');
const FILE = path.join(DIR, 'db.json');
fs.mkdirSync(DIR, { recursive: true });
let data = {};
try { data = JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch {}
let timer = null;
function flush() { try { fs.writeFileSync(FILE + '.tmp', JSON.stringify(data)); fs.renameSync(FILE + '.tmp', FILE); } catch (e) { console.error('db save', e.message); } }
function save() { if (timer) return; timer = setTimeout(() => { timer = null; flush(); }, 1500); }
process.on('exit', flush);
process.on('SIGINT', () => process.exit(0));
process.on('SIGTERM', () => process.exit(0));

const defaults = () => ({
  mc: { ip: '', port: 25565, edition: 'java', name: 'Minecraft Server', panelCh: null, panelMsg: null },
  channels: { general: [], games: [] },
  welcome: { on: false, channel: null, message: 'أهلاً بك {user} في **{server}** 🎉\nأنت العضو رقم **{count}**', image: null },
  autorole: null, shortcuts: {}, afk: {}, logs: { all: null, types: {} }, rules: '', voice: null,
  shop: [], users: {}, warns: {}, giveaways: {}, polls: {},
  tickets: {
    category: null, logs: null, staff: [], ping: [], counter: 0, open: {}, types: [],
    openMsg: 'أهلاً {user} 👋\nاشرح مشكلتك وسيرد عليك فريق الدعم قريباً.',
    panel: { title: '🎫 التذاكر', desc: 'اختر القسم المناسب من القائمة لفتح تذكرة.\nلا تفتح تذكرة بدون سبب.', image: null, thumb: null, color: 0x5865F2, footer: null, placeholder: 'اختر القسم...', ch: null, msg: null }
  },
  apply: { questions: [], results: null, accepted: null, role: null, title: '📝 التقديم على الإدارة', desc: 'اضغط الزر بالأسفل وجاوب على الأسئلة.' }
});
function fill(t, d) {
  for (const k in d) {
    if (t[k] === undefined) t[k] = structuredClone(d[k]);
    else if (d[k] && typeof d[k] === 'object' && !Array.isArray(d[k]) && t[k] && typeof t[k] === 'object') fill(t[k], d[k]);
  }
  return t;
}
function guild(id) { data[id] ??= {}; return fill(data[id], defaults()); }
module.exports = { guild, save };
