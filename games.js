const { SlashCommandBuilder: S, ActionRowBuilder: Row, ButtonBuilder: B, ButtonStyle: BS, ComponentType: CT } = require('discord.js');
const eco = require('./economy');
const { emb, err, send, fmt, rnd, pick } = require('../utils/helpers');

const playing = new Set();
const norm = s => String(s).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).trim();

// يعرض أزرار وينتظر ضغطة اللاعب (30 ثانية)
async function ask(i, e, opts) {
  const row = new Row().addComponents(opts.map(o => new B().setCustomId('g:' + o[0]).setLabel(String(o[1])).setStyle(BS.Primary)));
  const msg = await i.editReply({ embeds: [e], components: [row] });
  try {
    const b = await msg.awaitMessageComponent({ componentType: CT.Button, time: 30000, filter: x => x.user.id === i.user.id && x.customId.startsWith('g:') });
    await b.deferUpdate();
    return b.customId.slice(2);
  } catch { return null; }
}
const TO = { mult: 0, text: '⏰ انتهى الوقت، حسبناها خسارة.' };
const E = (t, d) => emb(d).setTitle(t);
const RED = [1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36];
const CARD = n => ({ 1: 'A', 11: 'J', 12: 'Q', 13: 'K' }[n] || String(n));

const games = {
  coinflip: { name: '🪙 عملة (صورة/كتابة) x1.95', async run(i, bet) {
    const c = await ask(i, E('🪙 اختر', 'صورة أو كتابة؟'), [['h', '🗿 صورة'], ['t', '✍️ كتابة']]); if (!c) return TO;
    const r = Math.random() < 0.5 ? 'h' : 't';
    return { mult: c === r ? 1.95 : 0, text: `طلعت: **${r === 'h' ? 'صورة 🗿' : 'كتابة ✍️'}**` };
  } },
  dice: { name: '🎲 نرد ضد البوت x1.95', async run(i, bet) {
    const a = rnd(1, 6), b = rnd(1, 6);
    return { mult: a > b ? 1.95 : a === b ? 1 : 0, text: `🎲 أنت: **${a}** | البوت: **${b}**${a === b ? '\nتعادل!' : ''}` };
  } },
  slots: { name: '🎰 سلوت x1.5 / x5 / x10', async run(i, bet) {
    const S_ = ['🍒', '🍋', '🍇', '🔔', '💎', '7️⃣'], r = [pick(S_), pick(S_), pick(S_)];
    const same = new Set(r).size; let mult = 0;
    if (same === 1) mult = r[0] === '7️⃣' ? 10 : 5; else if (same === 2) mult = 1.2;
    return { mult, text: `**[ ${r.join(' | ')} ]**` };
  } },
  roulette: { name: '🎡 روليت (أحمر/أسود x2، أخضر x35)', async run(i, bet) {
    const c = await ask(i, E('🎡 روليت', 'اختر لونك'), [['red', '🔴 أحمر'], ['black', '⚫ أسود'], ['green', '🟢 أخضر']]); if (!c) return TO;
    const n = rnd(0, 36), col = n === 0 ? 'green' : RED.includes(n) ? 'red' : 'black';
    return { mult: c === col ? (col === 'green' ? 35 : 2) : 0, text: `الكرة وقفت على **${n}** ${{ red: '🔴', black: '⚫', green: '🟢' }[col]}` };
  } },
  blackjack: { name: '🃏 بلاك جاك x2', async run(i, bet) {
    const d = () => rnd(1, 13), val = h => { let t = h.reduce((s, n) => s + (n === 1 ? 11 : Math.min(n, 10)), 0), a = h.filter(n => n === 1).length; while (t > 21 && a--) t -= 10; return t; };
    const show = h => h.map(CARD).join(' ');
    const p = [d(), d()], dl = [d(), d()];
    if (val(p) === 21) return { mult: val(dl) === 21 ? 1 : 2.5, text: `🃏 بلاك جاك!\nأنت: ${show(p)}\nالموزع: ${show(dl)}` };
    while (true) {
      const c = await ask(i, E('🃏 بلاك جاك', `أوراقك: **${show(p)}** (${val(p)})\nالموزع: **${CARD(dl[0])} ?**`), [['hit', 'سحب ➕'], ['stand', 'وقوف ✋']]);
      if (!c) return TO;
      if (c === 'stand') break;
      p.push(d());
      if (val(p) > 21) return { mult: 0, text: `💥 تجاوزت 21!\nأنت: ${show(p)} (${val(p)})` };
      if (val(p) === 21) break;
    }
    while (val(dl) < 17) dl.push(d());
    const a = val(p), b = val(dl), txt = `أنت: ${show(p)} (${a})\nالموزع: ${show(dl)} (${b})`;
    return { mult: b > 21 || a > b ? 2 : a === b ? 1 : 0, text: txt };
  } },
  rps: { name: '✂️ حجر ورقة مقص x1.9', async run(i, bet) {
    const O = { r: '🪨 حجر', p: '📄 ورقة', s: '✂️ مقص' };
    const c = await ask(i, E('✂️ اختر', 'حجر ورقة مقص'), [['r', O.r], ['p', O.p], ['s', O.s]]); if (!c) return TO;
    const b = pick(['r', 'p', 's']), win = { r: 's', p: 'r', s: 'p' };
    return { mult: c === b ? 1 : win[c] === b ? 1.9 : 0, text: `أنت: ${O[c]}\nالبوت: ${O[b]}` };
  } },
  highlow: { name: '🔼 أعلى أو أقل (الربح حسب الاحتمال)', async run(i, bet) {
    const c1 = rnd(1, 13), up = 13 - c1, down = c1 - 1, opts = [];
    const m = n => +(0.95 * 13 / n).toFixed(2);
    if (up) opts.push(['up', `🔼 أعلى x${m(up)}`]); if (down) opts.push(['down', `🔽 أقل x${m(down)}`]);
    const c = await ask(i, E('🔼 أعلى أو أقل', `الورقة الحالية: **${CARD(c1)}**\nهل الجاية أعلى أم أقل؟ (التعادل = خسارة)`), opts); if (!c) return TO;
    const c2 = rnd(1, 13), win = c === 'up' ? c2 > c1 : c2 < c1;
    return { mult: win ? m(c === 'up' ? up : down) : 0, text: `الأولى: **${CARD(c1)}** ← الثانية: **${CARD(c2)}**` };
  } },
  guess: { name: '🔢 خمّن الرقم (1-5) x4.5', async run(i, bet) {
    const c = await ask(i, E('🔢 خمّن', 'فكرت في رقم من 1 إلى 5'), [1, 2, 3, 4, 5].map(n => [String(n), n])); if (!c) return TO;
    const n = rnd(1, 5); return { mult: +c === n ? 4.5 : 0, text: `الرقم كان **${n}**` };
  } },
  wheel: { name: '🎯 عجلة الحظ (حتى x3)', async run(i, bet) {
    const w = pick([0, 0, 0, 0, 0.5, 1, 1.5, 2, 3]);
    return { mult: w, text: `🎯 العجلة وقفت على **x${w}**` };
  } },
  crash: { name: '🚀 كراش (اختر هدفك)', async run(i, bet) {
    const c = await ask(i, E('🚀 كراش', 'اختر المضاعف اللي تبي تسحب عنده. إذا انفجر الصاروخ قبله تخسر!'), [['1.5', 'x1.5'], ['2', 'x2'], ['3', 'x3'], ['5', 'x5']]); if (!c) return TO;
    const crash = Math.min(100, Math.max(1, Math.floor(97 / (1 - Math.random())) / 100));
    return { mult: crash >= +c ? +c : 0, text: `🚀 الصاروخ انفجر عند **x${crash.toFixed(2)}**` };
  } },
  mines: { name: '💣 ألغام (5 صناديق، لغمين) x1.6', async run(i, bet) {
    const c = await ask(i, E('💣 ألغام', 'اختر صندوق… فيه لغمين مخبّيين!'), [1, 2, 3, 4, 5].map(n => [String(n), '📦 ' + n])); if (!c) return TO;
    const bombs = [0, 1, 2, 3, 4].sort(() => Math.random() - 0.5).slice(0, 2);
    const board = [0, 1, 2, 3, 4].map(k => bombs.includes(k) ? '💥' : '💎').join(' ');
    return { mult: bombs.includes(+c - 1) ? 0 : 1.6, text: `اخترت صندوق **${c}**\n${board}` };
  } },
  scratch: { name: '🎟️ خدش الكرت (حتى x3)', async run(i, bet) {
    const c = await ask(i, E('🎟️ كروت الحظ', 'اختر كرت لتخدشه'), [['1', '🎟️ 1'], ['2', '🎟️ 2'], ['3', '🎟️ 3']]); if (!c) return TO;
    const pool = [0, 0, 0, 0.5, 1, 2, 3], r = [pick(pool), pick(pool), pick(pool)], m = r[+c - 1];
    return { mult: m, text: `الكروت: ${r.map(x => `**x${x}**`).join(' | ')}\nكرتك: **x${m}**` };
  } },
  horses: { name: '🐎 سباق خيل x3.8', async run(i, bet) {
    const c = await ask(i, E('🐎 سباق الخيل', 'اختر حصانك'), [1, 2, 3, 4].map(n => [String(n), '🐎 ' + n])); if (!c) return TO;
    const w = rnd(1, 4); return { mult: +c === w ? 3.8 : 0, text: `🏁 الفائز: الحصان **${w}**` };
  } },
  cups: { name: '🥤 أين الكرة؟ x2.8', async run(i, bet) {
    const c = await ask(i, E('🥤 أين الكرة؟', 'الكرة تحت واحد من 3 أكواب'), [1, 2, 3].map(n => [String(n), '🥤 ' + n])); if (!c) return TO;
    const w = rnd(1, 3); return { mult: +c === w ? 2.8 : 0, text: `الكرة كانت تحت الكوب **${w}**` };
  } },
  math: { name: '🧮 سؤال رياضيات (اكتب الجواب) x1.9', async run(i, bet) {
    const a = rnd(2, 30), b = rnd(2, 20), op = pick(['+', '-', '×']), ans = op === '+' ? a + b : op === '-' ? a - b : a * b;
    await i.editReply({ embeds: [E('🧮 رياضيات', `احسب: **${a} ${op} ${b}**\nاكتب الجواب في الشات خلال 12 ثانية!`)], components: [] });
    const col = await i.channel.awaitMessages({ filter: m => m.author.id === i.user.id, max: 1, time: 12000 });
    const m = col.first(); if (!m) return TO;
    return { mult: parseInt(norm(m.content)) === ans ? 1.9 : 0, text: `الجواب الصحيح: **${ans}**` };
  } },
  typing: { name: '⌨️ سرعة الكتابة x1.9', async run(i, bet) {
    const w = pick(['minecraft', 'diamond', 'creeper', 'redstone', 'netherite', 'enderman', 'bedrock', 'survival', 'skyblock', 'pickaxe']);
    await i.editReply({ embeds: [E('⌨️ اكتب الكلمة', `اكتب بسرعة: **${w}**\nعندك 8 ثواني!`)], components: [] });
    const col = await i.channel.awaitMessages({ filter: m => m.author.id === i.user.id, max: 1, time: 8000 });
    const m = col.first(); if (!m) return TO;
    return { mult: m.content.trim().toLowerCase() === w ? 1.9 : 0, text: `الكلمة: **${w}**` };
  } },
  truefalse: { name: '❓ صح أم خطأ x1.9', async run(i, bet) {
    const Q = [['الكريبر ينفجر عند الاقتراب من اللاعب', 1], ['الدايموند أقوى من النذرايت', 0], ['يمكن بناء بوابة النذر بالأوبسيديان', 1], ['الإندر دراغون يتواجد في الأوفرورلد', 0], ['العنكبوت يعطي خيط عند قتله', 1], ['الماء يتجمد في النذر', 0], ['الذهب يُستخدم لصنع التفاح الذهبي', 1], ['ماين كرافت صدرت لأول مرة عام 2011 (النسخة الكاملة)', 1], ['الفحم لا يحترق في الفرن', 0], ['القرع يمنع الإندرمان من مهاجمتك عند لبسه', 1], ['الدجاج يبيض الذهب', 0], ['اللبن يزيل تأثيرات البوشن', 1]];
    const [q, a] = pick(Q);
    const c = await ask(i, E('❓ صح أم خطأ؟', q), [['1', '✅ صح'], ['0', '❌ خطأ']]); if (!c) return TO;
    return { mult: +c === a ? 1.9 : 0, text: `الإجابة: **${a ? 'صح ✅' : 'خطأ ❌'}**` };
  } }
};

