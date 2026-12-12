const { SlashCommandBuilder: S, EmbedBuilder, ActionRowBuilder: Row, ButtonBuilder: B, ButtonStyle: BS, StringSelectMenuBuilder: Menu, ModalBuilder, TextInputBuilder, TextInputStyle: TS, ChannelType, PermissionFlagsBits: P, AttachmentBuilder } = require('discord.js');
const db = require('../utils/db');
const { emb, err, ok, send, hexColor, nl, EPH } = require('../utils/helpers');

const ch = (b, n, d, r = true) => b.addChannelOption(o => o.setName(n).setDescription(d).setRequired(r).addChannelTypes(ChannelType.GuildText));
const str = (b, n, d, r = false) => b.addStringOption(o => o.setName(n).setDescription(d).setRequired(r));
const role = (b, n = 'role') => b.addRoleOption(o => o.setName(n).setDescription('الرتبة').setRequired(true));

function panelMsg(g) {
  const t = g.tickets, p = t.panel;
  const e = new EmbedBuilder().setColor(p.color).setTitle(p.title).setDescription(p.desc);
  if (p.image) e.setImage(p.image); if (p.thumb) e.setThumbnail(p.thumb); if (p.footer) e.setFooter({ text: p.footer });
  const menu = new Menu().setCustomId('tk:open').setPlaceholder(p.placeholder).addOptions(t.types.map(x => {
    const o = { label: x.label.slice(0, 100), value: x.id }; if (x.desc) o.description = x.desc.slice(0, 100); if (x.emoji) o.emoji = x.emoji; return o;
  }));
  return { embeds: [e], components: [new Row().addComponents(menu)] };
}
async function refreshPanel(guild) {
  const p = db.guild(guild.id).tickets.panel;
  if (!p.ch || !p.msg) return;
  try { const c = await guild.channels.fetch(p.ch), m = await c.messages.fetch(p.msg); await m.edit(panelMsg(db.guild(guild.id))); } catch {}
}
const isStaff = (i, t) => i.memberPermissions.has(P.ManageChannels) || i.member.roles.cache.some(r => t.staff.includes(r.id));
const ticketBtns = claimed => new Row().addComponents(
  new B().setCustomId('tk:close').setLabel('إغلاق').setEmoji('🔒').setStyle(BS.Danger),
  new B().setCustomId('tk:claim').setLabel('استلام').setEmoji('🙋').setStyle(BS.Success).setDisabled(claimed));

async function closeTicket(i, c) {
  const g = db.guild(i.guildId), t = g.tickets, rec = t.open[c.id];
  if (!rec) return err(i, 'هذه ليست تذكرة.');
  if (!(isStaff(i, t) || i.user.id === rec.user)) return err(i, 'لا تملك صلاحية الإغلاق.');
  await send(i, { content: '🔒 سيتم إغلاق التذكرة خلال 5 ثواني...' });
  try {
    let msgs = [], before;
    for (let k = 0; k < 5; k++) { const b = await c.messages.fetch({ limit: 100, before }); if (!b.size) break; msgs.push(...b.values()); before = b.last().id; }
    msgs.reverse();
    const text = msgs.map(m => `[${m.createdAt.toISOString()}] ${m.author.tag}: ${m.content}${m.attachments.size ? ' ' + [...m.attachments.values()].map(a => a.url).join(' ') : ''}`).join('\n') || 'لا رسائل';
    const lc = t.logs && i.guild.channels.cache.get(t.logs);
    if (lc) {
      const ty = t.types.find(x => x.id === rec.type);
      await lc.send({
        embeds: [new EmbedBuilder().setColor(0xE74C3C).setTitle('🔒 تذكرة مغلقة').addFields(
          { name: 'التذكرة', value: c.name, inline: true }, { name: 'صاحبها', value: `<@${rec.user}>`, inline: true },
          { name: 'القسم', value: ty?.label || '-', inline: true }, { name: 'المستلم', value: rec.claimed ? `<@${rec.claimed}>` : 'لا أحد', inline: true },
          { name: 'أغلقها', value: `<@${i.user.id}>`, inline: true }).setTimestamp()],
        files: [new AttachmentBuilder(Buffer.from(text, 'utf8'), { name: `${c.name}.txt` })]
      });
    }
  } catch (e) { console.error('transcript', e.message); }
  delete t.open[c.id]; db.save();
  setTimeout(() => c.delete().catch(() => {}), 5000);
}

