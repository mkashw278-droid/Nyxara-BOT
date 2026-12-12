const { SlashCommandBuilder: S, EmbedBuilder, ActionRowBuilder: Row, StringSelectMenuBuilder: Menu, PermissionFlagsBits: P } = require('discord.js');
const db = require('../utils/db');
const { emb, err, ok, send, fmt, rnd, EPH } = require('../utils/helpers');

const COIN = '🪙';
const U = (gid, uid) => db.guild(gid).users[uid] ??= { bal: 0, bank: 0, daily: 0, work: 0 };
function add(gid, uid, n) { const u = U(gid, uid); u.bal += n; db.save(); return u.bal; }
const left = ms => { const m = Math.ceil(ms / 60000); return m >= 60 ? `${Math.floor(m / 60)}س ${m % 60}د` : `${m} دقيقة`; };

const opt = (b, n, d, r) => b.addUserOption(o => o.setName(n).setDescription(d).setRequired(!!r));
module.exports = {
  U, add, COIN,
  commands: [
    { scope: 'general', data: new S().setName('balance').setDescription('رصيدك في المحفظة والبنك').addUserOption(o => o.setName('user').setDescription('عضو')),
      async run(i) {
        const u = i.options.getUser('user') || i.user, d = U(i.guildId, u.id);
        send(i, { embeds: [new EmbedBuilder().setColor(0xF1C40F).setTitle(`🏦 حساب ${u.username}`).addFields({ name: '👛 المحفظة', value: `${fmt(d.bal)} ${COIN}`, inline: true }, { name: '🏦 البنك', value: `${fmt(d.bank)} ${COIN}`, inline: true }, { name: '💰 المجموع', value: `${fmt(d.bal + d.bank)} ${COIN}`, inline: true })] });
      } },
    { scope: 'general', data: new S().setName('daily').setDescription('استلم راتبك اليومي'),
      async run(i) {
        const d = U(i.guildId, i.user.id), wait = 864e5 - (Date.now() - d.daily);
        if (wait > 0) return err(i, `ارجع بعد ${left(wait)}`);
        const n = rnd(800, 1500); d.bal += n; d.daily = Date.now(); db.save();
        send(i, { embeds: [emb(`🎁 استلمت **${fmt(n)}** ${COIN}\nرصيدك: **${fmt(d.bal)}** ${COIN}`, 0x2ECC71)] });
      } },
    { scope: 'general', data: new S().setName('work').setDescription('اشتغل واكسب فلوس (كل 30 دقيقة)'),
      async run(i) {
        const d = U(i.guildId, i.user.id), wait = 18e5 - (Date.now() - d.work);
        if (wait > 0) return err(i, `تعبان! ارتاح ${left(wait)}`);
        const jobs = ['حفرت في المنجم ⛏️', 'زرعت قمح 🌾', 'اصطدت سمك 🎣', 'بنيت بيت 🏠', 'قتلت زومبي 🧟'];
        const n = rnd(150, 500); d.bal += n; d.work = Date.now(); db.save();
        send(i, { embeds: [emb(`${jobs[rnd(0, jobs.length - 1)]}\nكسبت **${fmt(n)}** ${COIN}`, 0x2ECC71)] });
      } },
    { scope: 'general', data: new S().setName('transfer').setDescription('حوّل فلوس لعضو').addUserOption(o => o.setName('user').setDescription('العضو').setRequired(true)).addIntegerOption(o => o.setName('amount').setDescription('المبلغ').setMinValue(1).setRequired(true)),
      async run(i) {
        const t = i.options.getUser('user'), n = i.options.getInteger('amount');
        if (t.bot || t.id === i.user.id) return err(i, 'عضو غير صالح.');
        const a = U(i.guildId, i.user.id);
        if (a.bal < n) return err(i, 'رصيدك غير كافي.');
        a.bal -= n; U(i.guildId, t.id).bal += n; db.save();
        send(i, { embeds: [emb(`💸 حوّلت **${fmt(n)}** ${COIN} إلى ${t}`, 0x2ECC71)] });
      } },
    { scope: 'general', data: new S().setName('deposit').setDescription('أودع فلوس في البنك').addStringOption(o => o.setName('amount').setDescription('رقم أو all').setRequired(true)),
      async run(i) {
        const d = U(i.guildId, i.user.id), s = i.options.getString('amount'), n = s.toLowerCase() === 'all' ? d.bal : parseInt(s);
        if (!n || n < 1 || n > d.bal) return err(i, 'مبلغ غير صالح.');
        d.bal -= n; d.bank += n; db.save(); send(i, { embeds: [emb(`🏦 أودعت **${fmt(n)}** ${COIN}`, 0x2ECC71)] });
      } },
    { scope: 'general', data: new S().setName('withdraw').setDescription('اسحب فلوس من البنك').addStringOption(o => o.setName('amount').setDescription('رقم أو all').setRequired(true)),
      async run(i) {
        const d = U(i.guildId, i.user.id), s = i.options.getString('amount'), n = s.toLowerCase() === 'all' ? d.bank : parseInt(s);
        if (!n || n < 1 || n > d.bank) return err(i, 'مبلغ غير صالح.');
        d.bank -= n; d.bal += n; db.save(); send(i, { embeds: [emb(`👛 سحبت **${fmt(n)}** ${COIN}`, 0x2ECC71)] });
      } },
    { scope: 'general', data: new S().setName('top').setDescription('أغنى الأعضاء'),
      async run(i) {
        const all = Object.entries(db.guild(i.guildId).users).map(([id, u]) => [id, u.bal + u.bank]).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, 10);
        send(i, { embeds: [emb(all.length ? all.map(([id, n], k) => `**${k + 1}.** <@${id}> — ${fmt(n)} ${COIN}`).join('\n') : 'لا أحد عنده فلوس بعد.', 0xF1C40F).setTitle('🏆 المتصدرين')] });
      } },
    { scope: 'general', data: new S().setName('shop').setDescription('متجر الرتب المدفوعة'),
      async run(i) {
        const g = db.guild(i.guildId);
        if (!g.shop.length) return err(i, 'المتجر فاضي.');
        const e = new EmbedBuilder().setColor(0xF1C40F).setTitle('🛒 متجر الرتب').setDescription(g.shop.map(x => `**${x.name}** — <@&${x.role}>\n💰 ${fmt(x.price)} ${COIN}`).join('\n\n')).setFooter({ text: 'اختر الرتبة من القائمة للشراء' });
        const m = new Menu().setCustomId('shop:buy').setPlaceholder('اختر رتبة لشرائها').addOptions(g.shop.map(x => ({ label: x.name.slice(0, 100), description: `${fmt(x.price)} عملة`, value: x.id })));
        send(i, { embeds: [e], components: [new Row().addComponents(m)] });
      } },
    { data: new S().setName('shop-add').setDescription('إضافة رتبة للمتجر (VIP, MVP, Booster ...)').setDefaultMemberPermissions(P.Administrator)
        .addStringOption(o => o.setName('name').setDescription('اسم العرض مثل VIP+').setRequired(true))
        .addRoleOption(o => o.setName('role').setDescription('الرتبة').setRequired(true))
        .addIntegerOption(o => o.setName('price').setDescription('السعر').setMinValue(1).setRequired(true)),
      async run(i) {
        const g = db.guild(i.guildId);
        if (g.shop.length >= 25) return err(i, 'الحد الأقصى 25 رتبة.');
        const name = i.options.getString('name'), role = i.options.getRole('role');
        g.shop = g.shop.filter(x => x.role !== role.id);
        g.shop.push({ id: Date.now().toString(36), name, role: role.id, price: i.options.getInteger('price') }); db.save();
        ok(i, `أضفت **${name}** للمتجر. تأكد أن رتبة البوت أعلى من ${role}.`);
      } },
    { data: new S().setName('shop-remove').setDescription('حذف رتبة من المتجر').setDefaultMemberPermissions(P.Administrator).addRoleOption(o => o.setName('role').setDescription('الرتبة').setRequired(true)),
      async run(i) {
        const g = db.guild(i.guildId), r = i.options.getRole('role'), n = g.shop.length;
        g.shop = g.shop.filter(x => x.role !== r.id); db.save();
        g.shop.length < n ? ok(i, 'تم الحذف.') : err(i, 'الرتبة ليست في المتجر.');
      } },
    { data: new S().setName('money').setDescription('إدارة فلوس الأعضاء').setDefaultMemberPermissions(P.Administrator)
        .addSubcommand(s => opt(s, 'user', 'العضو', true).setName('add').setDescription('إعطاء فلوس').addIntegerOption(o => o.setName('amount').setDescription('المبلغ').setMinValue(1).setRequired(true)))
        .addSubcommand(s => opt(s, 'user', 'العضو', true).setName('remove').setDescription('سحب فلوس').addIntegerOption(o => o.setName('amount').setDescription('المبلغ').setMinValue(1).setRequired(true))),
      async run(i) {
        const u = i.options.getUser('user'), n = i.options.getInteger('amount'), sub = i.options.getSubcommand();
        const d = U(i.guildId, u.id); d.bal = Math.max(0, d.bal + (sub === 'add' ? n : -n)); db.save();
        ok(i, `رصيد ${u} الآن: ${fmt(d.bal)} ${COIN}`);
      } }
  ],
  async component(i) {
    if (i.customId !== 'shop:buy') return false;
    const g = db.guild(i.guildId), item = g.shop.find(x => x.id === i.values[0]);
    const reset = () => i.message.edit({ components: i.message.components }).catch(() => {});
    if (!item) return err(i, 'الرتبة غير موجودة.'), true;
    const role = i.guild.roles.cache.get(item.role), u = U(i.guildId, i.user.id);
    if (!role) return err(i, 'الرتبة محذوفة من السيرفر.'), true;
    if (i.member.roles.cache.has(role.id)) return err(i, 'تملك هذه الرتبة مسبقاً.'), true;
    if (u.bal < item.price) return err(i, `تحتاج ${fmt(item.price)} ${COIN} وعندك ${fmt(u.bal)} في المحفظة.`), true;
    if (!role.editable) return err(i, 'لا أستطيع إعطاء هذه الرتبة، ارفع رتبة البوت فوقها.'), true;
    await i.member.roles.add(role);
    u.bal -= item.price; db.save();
    await send(i, { embeds: [emb(`🎉 اشتريت **${item.name}** بـ ${fmt(item.price)} ${COIN}`, 0x2ECC71)], flags: EPH });
    return true;
  }
};
