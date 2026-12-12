const { EmbedBuilder, MessageFlags, PermissionFlagsBits } = require('discord.js');
const EPH = MessageFlags.Ephemeral;
const emb = (d, c = 0x5865F2) => new EmbedBuilder().setColor(c).setDescription(d);
const send = (i, p) => {
  if (i.deferred || i.replied) { const { flags, ...r } = p; return i.editReply(r); }
  return i.reply(p);
};
const ok = (i, t) => send(i, { embeds: [emb('✅ ' + t, 0x2ECC71)], flags: EPH });
const err = (i, t) => send(i, { embeds: [emb('❌ ' + t, 0xE74C3C)], flags: EPH });
const isAdmin = i => !!i.memberPermissions?.has(PermissionFlagsBits.Administrator);
const needAdmin = async i => { if (isAdmin(i)) return false; await err(i, 'هذا الأمر للإدارة فقط.'); return true; };
const fmt = n => Number(n).toLocaleString('en-US');
const rnd = (a, b) => Math.floor(Math.random() * (b - a + 1)) + a;
const pick = a => a[Math.floor(Math.random() * a.length)];
const hexColor = s => { const m = /^#?([0-9a-f]{6})$/i.exec(s || ''); return m ? parseInt(m[1], 16) : null; };
const nl = s => (s || '').replace(/\\n/g, '\n');
function parseDuration(s) {
  const U = { s: 1e3, m: 6e4, h: 36e5, d: 864e5, w: 6048e5 };
  let t = 0, m; const re = /(\d+)\s*([smhdw])/gi;
  while ((m = re.exec(s || ''))) t += parseInt(m[1]) * U[m[2].toLowerCase()];
  return t;
}
module.exports = { EPH, emb, send, ok, err, isAdmin, needAdmin, fmt, rnd, pick, hexColor, nl, parseDuration };