const ticketCmd = new S().setName('ticket').setDescription('إعدادات نظام التذاكر').setDefaultMemberPermissions(P.ManageGuild)
  .addSubcommand(s => ch(s.setName('panel').setDescription('إرسال لوحة التذاكر'), 'channel', 'الروم'))
  .addSubcommand(s => {
    s.setName('panel-edit').setDescription('تعديل شكل لوحة التذاكر');
    for (const [n, d] of [['title', 'العنوان'], ['description', 'الوصف (استخدم \\n لسطر جديد)'], ['image', 'رابط صورة كبيرة'], ['thumbnail', 'رابط صورة صغيرة'], ['color', 'لون HEX مثل #ff0000'], ['footer', 'نص الأسفل'], ['placeholder', 'نص القائمة']]) str(s, n, d);
    return s;
  })
  .addSubcommand(s => s.setName('panel-text').setDescription('تعديل عنوان ووصف اللوحة بنافذة (للنصوص الطويلة)'))
  .addSubcommand(s => s.setName('open-text').setDescription('تعديل رسالة الترحيب داخل التذكرة'))
  .addSubcommand(s => ch(str(str(str(s.setName('type-add').setDescription('إضافة قسم تذاكر'), 'label', 'اسم القسم', true), 'description', 'وصف القسم'), 'emoji', 'إيموجي'), 'category', 'كاتيجوري هذا القسم', false))
  .addSubcommand(s => str(s.setName('type-remove').setDescription('حذف قسم'), 'label', 'اسم القسم', true))
  .addSubcommand(s => s.setName('type-list').setDescription('عرض الأقسام'))
  .addSubcommand(s => s.setName('config').setDescription('ضبط الكاتيجوري واللوج')
    .addChannelOption(o => o.setName('category').setDescription('كاتيجوري التذاكر الافتراضي').addChannelTypes(ChannelType.GuildCategory))
    .addChannelOption(o => o.setName('logs').setDescription('روم لوج التذاكر').addChannelTypes(ChannelType.GuildText)))
  .addSubcommand(s => role(s.setName('staff-add').setDescription('رتبة تشوف التذاكر (دعم)')))
  .addSubcommand(s => role(s.setName('staff-remove').setDescription('إزالة رتبة دعم')))
  .addSubcommand(s => role(s.setName('ping-add').setDescription('رتبة يمنشنها البوت عند فتح تذكرة')))
  .addSubcommand(s => role(s.setName('ping-remove').setDescription('إزالة رتبة من المنشن')))
  .addSubcommand(s => s.setName('info').setDescription('عرض الإعدادات الحالية'));

const tkCmd = new S().setName('tk').setDescription('أوامر داخل التذكرة')
  .addSubcommand(s => s.setName('add').setDescription('إضافة عضو للتذكرة').addUserOption(o => o.setName('user').setDescription('العضو').setRequired(true)))
  .addSubcommand(s => s.setName('remove').setDescription('إزالة عضو من التذكرة').addUserOption(o => o.setName('user').setDescription('العضو').setRequired(true)))
  .addSubcommand(s => s.setName('rename').setDescription('تغيير اسم التذكرة').addStringOption(o => o.setName('name').setDescription('الاسم').setRequired(true)))
  .addSubcommand(s => s.setName('close').setDescription('إغلاق التذكرة'));

