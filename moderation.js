const { SlashCommandBuilder: S, EmbedBuilder, PermissionFlagsBits: P, ChannelType } = require('discord.js');
const db = require('../utils/db');
const { emb, err, ok, send, EPH } = require('../utils/helpers');

const user = (s, d = 'العضو') => s.addUserOption(o => o.setName('user').setDescription(d).setRequired(true));
const reason = s => s.addStringOption(o => o.setName('reason').setDescription('السبب'));
const canAct = (i, m) => {
  if (!m) return 'العضو غير موجود في السيرفر.';
  if (m.id === i.user.id) return 'ما تقدر تسوي هذا على نفسك.';
  if (m.id === i.guild.ownerId) return 'هذا مالك السيرفر.';
  if (i.user.id !== i.guild.ownerId && m.roles.highest.position >= i.member.roles.highest.position) return 'رتبته مثل رتبتك أو أعلى.';
  if (!m.manageable) return 'رتبة البوت أقل من العضو.';
  return null;
};
const mod = (name, desc, perm, build) => (b => (build ? build(b) : b))(new S().setName(name).setDescription(desc).setDefaultMemberPermissions(perm));

module.exports = {
  commands: [
    { data: mod('ban', 'حظر عضو', P.BanMembers, b => reason(user(b)).addIntegerOption(o => o.setName('delete_days').setDescription('حذف رسائل آخر X أيام').setMinValue(0).setMaxValue(7))),
      async run(i) {
        const u = i.options.getUser('user'), m = await i.guild.members.fetch(u.id).catch(() => null);
        if (m) { const e = canAct(i, m); if (e) return err(i, e); if (!m.bannable) return err(i, 'لا أستطيع حظره.'); }
        const r = i.options.getString('reason') || 'بدون سبب';
        await i.guild.members.ban(u.id, { reason: `${i.user.tag}: ${r}`, deleteMessageSeconds: (i.options.getInteger('delete_days') || 0) * 86400 });
        send(i, { embeds: [emb(`🔨 تم حظر **${u.tag}**\nالسبب: ${r}`, 0xE74C3C)] });
      } },
    { data: mod('unban', 'فك حظر', P.BanMembers, b => b.addStringOption(o => o.setName('user_id').setDescription('ايدي العضو').setRequired(true))),
      async run(i) { await i.guild.members.unban(i.options.getString('user_id')).then(() => ok(i, 'تم فك الحظر.')).catch(() => err(i, 'العضو غير محظور أو الايدي خطأ.')); } },
    { data: mod('kick', 'طرد عضو', P.KickMembers, b => reason(user(b))),
      async run(i) {
        const m = await i.guild.members.fetch(i.options.getUser('user').id).catch(() => null), e = canAct(i, m); if (e) return err(i, e);
        const r = i.options.getString('reason') || 'بدون سبب'; await m.kick(`${i.user.tag}: ${r}`);
        send(i, { embeds: [emb(`👢 تم طرد **${m.user.tag}**\nالسبب: ${r}`, 0xE67E22)] });
      } },
    { data: mod('timeout', 'ميوت (تايم أوت)', P.ModerateMembers, b => reason(user(b)).addIntegerOption(o => o.setName('minutes').setDescription('المدة بالدقائق').setMinValue(1).setMaxValue(40320).setRequired(true))),
      async run(i) {
        const m = await i.guild.members.fetch(i.options.getUser('user').id).catch(() => null), e = canAct(i, m); if (e) return err(i, e);
        const n = i.options.getInteger('minutes'); await m.timeout(n * 60000, i.options.getString('reason') || undefined);
        send(i, { embeds: [emb(`🔇 تم إسكات ${m} لمدة **${n}** دقيقة`, 0xE67E22)] });
      } },
    { data: mod('untimeout', 'فك الميوت', P.ModerateMembers, user),
      async run(i) { const m = await i.guild.members.fetch(i.options.getUser('user').id).catch(() => null); if (!m) return err(i, 'غير موجود.'); await m.timeout(null); ok(i, 'تم فك الميوت.'); } },
    { data: mod('warn', 'تحذير عضو', P.ModerateMembers, b => reason(user(b))),
      async run(i) {
        const u = i.options.getUser('user'), g = db.guild(i.guildId), r = i.options.getString('reason') || 'بدون سبب';
        (g.warns[u.id] ??= []).push({ mod: i.user.id, reason: r, at: Date.now() }); db.save();
        u.send(`⚠️ تم تحذيرك في **${i.guild.name}**\nالسبب: ${r}`).catch(() => {});
        send(i, { embeds: [emb(`⚠️ تم تحذير ${u} (التحذير رقم **${g.warns[u.id].length}**)\nالسبب: ${r}`, 0xF1C40F)] });
      } },
    { data: mod('warnings', 'عرض تحذيرات عضو', P.ModerateMembers, user),
      async run(i) {
        const u = i.options.getUser('user'), w = db.guild(i.guildId).warns[u.id] || [];
        send(i, { embeds: [emb(w.length ? w.map((x, k) => `**${k + 1}.** ${x.reason} — <@${x.mod}> (<t:${Math.floor(x.at / 1000)}:R>)`).join('\n').slice(0, 4000) : 'لا يوجد تحذيرات.').setTitle(`تحذيرات ${u.username}`)], flags: EPH });
      } },
    { data: mod('clearwarns', 'مسح تحذيرات عضو', P.ModerateMembers, user),
      async run(i) { delete db.guild(i.guildId).warns[i.options.getUser('user').id]; db.save(); ok(i, 'تم المسح.'); } },
    { data: mod('clear', 'حذف رسائل', P.ManageMessages, b => b.addIntegerOption(o => o.setName('amount').setDescription('العدد (1-100)').setMinValue(1).setMaxValue(100).setRequired(true)).addUserOption(o => o.setName('user').setDescription('حذف رسائل عضو فقط'))),
      async run(i) {
        await i.deferReply({ flags: EPH });
        let n = i.options.getInteger('amount'); const u = i.options.getUser('user');
        let msgs = await i.channel.messages.fetch({ limit: 100 });
        msgs = [...msgs.values()]; if (u) msgs = msgs.filter(m => m.author.id === u.id);
        const del = await i.channel.bulkDelete(msgs.slice(0, n), true);
        ok(i, `تم حذف ${del.size} رسالة (الرسائل الأقدم من 14 يوم لا تُحذف).`);
      } },
    { data: mod('nuke', 'حذف كل شات الروم (يعيد إنشاءه)', P.ManageChannels),
      async run(i) {
        if (i.channel.type !== ChannelType.GuildText) return err(i, 'للرومات النصية فقط.');
        await ok(i, 'جاري التنظيف...');
        const c = i.channel, pos = c.position, nc = await c.clone();
        await c.delete(); await nc.setPosition(pos).catch(() => {});
        nc.send({ embeds: [emb(`💥 تم تنظيف الروم بواسطة ${i.user}`, 0xE74C3C)] });
      } },
    { data: mod('lock', 'قفل روم', P.ManageChannels, b => b.addChannelOption(o => o.setName('channel').setDescription('الروم (الحالي افتراضياً)').addChannelTypes(ChannelType.GuildText))),
      async run(i) { const c = i.options.getChannel('channel') || i.channel; await c.permissionOverwrites.edit(i.guild.id, { SendMessages: false }); send(i, { embeds: [emb(`🔒 تم قفل ${c}`, 0xE74C3C)] }); } },
    { data: mod('unlock', 'فتح روم', P.ManageChannels, b => b.addChannelOption(o => o.setName('channel').setDescription('الروم (الحالي افتراضياً)').addChannelTypes(ChannelType.GuildText))),
      async run(i) { const c = i.options.getChannel('channel') || i.channel; await c.permissionOverwrites.edit(i.guild.id, { SendMessages: null }); send(i, { embeds: [emb(`🔓 تم فتح ${c}`, 0x2ECC71)] }); } },
    { data: mod('slowmode', 'سلو مود', P.ManageChannels, b => b.addIntegerOption(o => o.setName('seconds').setDescription('الثواني (0 للإلغاء)').setMinValue(0).setMaxValue(21600).setRequired(true))),
      async run(i) { await i.channel.setRateLimitPerUser(i.options.getInteger('seconds')); ok(i, 'تم.'); } }
  ]
};