module.exports = {
  commands: [{
    scope: 'games',
    data: new S().setName('games').setDescription('العب واربح فلوس (17 لعبة)')
      .addStringOption(o => o.setName('game').setDescription('اللعبة').setRequired(true).addChoices(...Object.entries(games).map(([v, g]) => ({ name: g.name.slice(0, 100), value: v }))))
      .addIntegerOption(o => o.setName('bet').setDescription('مبلغ الرهان').setMinValue(10).setMaxValue(100000).setRequired(true)),
    async run(i) {
      const key = i.options.getString('game'), bet = i.options.getInteger('bet'), game = games[key];
      const u = eco.U(i.guildId, i.user.id);
      if (playing.has(i.user.id)) return err(i, 'عندك لعبة شغالة، أكملها أولاً.');
      if (u.bal < bet) return err(i, `رصيدك ${fmt(u.bal)} ${eco.COIN} فقط. (استخدم /daily و /work)`);
      playing.add(i.user.id);
      u.bal -= bet;
      await i.deferReply();
      let r;
      try { r = await game.run(i, bet); }
      catch (e) { console.error(e); r = { mult: 1, text: '⚠️ حصل خطأ، رجعنا لك فلوسك.' }; }
      finally { playing.delete(i.user.id); }
      const win = Math.floor(bet * r.mult);
      u.bal += win; require('../utils/db').save();
      const diff = win - bet;
      const res = diff > 0 ? `🎉 **ربحت ${fmt(diff)}** ${eco.COIN}` : diff === 0 ? '🤝 **استرجعت رهانك**' : `💸 **خسرت ${fmt(-diff)}** ${eco.COIN}`;
      const e = emb(`${r.text}\n\n${res}`, diff > 0 ? 0x2ECC71 : diff === 0 ? 0x95A5A6 : 0xE74C3C)
        .setTitle(game.name.split(' x')[0].split(' (')[0]).setFooter({ text: `رصيدك: ${fmt(u.bal)}` });
      await i.editReply({ embeds: [e], components: [] });
    }
  }]
};