const applyCmd = new S().setName('apply').setDescription('نظام التقديم على الإدارة').setDefaultMemberPermissions(P.ManageGuild)
  .addSubcommand(s => str(str(ch(s.setName('panel').setDescription('إرسال لوحة التقديم'), 'channel', 'الروم'), 'title', 'العنوان'), 'description', 'الوصف'))
  .addSubcommand(s => str(s.setName('question-add').setDescription('إضافة سؤال (الحد 5)'), 'question', 'نص السؤال', true))
  .addSubcommand(s => s.setName('question-remove').setDescription('حذف سؤال').addIntegerOption(o => o.setName('number').setDescription('رقم السؤال').setMinValue(1).setMaxValue(5).setRequired(true)))
  .addSubcommand(s => s.setName('question-list').setDescription('عرض الأسئلة'))
  .addSubcommand(s => ch(s.setName('accepted').setDescription('تحديد روم إعلان المقبولين'), 'channel', 'الروم'))
  .addSubcommand(s => ch(s.setName('config').setDescription('روم النتائج ورتبة القبول'), 'results', 'روم استقبال التقديمات').addRoleOption(o => o.setName('role').setDescription('الرتبة اللي تنعطى عند القبول')));

module.exports = {
  commands: [
    { data: ticketCmd,
      async run(i) {
        const g = db.guild(i.guildId), t = g.tickets, sub = i.options.getSubcommand();
        const list = (a, k, v) => { const n = a.includes(v) ? a.filter(x => x !== v) : a; if (k === 'add') { if (!a.includes(v)) a.push(v); } else a.splice(0, a.length, ...a.filter(x => x !== v)); db.save(); };
        if (sub === 'panel') {
          if (!t.types.length) return err(i, 'أضف قسم واحد على الأقل بـ `/ticket type-add`');
          const c = i.options.getChannel('channel');
          const m = await c.send(panelMsg(g)).catch(e => { err(i, 'فشل الإرسال: ' + e.message.slice(0, 150)); return null; });
          if (!m) return;
          t.panel.ch = c.id; t.panel.msg = m.id; db.save(); return ok(i, `تم إرسال اللوحة في ${c}`);
        }
        if (sub === 'panel-edit') {
          const p = t.panel, o = i.options;
          if (o.getString('title')) p.title = o.getString('title');
          if (o.getString('description')) p.desc = nl(o.getString('description'));
          if (o.getString('image')) p.image = o.getString('image') === 'none' ? null : o.getString('image');
          if (o.getString('thumbnail')) p.thumb = o.getString('thumbnail') === 'none' ? null : o.getString('thumbnail');
          if (o.getString('footer')) p.footer = o.getString('footer');
          if (o.getString('placeholder')) p.placeholder = o.getString('placeholder').slice(0, 100);
          if (o.getString('color')) { const c = hexColor(o.getString('color')); if (c === null) return err(i, 'اللون غير صالح.'); p.color = c; }
          db.save(); await refreshPanel(i.guild); return ok(i, 'تم التعديل (اكتب none لحذف صورة).');
        }
        if (sub === 'panel-text' || sub === 'open-text') {
          const m = new ModalBuilder().setCustomId(sub === 'panel-text' ? 'tk:m_panel' : 'tk:m_open').setTitle(sub === 'panel-text' ? 'تعديل لوحة التذاكر' : 'رسالة داخل التذكرة');
          const rows = [];
          if (sub === 'panel-text') rows.push(new Row().addComponents(new TextInputBuilder().setCustomId('title').setLabel('العنوان').setStyle(TS.Short).setValue(t.panel.title.slice(0, 256)).setMaxLength(256)));
          rows.push(new Row().addComponents(new TextInputBuilder().setCustomId('text').setLabel(sub === 'panel-text' ? 'الوصف' : 'الرسالة ({user} = منشن العضو)').setStyle(TS.Paragraph).setValue((sub === 'panel-text' ? t.panel.desc : t.openMsg).slice(0, 4000)).setMaxLength(4000)));
          return i.showModal(m.addComponents(...rows));
        }
        if (sub === 'type-add') {
          if (t.types.length >= 25) return err(i, 'الحد 25 قسم.');
          const label = i.options.getString('label'), c = i.options.getChannel('category');
          t.types.push({ id: Date.now().toString(36), label, desc: i.options.getString('description'), emoji: i.options.getString('emoji'), category: c?.id || null }); db.save();
          await refreshPanel(i.guild); return ok(i, `أضفت قسم **${label}**`);
        }
        if (sub === 'type-remove') {
          const l = i.options.getString('label'), n = t.types.length;
          t.types = t.types.filter(x => x.label !== l); db.save();
          if (t.types.length === n) return err(i, 'ما لقيت هذا القسم.');
          await refreshPanel(i.guild); return ok(i, 'تم الحذف.');
        }
        if (sub === 'type-list') return send(i, { embeds: [emb(t.types.map((x, k) => `**${k + 1}.** ${x.emoji || ''} ${x.label}${x.category ? ` → <#${x.category}>` : ''}`).join('\n') || 'لا يوجد أقسام.')], flags: EPH });
        if (sub === 'config') {
          const c = i.options.getChannel('category'), l = i.options.getChannel('logs');
          if (c) t.category = c.id; if (l) t.logs = l.id; db.save(); return ok(i, 'تم الحفظ.');
        }
        if (sub.startsWith('staff-')) { list(t.staff, sub.endsWith('add') ? 'add' : 'rm', i.options.getRole('role').id); return ok(i, 'تم.'); }
        if (sub.startsWith('ping-')) { list(t.ping, sub.endsWith('add') ? 'add' : 'rm', i.options.getRole('role').id); return ok(i, 'تم.'); }
        if (sub === 'info') return send(i, { embeds: [emb(`**الكاتيجوري:** ${t.category ? `<#${t.category}>` : '-'}\n**اللوج:** ${t.logs ? `<#${t.logs}>` : '-'}\n**رتب الدعم:** ${t.staff.map(x => `<@&${x}>`).join(' ') || '-'}\n**رتب المنشن:** ${t.ping.map(x => `<@&${x}>`).join(' ') || '-'}\n**الأقسام:** ${t.types.length}\n**تذاكر مفتوحة:** ${Object.keys(t.open).length}`)], flags: EPH });
      } },
    { data: tkCmd,
      async run(i) {
        const t = db.guild(i.guildId).tickets, c = i.channel, sub = i.options.getSubcommand(), rec = t.open[c.id];
        if (!rec) return err(i, 'استخدم هذا الأمر داخل تذكرة.');
        if (sub === 'close') return closeTicket(i, c);
        if (!isStaff(i, t)) return err(i, 'للدعم فقط.');
        if (sub === 'rename') { await c.setName(i.options.getString('name').slice(0, 90)); return ok(i, 'تم.'); }
        const u = i.options.getUser('user');
        if (sub === 'add') await c.permissionOverwrites.edit(u.id, { ViewChannel: true, SendMessages: true, ReadMessageHistory: true });
        else await c.permissionOverwrites.delete(u.id);
        return ok(i, 'تم.');
      } },
    { data: applyCmd,
      async run(i) {
        const a = db.guild(i.guildId).apply, sub = i.options.getSubcommand();
        if (sub === 'panel') {
          if (!a.questions.length || !a.results) return err(i, 'أضف أسئلة وحدد روم النتائج أولاً.');
          if (i.options.getString('title')) a.title = i.options.getString('title');
          if (i.options.getString('description')) a.desc = nl(i.options.getString('description'));
          const c = i.options.getChannel('channel');
          await c.send({ embeds: [new EmbedBuilder().setColor(0x5865F2).setTitle(a.title).setDescription(a.desc)], components: [new Row().addComponents(new B().setCustomId('ap:start').setLabel('قدّم الآن').setEmoji('📝').setStyle(BS.Primary))] });
          db.save(); return ok(i, 'تم إرسال لوحة التقديم.');
        }
        if (sub === 'question-add') { if (a.questions.length >= 5) return err(i, 'الحد 5 أسئلة.'); a.questions.push(i.options.getString('question').slice(0, 100)); db.save(); return ok(i, 'تمت الإضافة.'); }
        if (sub === 'question-remove') { const n = i.options.getInteger('number') - 1; if (!a.questions[n]) return err(i, 'رقم غير موجود.'); a.questions.splice(n, 1); db.save(); return ok(i, 'تم.'); }
        if (sub === 'question-list') return send(i, { embeds: [emb(a.questions.map((q, k) => `**${k + 1}.** ${q}`).join('\n') || 'لا أسئلة.')], flags: EPH });
        if (sub === 'accepted') { a.accepted = i.options.getChannel('channel').id; db.save(); return ok(i, `المقبولين راح يوصلون في ${i.options.getChannel('channel')}`); }
        if (sub === 'config') { a.results = i.options.getChannel('results').id; const r = i.options.getRole('role'); if (r) a.role = r.id; db.save(); return ok(i, 'تم الحفظ.'); }
      } }
  ],

  async component(i) {
    const id = i.customId || '';
    if (!id.startsWith('tk:') && !id.startsWith('ap:')) return false;
    const g = db.guild(i.guildId), t = g.tickets;

    if (id === 'tk:open') {
      const type = t.types.find(x => x.id === i.values[0]);
      i.message.edit(panelMsg(g)).catch(() => {}); // إعادة ضبط القائمة
      if (!type) return err(i, 'هذا القسم لم يعد موجوداً.'), true;
      for (const [cid, r] of Object.entries(t.open)) {
        if (!i.guild.channels.cache.has(cid)) { delete t.open[cid]; continue; }
        if (r.user === i.user.id) return err(i, `عندك تذكرة مفتوحة: <#${cid}>`), true;
      }
      await i.deferReply({ flags: EPH });
      const ow = [
        { id: i.guild.id, deny: [P.ViewChannel] },
        { id: i.user.id, allow: [P.ViewChannel, P.SendMessages, P.ReadMessageHistory, P.AttachFiles] },
        { id: i.client.user.id, allow: [P.ViewChannel, P.SendMessages, P.ManageChannels, P.ReadMessageHistory, P.EmbedLinks] },
        ...t.staff.filter(r => i.guild.roles.cache.has(r)).map(r => ({ id: r, allow: [P.ViewChannel, P.SendMessages, P.ReadMessageHistory, P.AttachFiles] }))
      ];
      const base = { name: `ticket-${String(++t.counter).padStart(4, '0')}`, type: ChannelType.GuildText, topic: `ticket:${i.user.id}`, permissionOverwrites: ow };
      let c;
      try { c = await i.guild.channels.create({ ...base, parent: type.category || t.category || undefined }); }
      catch { c = await i.guild.channels.create(base).catch(() => null); }
      if (!c) return err(i, 'فشل إنشاء التذكرة، تأكد من صلاحيات البوت (Manage Channels).'), true;
      t.open[c.id] = { user: i.user.id, type: type.id, claimed: null, at: Date.now() }; db.save();
      const pings = t.ping.map(r => `<@&${r}>`).join(' ');
      await c.send({
        content: `<@${i.user.id}> ${pings}`.trim(),
        embeds: [new EmbedBuilder().setColor(0x2ECC71).setTitle(`${type.emoji || '🎫'} ${type.label}`).setDescription(t.openMsg.replace(/{user}/g, `<@${i.user.id}>`)).setTimestamp()],
        components: [ticketBtns(false)],
        allowedMentions: { users: [i.user.id], roles: t.ping }
      });
      await send(i, { embeds: [emb(`✅ تم فتح تذكرتك: ${c}`, 0x2ECC71)] });
      return true;
    }
    if (id === 'tk:close') { await closeTicket(i, i.channel); return true; }
    if (id === 'tk:claim') {
      const rec = t.open[i.channelId];
      if (!rec) return err(i, 'ليست تذكرة.'), true;
      if (!isStaff(i, t)) return err(i, 'للدعم فقط.'), true;
      rec.claimed = i.user.id; db.save();
      await i.update({ components: [ticketBtns(true)] });
      await i.channel.send({ embeds: [emb(`🙋 ${i.user} استلم التذكرة.`, 0xF1C40F)] });
      return true;
    }
    if (id === 'tk:m_panel') {
      if (!i.memberPermissions.has(P.ManageGuild)) return err(i, 'لا تملك صلاحية.'), true;
      t.panel.title = i.fields.getTextInputValue('title'); t.panel.desc = i.fields.getTextInputValue('text'); db.save();
      await refreshPanel(i.guild); ok(i, 'تم تعديل اللوحة.'); return true;
    }
    if (id === 'tk:m_open') {
      if (!i.memberPermissions.has(P.ManageGuild)) return err(i, 'لا تملك صلاحية.'), true;
      t.openMsg = i.fields.getTextInputValue('text'); db.save(); ok(i, 'تم الحفظ.'); return true;
    }

    // ===== التقديم =====
    const a = g.apply;
    if (id === 'ap:start') {
      if (!a.questions.length) return err(i, 'التقديم غير جاهز.'), true;
      const m = new ModalBuilder().setCustomId('ap:modal').setTitle('التقديم على الإدارة');
      a.questions.forEach((q, k) => m.addComponents(new Row().addComponents(new TextInputBuilder().setCustomId('q' + k).setLabel(q.slice(0, 45)).setPlaceholder(q.slice(0, 100)).setStyle(TS.Paragraph).setRequired(true).setMaxLength(1000))));
      await i.showModal(m); return true;
    }
    if (id === 'ap:modal') {
      const rc = a.results && i.guild.channels.cache.get(a.results);
      if (!rc) return err(i, 'روم النتائج غير موجود.'), true;
      const e = new EmbedBuilder().setColor(0xF1C40F).setTitle('📝 تقديم جديد').setAuthor({ name: i.user.tag, iconURL: i.user.displayAvatarURL() }).setDescription(`المتقدم: ${i.user}`).setTimestamp();
      a.questions.forEach((q, k) => e.addFields({ name: `${k + 1}. ${q}`.slice(0, 256), value: (i.fields.getTextInputValue('q' + k) || '-').slice(0, 1024) }));
      await rc.send({ embeds: [e], components: [new Row().addComponents(new B().setCustomId('ap:acc:' + i.user.id).setLabel('قبول').setStyle(BS.Success), new B().setCustomId('ap:rej:' + i.user.id).setLabel('رفض').setStyle(BS.Danger))] });
      ok(i, 'تم إرسال تقديمك، بنرد عليك قريباً.'); return true;
    }
    if (id.startsWith('ap:acc:') || id.startsWith('ap:rej:')) {
      if (!i.memberPermissions.has(P.ManageGuild)) return err(i, 'لا تملك صلاحية.'), true;
      const acc = id.startsWith('ap:acc:'), uid = id.split(':')[2];
      const m = await i.guild.members.fetch(uid).catch(() => null);
      if (acc && a.role && m) await m.roles.add(a.role).catch(() => {});
      if (acc) {
        const ac = a.accepted && i.guild.channels.cache.get(a.accepted);
        if (ac) ac.send({ content: `<@${uid}>`, embeds: [new EmbedBuilder().setColor(0x2ECC71).setTitle('🎉 تم قبول تقديم جديد').setDescription(`مبروك <@${uid}> تم قبولك في الإدارة!\nبواسطة: ${i.user}`).setTimestamp()] }).catch(() => {});
      }
      m?.send(acc ? `🎉 تم قبول تقديمك في **${i.guild.name}**!` : `❌ للأسف تم رفض تقديمك في **${i.guild.name}**.`).catch(() => {});
      const e = EmbedBuilder.from(i.message.embeds[0]).setColor(acc ? 0x2ECC71 : 0xE74C3C).setFooter({ text: `${acc ? 'مقبول' : 'مرفوض'} بواسطة ${i.user.tag}` });
      await i.update({ embeds: [e], components: [] }); return true;
    }
    return false;
  }
};
