const { SlashCommandBuilder: S, EmbedBuilder, ActionRowBuilder: Row, ButtonBuilder: B, ButtonStyle: BS, ModalBuilder, TextInputBuilder, TextInputStyle: TS, ChannelType, PermissionFlagsBits: P, Events } = require('discord.js');
const db = require('../utils/db');
const { emb, err, ok, send, hexColor, nl, parseDuration, EPH } = require('../utils/helpers');

const TXT = [ChannelType.GuildText, ChannelType.GuildAnnouncement];
const logCh = (guild, type) => { const l = db.guild(guild.id).logs, id = l.types[type] || l.all; return id ? guild.channels.cache.get(id) : null; };
const L = (guild, type, e) => { const c = logCh(guild, type); if (c) c.send({ embeds: [e.setTimestamp()] }).catch(() => {}); };
const LE = (t, c, d) => new EmbedBuilder().setTitle(t).setColor(c).setDescription(d.slice(0, 4000));

function pollEmbed(p, ended) {
  const votes = Object.values(p.votes), total = votes.length;
  const body = p.opts.map((o, k) => {
    const n = votes.filter(v => v === k).length, pc = total ? Math.round(n / total * 100) : 0, f = Math.round(pc / 10);
    return `**${k + 1}. ${o}**\n${'█'.repeat(f)}${'░'.repeat(10 - f)} ${pc}% (${n})`;
  }).join('\n\n');
  return new EmbedBuilder().setColor(ended ? 0x95A5A6 : 0x3498DB).setTitle(`📊 ${p.q}`)
    .setDescription(`${body}\n\n${ended ? '🔒 **انتهى التصويت**' : `⏰ ينتهي <t:${Math.floor(p.end / 1000)}:R>`}\n👥 المصوتين: **${total}**`);
}
const pollRow = (p, dis) => new Row().addComponents(p.opts.map((o, k) => new B().setCustomId('pl:' + k).setLabel(`${k + 1}. ${o}`.slice(0, 80)).setStyle(BS.Secondary).setDisabled(dis)));
async function endPoll(client, gid, mid) {
  const p = db.guild(gid).polls[mid]; if (!p || p.ended) return; p.ended = true; db.save();
  try { const c = await client.channels.fetch(p.ch), m = await c.messages.fetch(mid); await m.edit({ embeds: [pollEmbed(p, true)], components: [pollRow(p, true)] }); } catch {}
}

const LOGTYPES = [{ name: 'الرسائل (حذف/تعديل)', value: 'messages' }, { name: 'الأعضاء (دخول/خروج)', value: 'members' }, { name: 'العقوبات (باند/فك)', value: 'moderation' }, { name: 'الصوت', value: 'voice' }, { name: 'الرومات', value: 'channels' }];
const adm = P.Administrator;

