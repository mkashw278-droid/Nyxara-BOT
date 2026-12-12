const { SlashCommandBuilder: S, EmbedBuilder, ChannelType } = require('discord.js');
const db = require('../utils/db');
const { emb, err, ok, send, needAdmin } = require('../utils/helpers');

async function query(mc) {
  const base = mc.edition === 'bedrock' ? 'https://api.mcsrvstat.us/bedrock/3/' : 'https://api.mcsrvstat.us/3/';
  const r = await fetch(`${base}${mc.ip}:${mc.port}`, { headers: { 'User-Agent': 'DiscordMCBot/1.0' } });
  return r.json();
}
function statusEmbed(mc, d) {
  const e = new EmbedBuilder().setTitle(`⛏️ ${mc.name}`).setTimestamp().setFooter({ text: 'آخر تحديث' });
  e.addFields({ name: '🌐 IP', value: `\`${mc.ip}\``, inline: true }, { name: '🔌 Port', value: `\`${mc.port}\``, inline: true }, { name: '🎮 النسخة', value: mc.edition === 'bedrock' ? 'Bedrock' : 'Java', inline: true });
  if (!d || !d.online) return e.setColor(0xE74C3C).setDescription('🔴 **السيرفر مغلق (Offline)**');
  e.setColor(0x2ECC71).setDescription('🟢 **السيرفر شغال (Online)**');
  e.addFields({ name: '👥 اللاعبين', value: `${d.players?.online ?? 0} / ${d.players?.max ?? '?'}`, inline: true });
  if (d.version) e.addFields({ name: '📦 الإصدار', value: String(d.version).slice(0, 100), inline: true });
  const motd = d.motd?.clean?.join('\n');
  if (motd) e.addFields({ name: '📝 MOTD', value: motd.slice(0, 200) });
  return e;
}
const need = (i, g) => { if (!g.mc.ip) { err(i, 'لم يتم ضبط السيرفر بعد. الأدمن يستخدم `/mc set`'); return true; } return false; };

module.exports = {
  commands: [{
    scope: 'general',
    data: new S().setName('mc').setDescription('معلومات سيرفر ماين كرافت')
      .addSubcommand(s => s.setName('set').setDescription('(أدمن) ضبط بيانات السيرفر')
        .addStringOption(o => o.setName('ip').setDescription('الـ IP أو الدومين').setRequired(true))
        .addIntegerOption(o => o.setName('port').setDescription('البورت (الافتراضي 25565 جافا / 19132 بيدروك)'))
        .addStringOption(o => o.setName('edition').setDescription('النسخة').addChoices({ name: 'Java', value: 'java' }, { name: 'Bedrock', value: 'bedrock' }))
        .addStringOption(o => o.setName('name').setDescription('اسم السيرفر')))
      .addSubcommand(s => s.setName('ip').setDescription('عرض الـ IP والبورت'))
      .addSubcommand(s => s.setName('status').setDescription('حالة السيرفر (مفتوح/مغلق) والإحصائيات'))
      .addSubcommand(s => s.setName('players').setDescription('اللاعبين المتصلين الآن'))
      .addSubcommand(s => s.setName('panel').setDescription('(أدمن) لوحة حالة تتحدث تلقائياً')
        .addChannelOption(o => o.setName('channel').setDescription('الروم').addChannelTypes(ChannelType.GuildText).setRequired(true))),
    async run(i) {
      const g = db.guild(i.guildId), sub = i.options.getSubcommand();
      if (sub === 'set') {
        if (await needAdmin(i)) return;
        const edition = i.options.getString('edition') || g.mc.edition;
        g.mc.ip = i.options.getString('ip').trim();
        g.mc.edition = edition;
        g.mc.port = i.options.getInteger('port') || (edition === 'bedrock' ? 19132 : 25565);
        g.mc.name = i.options.getString('name') || g.mc.name;
        db.save();
        return ok(i, `تم الحفظ: \`${g.mc.ip}:${g.mc.port}\` (${edition})`);
      }
      if (need(i, g)) return;
      if (sub === 'ip') {
        const e = new EmbedBuilder().setColor(0x5865F2).setTitle(`⛏️ ${g.mc.name}`)
          .addFields({ name: '🌐 IP', value: `\`${g.mc.ip}\``, inline: true }, { name: '🔌 Port', value: `\`${g.mc.port}\``, inline: true }, { name: '🎮 النسخة', value: g.mc.edition === 'bedrock' ? 'Bedrock' : 'Java', inline: true });
        return send(i, { embeds: [e] });
      }
      if (sub === 'panel') {
        if (await needAdmin(i)) return;
        await i.deferReply({ flags: 64 });
        const ch = i.options.getChannel('channel');
        const d = await query(g.mc).catch(() => null);
        const m = await ch.send({ embeds: [statusEmbed(g.mc, d)] });
        g.mc.panelCh = ch.id; g.mc.panelMsg = m.id; db.save();
        return ok(i, `تم إرسال اللوحة في ${ch}، وتتحدث كل دقيقتين.`);
      }
      await i.deferReply();
      const d = await query(g.mc).catch(() => null);
      if (sub === 'status') return send(i, { embeds: [statusEmbed(g.mc, d)] });
      if (!d || !d.online) return send(i, { embeds: [emb('🔴 السيرفر مغلق حالياً.', 0xE74C3C)] });
      const list = d.players?.list?.map(p => p.name) || [];
      const e = new EmbedBuilder().setColor(0x2ECC71).setTitle(`👥 اللاعبين (${d.players?.online ?? 0}/${d.players?.max ?? '?'})`)
        .setDescription(list.length ? list.map(n => `• ${n}`).join('\n').slice(0, 3900) : 'لا توجد قائمة أسماء (أو لا يوجد لاعبين).');
      return send(i, { embeds: [e] });
    }
  }],
  ready(client) {
    setInterval(async () => {
      for (const id of client.guilds.cache.keys()) {
        const g = db.guild(id);
        if (!g.mc.panelCh || !g.mc.panelMsg || !g.mc.ip) continue;
        try {
          const ch = await client.channels.fetch(g.mc.panelCh);
          const m = await ch.messages.fetch(g.mc.panelMsg);
          const d = await query(g.mc).catch(() => null);
          await m.edit({ embeds: [statusEmbed(g.mc, d)] });
        } catch {}
      }
    }, 120000);
  }
};
