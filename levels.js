const { SlashCommandBuilder: S, EmbedBuilder, PermissionFlagsBits: P, ChannelType, Events } = require('discord.js');
const db = require('../db');
const { emb, err, ok, send, rnd, fmt, EPH } = require('../utils');

const need = l => 5 * l * l + 50 * l + 100;               // XP المطلوب للانتقال من فل l إلى l+1
function info(xp) { let l = 0, r = xp; while (r >= need(l)) { r -= need(l); l++; } return { level: l, cur: r, next: need(l) }; }
const totalFor = lvl => { let t = 0; for (let k = 0; k < lvl; k++) t += need(k); return t; };
const cd = new Map();

async function giveRewards(member, guild, lvl) {
  const lv = db.guild(guild.id).levels;
  for (const r of lv.rewards) {
    if (r.level > lvl) continue;
    const role = guild.roles.cache.get(r.role);
    if (role?.editable && !member.roles.cache.has(role.id)) await member.roles.add(role).catch(() => {});
  }
}

const adm = P.ManageGuild;
module.exports = {
  commands: [
    { scope: 'general', data: new S().setName('rank').setDescription('مستواك (اللفل)').addUserOption(o => o.setName('user').setDescription('عضو')),
      async run(i) {
        const u = i.options.getUser('user') || i.user, lv = db.guild(i.guildId).levels;
        const d = lv.users[u.id] || { xp: 0 }, f = info(d.xp);
        const pos = Object.entries(lv.users).sort((a, b) => b[1].xp - a[1].xp).findIndex(x => x[0] === u.id) + 1;
        const fill = Math.round(f.cur / f.next * 10);
        send(i, { embeds: [new EmbedBuilder().setColor(0x5865F2).setAuthor({ name: u.username, iconURL: u.displayAvatarURL() })
          .addFields({ name: '📈 اللفل', value: String(f.level), inline: true }, { name: '🏅 الترتيب', value: pos ? `#${pos}` : '-', inline: true }, { name: '✨ إجمالي XP', value: fmt(d.xp), inline: true })
          .setDescription(`${'🟦'.repeat(fill)}${'⬛'.repeat(10 - fill)}\n${fmt(f.cur)} / ${fmt(f.next)} XP`)] });
      } },
    { scope: 'general', data: new S().setName('toplevels').setDescription('أعلى الأعضاء مستوى'),
      async run(i) {
        const all = Object.entries(db.guild(i.guildId).levels.users).sort((a, b) => b[1].xp - a[1].xp).slice(0, 10);
        send(i, { embeds: [emb(all.length ? all.map(([id, d], k) => `**${k + 1}.** <@${id}> — لفل **${info(d.xp).level}** (${fmt(d.xp)} XP)`).join('\n') : 'ما أحد بدأ يتفاعل بعد.', 0xF1C40F).setTitle('🏆 متصدرين اللفلات')] });
      } },
    { data: new S().setName('levels').setDescription('إعدادات نظام اللفلات').setDefaultMemberPermissions(adm)
        .addSubcommand(s => s.setName('toggle').setDescription('تشغيل/إيقاف النظام').addBooleanOption(o => o.setName('enabled').setDescription('تشغيل؟').setRequired(true)))
        .addSubcommand(s => s.setName('channel').setDescription('روم إعلان الترقية (فاضي = نفس روم الرسالة)').addChannelOption(o => o.setName('channel').setDescription('الروم').addChannelTypes(ChannelType.GuildText)))
        .addSubcommand(s => s.setName('reward-add').setDescription('رتبة تنعطى عند لفل معين').addIntegerOption(o => o.setName('level').setDescription('اللفل').setMinValue(1).setRequired(true)).addRoleOption(o => o.setName('role').setDescription('الرتبة').setRequired(true)))
        .addSubcommand(s => s.setName('reward-remove').setDescription('حذف مكافأة').addIntegerOption(o => o.setName('level').setDescription('اللفل').setMinValue(1).setRequired(true)))
        .addSubcommand(s => s.setName('reward-list').setDescription('عرض المكافآت'))
        .addSubcommand(s => s.setName('set').setDescription('تحديد لفل عضو').addUserOption(o => o.setName('user').setDescription('العضو').setRequired(true)).addIntegerOption(o => o.setName('level').setDescription('اللفل').setMinValue(0).setMaxValue(500).setRequired(true)))
        .addSubcommand(s => s.setName('reset').setDescription('تصفير عضو').addUserOption(o => o.setName('user').setDescription('العضو').setRequired(true))),
      async run(i) {
        const lv = db.guild(i.guildId).levels, sub = i.options.getSubcommand();
        if (sub === 'toggle') { lv.on = i.options.getBoolean('enabled'); db.save(); return ok(i, lv.on ? 'تم التشغيل.' : 'تم الإيقاف.'); }
        if (sub === 'channel') { lv.channel = i.options.getChannel('channel')?.id || null; db.save(); return ok(i, lv.channel ? `إعلانات الترقية في <#${lv.channel}>` : 'الإعلان في نفس روم الرسالة.'); }
        if (sub === 'reward-add') {
          const r = i.options.getRole('role'), l = i.options.getInteger('level');
          if (!r.editable) return err(i, 'رتبة البوت لازم تكون أعلى من هذه الرتبة.');
          lv.rewards = lv.rewards.filter(x => x.level !== l); lv.rewards.push({ level: l, role: r.id }); db.save(); return ok(i, `عند لفل ${l} تنعطى ${r}`);
        }
        if (sub === 'reward-remove') { lv.rewards = lv.rewards.filter(x => x.level !== i.options.getInteger('level')); db.save(); return ok(i, 'تم.'); }
        if (sub === 'reward-list') return send(i, { embeds: [emb(lv.rewards.sort((a, b) => a.level - b.level).map(r => `لفل **${r.level}** ← <@&${r.role}>`).join('\n') || 'لا يوجد مكافآت.')], flags: EPH });
        const u = i.options.getUser('user');
        if (sub === 'set') { const l = i.options.getInteger('level'); lv.users[u.id] = { xp: totalFor(l), level: l }; db.save(); const m = await i.guild.members.fetch(u.id).catch(() => null); if (m) await giveRewards(m, i.guild, l); return ok(i, `لفل ${u} الآن ${l}`); }
        delete lv.users[u.id]; db.save(); ok(i, 'تم التصفير.');
      } }
  ],
  init(client) {
    client.on(Events.MessageCreate, async m => {
      if (m.author.bot || !m.guild || m.content.length < 3) return;
      const lv = db.guild(m.guild.id).levels;
      if (!lv.on) return;
      const key = m.guild.id + m.author.id, now = Date.now();
      if (now - (cd.get(key) || 0) < 60000) return;
      cd.set(key, now);
      const u = lv.users[m.author.id] ??= { xp: 0, level: 0 };
      u.xp += rnd(15, 25);
      const n = info(u.xp).level;
      if (n > u.level) {
        u.level = n; db.save();
        const c = (lv.channel && m.guild.channels.cache.get(lv.channel)) || m.channel;
        c.send({ content: `<@${m.author.id}>`, embeds: [emb(`🎉 مبروك ${m.author}! وصلت **لفل ${n}** 🚀`, 0x2ECC71)] }).catch(() => {});
        if (m.member) giveRewards(m.member, m.guild, n);
      } else db.save();
    });
  }
};