module.exports = {
  commands: [
    { data: new S().setName('welcome').setDescription('نظام الترحيب').setDefaultMemberPermissions(P.ManageGuild)
        .addSubcommand(s => s.setName('set').setDescription('تفعيل الترحيب وتحديد الروم')
          .addChannelOption(o => o.setName('channel').setDescription('روم الترحيب').addChannelTypes(...TXT).setRequired(true))
          .addStringOption(o => o.setName('message').setDescription('الرسالة: {user} {name} {server} {count} (\\n سطر جديد)'))
          .addStringOption(o => o.setName('image').setDescription('رابط صورة')))
        .addSubcommand(s => s.setName('off').setDescription('إيقاف الترحيب'))
        .addSubcommand(s => s.setName('test').setDescription('تجربة الترحيب')),
      async run(i) {
        const g = db.guild(i.guildId), w = g.welcome, sub = i.options.getSubcommand();
        if (sub === 'set') {
          w.on = true; w.channel = i.options.getChannel('channel').id;
          if (i.options.getString('message')) w.message = nl(i.options.getString('message'));
          if (i.options.getString('image')) w.image = i.options.getString('image');
          db.save(); return ok(i, 'تم تفعيل الترحيب.');
        }
        if (sub === 'off') { w.on = false; db.save(); return ok(i, 'تم الإيقاف.'); }
        await sendWelcome(i.member); ok(i, 'تم الإرسال.');
      } },
    { data: new S().setName('autorole').setDescription('رتبة تلقائية للعضو الجديد').setDefaultMemberPermissions(P.ManageRoles)
        .addRoleOption(o => o.setName('role').setDescription('الرتبة (اتركها فاضية للإلغاء)')),
      async run(i) {
        const r = i.options.getRole('role'), g = db.guild(i.guildId);
        if (!r) { g.autorole = null; db.save(); return ok(i, 'تم إلغاء الرتبة التلقائية.'); }
        if (!r.editable) return err(i, 'رتبة البوت لازم تكون أعلى من هذه الرتبة.');
        g.autorole = r.id; db.save(); ok(i, `الرتبة التلقائية: ${r}`);
      } },
    { data: new S().setName('shortcut').setDescription('اختصارات (كلمة → رد)').setDefaultMemberPermissions(P.ManageGuild)
        .addSubcommand(s => s.setName('add').setDescription('إضافة اختصار').addStringOption(o => o.setName('word').setDescription('الكلمة اللي يكتبها العضو').setRequired(true)).addStringOption(o => o.setName('reply').setDescription('الرد (\\n سطر جديد)').setRequired(true)))
        .addSubcommand(s => s.setName('remove').setDescription('حذف اختصار').addStringOption(o => o.setName('word').setDescription('الكلمة').setRequired(true)))
        .addSubcommand(s => s.setName('list').setDescription('عرض الاختصارات')),
      async run(i) {
        const g = db.guild(i.guildId), sub = i.options.getSubcommand(), w = (i.options.getString('word') || '').toLowerCase().trim();
        if (sub === 'add') { g.shortcuts[w] = nl(i.options.getString('reply')); db.save(); return ok(i, `إذا أحد كتب **${w}** البوت يرد.`); }
        if (sub === 'remove') { delete g.shortcuts[w]; db.save(); return ok(i, 'تم.'); }
        send(i, { embeds: [emb(Object.entries(g.shortcuts).map(([k, v]) => `**${k}** ← ${v.slice(0, 60)}`).join('\n') || 'لا يوجد اختصارات.')], flags: EPH });
      } },
    { scope: 'general', data: new S().setName('afk').setDescription('تفعيل وضع AFK').addStringOption(o => o.setName('reason').setDescription('السبب')),
      async run(i) {
        db.guild(i.guildId).afk[i.user.id] = { reason: i.options.getString('reason') || 'بدون سبب', at: Date.now() }; db.save();
        send(i, { embeds: [emb(`😴 ${i.user} صار AFK: ${i.options.getString('reason') || 'بدون سبب'}`, 0x95A5A6)] });
      } },
    { data: new S().setName('log').setDescription('تحديد رومات اللوقات').setDefaultMemberPermissions(P.ManageGuild)
        .addSubcommand(s => s.setName('all').setDescription('كل اللوقات في روم واحد').addChannelOption(o => o.setName('channel').setDescription('الروم').addChannelTypes(...TXT).setRequired(true)))
        .addSubcommand(s => s.setName('set').setDescription('روم مخصص لنوع لوق').addStringOption(o => o.setName('type').setDescription('النوع').setRequired(true).addChoices(...LOGTYPES)).addChannelOption(o => o.setName('channel').setDescription('الروم').addChannelTypes(...TXT).setRequired(true)))
        .addSubcommand(s => s.setName('off').setDescription('إيقاف كل اللوقات')),
      async run(i) {
        const l = db.guild(i.guildId).logs, sub = i.options.getSubcommand();
        if (sub === 'all') l.all = i.options.getChannel('channel').id;
        else if (sub === 'set') l.types[i.options.getString('type')] = i.options.getChannel('channel').id;
        else { l.all = null; l.types = {}; }
        db.save(); ok(i, 'تم الحفظ.');
      } },
    { data: new S().setName('channels').setDescription('تحديد الرومات اللي تشتغل فيها الأوامر').setDefaultMemberPermissions(adm)
        .addSubcommand(s => s.setName('add').setDescription('إضافة روم').addStringOption(o => o.setName('type').setDescription('نوع الأوامر').setRequired(true).addChoices({ name: 'أوامر الأعضاء (فلوس، ماين، AFK)', value: 'general' }, { name: 'الألعاب', value: 'games' })).addChannelOption(o => o.setName('channel').setDescription('الروم').addChannelTypes(...TXT).setRequired(true)))
        .addSubcommand(s => s.setName('remove').setDescription('إزالة روم').addStringOption(o => o.setName('type').setDescription('النوع').setRequired(true).addChoices({ name: 'أوامر الأعضاء', value: 'general' }, { name: 'الألعاب', value: 'games' })).addChannelOption(o => o.setName('channel').setDescription('الروم').addChannelTypes(...TXT).setRequired(true)))
        .addSubcommand(s => s.setName('clear').setDescription('السماح في كل الرومات').addStringOption(o => o.setName('type').setDescription('النوع').setRequired(true).addChoices({ name: 'أوامر الأعضاء', value: 'general' }, { name: 'الألعاب', value: 'games' })))
        .addSubcommand(s => s.setName('list').setDescription('عرض الإعدادات')),
      async run(i) {
        const g = db.guild(i.guildId), sub = i.options.getSubcommand(), t = i.options.getString('type'), c = i.options.getChannel('channel');
        if (sub === 'add') { if (!g.channels[t].includes(c.id)) g.channels[t].push(c.id); }
        else if (sub === 'remove') g.channels[t] = g.channels[t].filter(x => x !== c.id);
        else if (sub === 'clear') g.channels[t] = [];
        else return send(i, { embeds: [emb(`**أوامر الأعضاء:** ${g.channels.general.map(x => `<#${x}>`).join(' ') || 'كل الرومات'}\n**الألعاب:** ${g.channels.games.map(x => `<#${x}>`).join(' ') || 'كل الرومات'}`)], flags: EPH });
        db.save(); ok(i, 'تم الحفظ.');
      } },
    { data: new S().setName('role').setDescription('إعطاء/سحب رتبة').setDefaultMemberPermissions(P.ManageRoles)
        .addSubcommand(s => s.setName('add').setDescription('إعطاء رتبة').addUserOption(o => o.setName('user').setDescription('العضو').setRequired(true)).addRoleOption(o => o.setName('role').setDescription('الرتبة').setRequired(true)))
        .addSubcommand(s => s.setName('remove').setDescription('سحب رتبة').addUserOption(o => o.setName('user').setDescription('العضو').setRequired(true)).addRoleOption(o => o.setName('role').setDescription('الرتبة').setRequired(true))),
      async run(i) {
        const m = await i.guild.members.fetch(i.options.getUser('user').id).catch(() => null), r = i.options.getRole('role');
        if (!m) return err(i, 'العضو غير موجود.');
        if (!r.editable || (i.user.id !== i.guild.ownerId && r.position >= i.member.roles.highest.position)) return err(i, 'ما أقدر (ترتيب الرتب).');
        i.options.getSubcommand() === 'add' ? await m.roles.add(r) : await m.roles.remove(r); ok(i, 'تم.');
      } },
    { data: new S().setName('say').setDescription('البوت يرسل رسالة تكتبها').setDefaultMemberPermissions(P.ManageMessages)
        .addStringOption(o => o.setName('message').setDescription('الرسالة (\\n سطر جديد)').setRequired(true))
        .addChannelOption(o => o.setName('channel').setDescription('الروم').addChannelTypes(...TXT))
        .addBooleanOption(o => o.setName('embed').setDescription('إرسالها كـ Embed'))
        .addStringOption(o => o.setName('color').setDescription('لون HEX')).addStringOption(o => o.setName('image').setDescription('رابط صورة')),
      async run(i) {
        const c = i.options.getChannel('channel') || i.channel, t = nl(i.options.getString('message'));
        if (i.options.getBoolean('embed') || i.options.getString('image')) {
          const e = new EmbedBuilder().setColor(hexColor(i.options.getString('color')) ?? 0x5865F2).setDescription(t);
          if (i.options.getString('image')) e.setImage(i.options.getString('image'));
          await c.send({ embeds: [e] });
        } else await c.send({ content: t, allowedMentions: { parse: ['users', 'roles'] } });
        ok(i, 'تم الإرسال.');
      } },
    { data: new S().setName('rules').setDescription('القوانين').setDefaultMemberPermissions(P.ManageGuild)
        .addSubcommand(s => s.setName('set').setDescription('كتابة/تعديل القوانين (نافذة)'))
        .addSubcommand(s => s.setName('send').setDescription('إرسال القوانين لروم').addChannelOption(o => o.setName('channel').setDescription('الروم').addChannelTypes(...TXT).setRequired(true)).addStringOption(o => o.setName('title').setDescription('العنوان')).addStringOption(o => o.setName('image').setDescription('رابط صورة')).addStringOption(o => o.setName('color').setDescription('لون HEX'))),
      async run(i) {
        const g = db.guild(i.guildId);
        if (i.options.getSubcommand() === 'set') return i.showModal(new ModalBuilder().setCustomId('sv:rules').setTitle('القوانين').addComponents(new Row().addComponents(new TextInputBuilder().setCustomId('t').setLabel('نص القوانين').setStyle(TS.Paragraph).setValue(g.rules.slice(0, 4000)).setMaxLength(4000).setRequired(true))));
        if (!g.rules) return err(i, 'اكتب القوانين أولاً بـ `/rules set`');
        const e = new EmbedBuilder().setColor(hexColor(i.options.getString('color')) ?? 0xE74C3C).setTitle(i.options.getString('title') || '📜 القوانين').setDescription(g.rules);
        if (i.options.getString('image')) e.setImage(i.options.getString('image'));
        await i.options.getChannel('channel').send({ embeds: [e] }); ok(i, 'تم الإرسال.');
      } },
    { data: new S().setName('poll').setDescription('تصويت').setDefaultMemberPermissions(P.ManageMessages)
        .addStringOption(o => o.setName('question').setDescription('السؤال').setRequired(true))
        .addStringOption(o => o.setName('options').setDescription('الخيارات مفصولة بـ | مثل: نعم | لا | ممكن').setRequired(true))
        .addStringOption(o => o.setName('duration').setDescription('المدة مثل 1h (الافتراضي ساعة)'))
        .addChannelOption(o => o.setName('channel').setDescription('الروم').addChannelTypes(...TXT)),
      async run(i) {
        const opts = i.options.getString('options').split('|').map(x => x.trim()).filter(Boolean).slice(0, 5);
        if (opts.length < 2) return err(i, 'لازم خيارين على الأقل (افصل بـ |).');
        const ms = parseDuration(i.options.getString('duration')) || 36e5, c = i.options.getChannel('channel') || i.channel;
        const p = { ch: c.id, q: i.options.getString('question'), opts, votes: {}, end: Date.now() + ms, ended: false };
        const m = await c.send({ embeds: [pollEmbed(p)], components: [pollRow(p)] });
        db.guild(i.guildId).polls[m.id] = p; db.save(); ok(i, 'تم إنشاء التصويت.');
      } },
    { data: new S().setName('help').setDescription('قائمة الأوامر'),
      async run(i) {
        send(i, { embeds: [new EmbedBuilder().setColor(0x5865F2).setTitle('📖 أوامر البوت').addFields(
          { name: '⛏️ ماين كرافت', value: '`/mc ip` `/mc status` `/mc players` — (أدمن) `/mc set` `/mc panel`' },
          { name: '💰 الاقتصاد', value: '`/balance` `/daily` `/work` `/transfer` `/deposit` `/withdraw` `/top` `/shop`' },
          { name: '🎮 الألعاب (17 لعبة)', value: '`/games`' },
          { name: '🎫 التذاكر والتقديم', value: '`/ticket` `/tk` `/apply`' },
          { name: '🎵 الصوت', value: '`/join` `/leave` `/play` `/quran` `/stop` `/pause` `/resume` `/skip`' },
          { name: '🛡️ الإدارة', value: '`/ban` `/kick` `/timeout` `/warn` `/clear` `/nuke` `/lock` `/unlock` `/slowmode` `/role`' },
          { name: '⚙️ الإعدادات', value: '`/welcome` `/autorole` `/shortcut` `/log` `/channels` `/rules` `/say` `/poll` `/giveaway` `/shop-add` `/money`' },
          { name: '😴 أخرى', value: '`/afk`' })], flags: EPH });
      } }
  ],

  async component(i) {
    const id = i.customId || '';
    if (id === 'sv:rules') {
      if (!i.memberPermissions.has(P.ManageGuild)) return err(i, 'لا تملك صلاحية.'), true;
      db.guild(i.guildId).rules = i.fields.getTextInputValue('t'); db.save(); ok(i, 'تم حفظ القوانين. أرسلها بـ `/rules send`'); return true;
    }
    if (id.startsWith('pl:')) {
      const p = db.guild(i.guildId).polls[i.message.id];
      if (!p || p.ended) return err(i, 'انتهى التصويت.'), true;
      p.votes[i.user.id] = +id.slice(3); db.save();
      await i.update({ embeds: [pollEmbed(p)] }); return true;
    }
    return false;
  },

  ready(client) {
    setInterval(() => {
      for (const gid of client.guilds.cache.keys())
        for (const [mid, p] of Object.entries(db.guild(gid).polls)) if (!p.ended && p.end <= Date.now()) endPoll(client, gid, mid);
    }, 15000);
  },

  init(client) {
    client.on(Events.GuildMemberAdd, async m => {
      const g = db.guild(m.guild.id);
      if (g.autorole) { const r = m.guild.roles.cache.get(g.autorole); if (r?.editable) m.roles.add(r).catch(() => {}); }
      sendWelcome(m);
      L(m.guild, 'members', LE('📥 عضو دخل', 0x2ECC71, `${m} (${m.user.tag})\nأنشأ حسابه <t:${Math.floor(m.user.createdTimestamp / 1000)}:R>`));
    });
    client.on(Events.GuildMemberRemove, m => L(m.guild, 'members', LE('📤 عضو خرج', 0xE67E22, `${m.user?.tag || m.id}`)));
    client.on(Events.GuildBanAdd, b => L(b.guild, 'moderation', LE('🔨 باند', 0xE74C3C, `${b.user.tag}\nالسبب: ${b.reason || '-'}`)));
    client.on(Events.GuildBanRemove, b => L(b.guild, 'moderation', LE('♻️ فك باند', 0x2ECC71, `${b.user.tag}`)));
    client.on(Events.ChannelCreate, c => c.guild && L(c.guild, 'channels', LE('➕ روم جديد', 0x2ECC71, `${c} (${c.name})`)));
    client.on(Events.ChannelDelete, c => c.guild && L(c.guild, 'channels', LE('➖ روم انحذف', 0xE74C3C, `#${c.name}`)));
    client.on(Events.MessageDelete, m => {
      if (!m.guild || m.author?.bot) return;
      L(m.guild, 'messages', LE('🗑️ رسالة محذوفة', 0xE74C3C, `**الكاتب:** ${m.author || 'غير معروف'}\n**الروم:** ${m.channel}\n**المحتوى:** ${m.content || '(غير متاح)'}`));
    });
    client.on(Events.MessageUpdate, (a, b) => {
      if (!b.guild || b.author?.bot || a.content === b.content || !a.content) return;
      L(b.guild, 'messages', LE('✏️ رسالة معدّلة', 0xF1C40F, `**الكاتب:** ${b.author}\n**الروم:** ${b.channel}\n**قبل:** ${a.content.slice(0, 900)}\n**بعد:** ${(b.content || '').slice(0, 900)}\n[الرابط](${b.url})`));
    });
    client.on(Events.VoiceStateUpdate, (a, b) => {
      if (a.channelId === b.channelId || !b.member || b.member.user.bot) return;
      const t = !a.channelId ? `🔊 دخل ${b.channel}` : !b.channelId ? `🔇 خرج من ${a.channel}` : `🔁 انتقل من ${a.channel} إلى ${b.channel}`;
      L(b.guild, 'voice', LE('🎙️ صوت', 0x3498DB, `${b.member}\n${t}`));
    });
    client.on(Events.MessageCreate, async m => {
      if (m.author.bot || !m.guild) return;
      const g = db.guild(m.guild.id);
      if (g.afk[m.author.id]) {
        delete g.afk[m.author.id]; db.save();
        m.reply({ content: '👋 رجعت! تم إلغاء الـ AFK.', allowedMentions: { repliedUser: false } }).then(x => setTimeout(() => x.delete().catch(() => {}), 5000)).catch(() => {});
      }
      for (const u of m.mentions.users.values()) {
        const a = g.afk[u.id]; if (a) m.reply({ content: `😴 **${u.username}** غير متواجد (AFK): ${a.reason} — <t:${Math.floor(a.at / 1000)}:R>`, allowedMentions: { repliedUser: false } }).catch(() => {});
      }
      const sc = g.shortcuts[m.content.trim().toLowerCase()];
      if (sc) m.reply({ content: sc.replace(/{user}/g, `<@${m.author.id}>`), allowedMentions: { repliedUser: false } }).catch(() => {});
    });
  }
};

async function sendWelcome(m) {
  const w = db.guild(m.guild.id).welcome;
  if (!w.on || !w.channel) return;
  const c = m.guild.channels.cache.get(w.channel); if (!c) return;
  const t = w.message.replace(/{user}/g, `<@${m.id}>`).replace(/{name}/g, m.user.username).replace(/{server}/g, m.guild.name).replace(/{count}/g, m.guild.memberCount);
  const e = new EmbedBuilder().setColor(0x5865F2).setDescription(t).setThumbnail(m.user.displayAvatarURL()).setTimestamp();
  if (w.image) e.setImage(w.image);
  c.send({ content: `<@${m.id}>`, embeds: [e] }).catch(() => {});
}
