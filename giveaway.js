const { SlashCommandBuilder: S, EmbedBuilder, ActionRowBuilder: Row, ButtonBuilder: B, ButtonStyle: BS, ChannelType, PermissionFlagsBits: P } = require('discord.js');
const db = require('../utils/db');
const { err, ok, parseDuration, EPH } = require('../utils/helpers');

const embed = (w, ended, winners) => {
  const e = new EmbedBuilder().setColor(ended ? 0x95A5A6 : 0xF1C40F).setTitle(`🎉 ${w.prize}`)
    .setDescription(ended
      ? `**انتهى القفاواي**\n🏆 الفائزين: ${winners?.length ? winners.map(x => `<@${x}>`).join(' ') : 'لا أحد'}\n👤 من: <@${w.host}>`
      : `اضغط الزر للمشاركة!\n⏰ ينتهي: <t:${Math.floor(w.end / 1000)}:R>\n🏆 عدد الفائزين: **${w.winners}**\n👥 المشاركين: **${w.entries.length}**\n👤 من: <@${w.host}>${w.role ? `\n🎭 مطلوب رتبة: <@&${w.role}>` : ''}`);
  return e;
};
const btn = dis => new Row().addComponents(new B().setCustomId('gw:join').setLabel('شارك').setEmoji('🎉').setStyle(BS.Primary).setDisabled(dis));
const draw = (w, n) => [...w.entries].sort(() => Math.random() - 0.5).slice(0, n);

async function endGiveaway(client, gid, mid) {
  const g = db.guild(gid), w = g.giveaways[mid]; if (!w || w.ended) return;
  w.ended = true; w.won = draw(w, w.winners); db.save();
  try {
    const c = await client.channels.fetch(w.ch), m = await c.messages.fetch(mid);
    await m.edit({ embeds: [embed(w, true, w.won)], components: [btn(true)] });
    await c.send(w.won.length ? `🎊 مبروك ${w.won.map(x => `<@${x}>`).join(' ')}! فزتم بـ **${w.prize}**` : `😢 ما شارك أحد في قفاواي **${w.prize}**`);
  } catch {}
}

module.exports = {
  commands: [{
    data: new S().setName('giveaway').setDescription('نظام القفاواي').setDefaultMemberPermissions(P.ManageGuild)
      .addSubcommand(s => s.setName('start').setDescription('بدء قفاواي')
        .addStringOption(o => o.setName('prize').setDescription('الجائزة').setRequired(true))
        .addStringOption(o => o.setName('duration').setDescription('المدة مثل 30m أو 2h أو 1d').setRequired(true))
        .addIntegerOption(o => o.setName('winners').setDescription('عدد الفائزين').setMinValue(1).setMaxValue(20))
        .addChannelOption(o => o.setName('channel').setDescription('الروم').addChannelTypes(ChannelType.GuildText))
        .addRoleOption(o => o.setName('role').setDescription('رتبة مطلوبة للمشاركة')))
      .addSubcommand(s => s.setName('end').setDescription('إنهاء قفاواي الآن').addStringOption(o => o.setName('message_id').setDescription('ايدي رسالة القفاواي').setRequired(true)))
      .addSubcommand(s => s.setName('reroll').setDescription('إعادة سحب فائز').addStringOption(o => o.setName('message_id').setDescription('ايدي رسالة القفاواي').setRequired(true))),
    async run(i) {
      const g = db.guild(i.guildId), sub = i.options.getSubcommand();
      if (sub === 'start') {
        const ms = parseDuration(i.options.getString('duration'));
        if (ms < 10000 || ms > 30 * 864e5) return err(i, 'المدة غير صالحة (من 10 ثواني إلى 30 يوم).');
        const c = i.options.getChannel('channel') || i.channel;
        const w = { ch: c.id, prize: i.options.getString('prize'), end: Date.now() + ms, winners: i.options.getInteger('winners') || 1, host: i.user.id, entries: [], ended: false, role: i.options.getRole('role')?.id || null };
        const m = await c.send({ embeds: [embed(w)], components: [btn(false)] });
        g.giveaways[m.id] = w; db.save(); return ok(i, `بدأ القفاواي في ${c}`);
      }
      const w = g.giveaways[i.options.getString('message_id')];
      if (!w) return err(i, 'ما لقيت قفاواي بهذا الايدي.');
      if (sub === 'end') { if (w.ended) return err(i, 'منتهي مسبقاً.'); await endGiveaway(i.client, i.guildId, i.options.getString('message_id')); return ok(i, 'تم الإنهاء.'); }
      if (!w.ended) return err(i, 'القفاواي لم ينته بعد.');
      const n = draw(w, 1);
      const c = await i.client.channels.fetch(w.ch).catch(() => null);
      c?.send(n.length ? `🔁 الفائز الجديد: <@${n[0]}> — **${w.prize}**` : 'لا يوجد مشاركين.');
      return ok(i, 'تم.');
    }
  }],
  ready(client) {
    setInterval(() => {
      for (const gid of client.guilds.cache.keys()) {
        const g = db.guild(gid);
        for (const [mid, w] of Object.entries(g.giveaways)) if (!w.ended && w.end <= Date.now()) endGiveaway(client, gid, mid);
      }
    }, 10000);
  },
  async component(i) {
    if (i.customId !== 'gw:join') return false;
    const w = db.guild(i.guildId).giveaways[i.message.id];
    if (!w || w.ended) return err(i, 'انتهى هذا القفاواي.'), true;
    if (w.role && !i.member.roles.cache.has(w.role)) return err(i, `تحتاج رتبة <@&${w.role}> للمشاركة.`), true;
    const k = w.entries.indexOf(i.user.id);
    k >= 0 ? w.entries.splice(k, 1) : w.entries.push(i.user.id); db.save();
    await i.update({ embeds: [embed(w)] });
    await i.followUp({ content: k >= 0 ? '❌ انسحبت من القفاواي.' : '✅ تم تسجيلك، بالتوفيق!', flags: EPH });
    return true;
  }
};
