const { SlashCommandBuilder: S, ChannelType, PermissionFlagsBits: P, EmbedBuilder } = require('discord.js');
const { joinVoiceChannel, createAudioPlayer, createAudioResource, AudioPlayerStatus, VoiceConnectionStatus, entersState, getVoiceConnection, NoSubscriberBehavior } = require('@discordjs/voice');
const play = require('play-dl');
const db = require('../utils/db');
const { emb, err, ok, send } = require('../utils/helpers');

const SURAHS = 'الفاتحة,البقرة,آل عمران,النساء,المائدة,الأنعام,الأعراف,الأنفال,التوبة,يونس,هود,يوسف,الرعد,إبراهيم,الحجر,النحل,الإسراء,الكهف,مريم,طه,الأنبياء,الحج,المؤمنون,النور,الفرقان,الشعراء,النمل,القصص,العنكبوت,الروم,لقمان,السجدة,الأحزاب,سبأ,فاطر,يس,الصافات,ص,الزمر,غافر,فصلت,الشورى,الزخرف,الدخان,الجاثية,الأحقاف,محمد,الفتح,الحجرات,ق,الذاريات,الطور,النجم,القمر,الرحمن,الواقعة,الحديد,المجادلة,الحشر,الممتحنة,الصف,الجمعة,المنافقون,التغابن,الطلاق,التحريم,الملك,القلم,الحاقة,المعارج,نوح,الجن,المزمل,المدثر,القيامة,الإنسان,المرسلات,النبأ,النازعات,عبس,التكوير,الانفطار,المطففين,الانشقاق,البروج,الطارق,الأعلى,الغاشية,الفجر,البلد,الشمس,الليل,الضحى,الشرح,التين,العلق,القدر,البينة,الزلزلة,العاديات,القارعة,التكاثر,العصر,الهمزة,الفيل,قريش,الماعون,الكوثر,الكافرون,النصر,المسد,الإخلاص,الفلق,الناس'.split(',');
const RECITERS = {
  afs: ['مشاري العفاسي', 'server8.mp3quran.net/afs'],
  sds: ['عبدالرحمن السديس', 'server11.mp3quran.net/sds'],
  maher: ['ماهر المعيقلي', 'server12.mp3quran.net/maher'],
  shur: ['سعود الشريم', 'server7.mp3quran.net/shur']
};

const st = new Map();
function state(gid) {
  let s = st.get(gid);
  if (s) return s;
  const player = createAudioPlayer({ behaviors: { noSubscriber: NoSubscriberBehavior.Play } });
  s = { player, queue: [], current: null, text: null };
  player.on(AudioPlayerStatus.Idle, () => next(gid));
  player.on('error', e => { console.error('player', e.message); next(gid); });
  st.set(gid, s); return s;
}
async function next(gid) {
  const s = state(gid);
  s.current = s.queue.shift() || null;
  if (!s.current) return;
  try {
    let res;
    if (s.current.yt) { const x = await play.stream(s.current.url); res = createAudioResource(x.stream, { inputType: x.type }); }
    else res = createAudioResource(s.current.url);
    s.player.play(res);
    s.text?.send({ embeds: [emb(`🎶 يشتغل الآن: **${s.current.title}**`, 0x2ECC71)] }).catch(() => {});
  } catch (e) { console.error('play', e.message); s.text?.send(`❌ ما قدرت أشغل: ${s.current.title}`).catch(() => {}); next(gid); }
}
function connect(guild, channelId) {
  const s = state(guild.id);
  const conn = joinVoiceChannel({ channelId, guildId: guild.id, adapterCreator: guild.voiceAdapterCreator, selfDeaf: true });
  conn.subscribe(s.player);
  conn.on(VoiceConnectionStatus.Disconnected, async () => {
    try { await Promise.race([entersState(conn, VoiceConnectionStatus.Signalling, 5000), entersState(conn, VoiceConnectionStatus.Connecting, 5000)]); }
    catch { if (conn.state.status !== VoiceConnectionStatus.Destroyed) conn.destroy(); }
  });
  return conn;
}
async function ensure(i) {
  const vc = i.member.voice.channel;
  if (!getVoiceConnection(i.guildId)) {
    if (!vc) { await err(i, 'ادخل روم صوتي أولاً أو استخدم `/join`.'); return false; }
    connect(i.guild, vc.id);
  }
  state(i.guildId).text = i.channel; return true;
}
async function enqueue(i, item) {
  const s = state(i.guildId); s.queue.push(item);
  if (s.player.state.status === AudioPlayerStatus.Idle && !s.current) await next(i.guildId);
  else send(i, { embeds: [emb(`➕ أضيف للقائمة: **${item.title}**`)] });
}

module.exports = {
  commands: [
    { data: new S().setName('join').setDescription('يدخل البوت روم صوتي ويبقى فيه 24/7').addChannelOption(o => o.setName('channel').setDescription('الروم الصوتي (روم الخاص بك افتراضياً)').addChannelTypes(ChannelType.GuildVoice, ChannelType.GuildStageVoice)).setDefaultMemberPermissions(P.ManageGuild),
      async run(i) {
        const c = i.options.getChannel('channel') || i.member.voice.channel;
        if (!c) return err(i, 'حدد روم صوتي أو ادخل واحد.');
        connect(i.guild, c.id); db.guild(i.guildId).voice = c.id; db.save(); ok(i, `دخلت ${c} وبقعد فيه.`);
      } },
    { data: new S().setName('leave').setDescription('يطلع البوت من الروم الصوتي').setDefaultMemberPermissions(P.ManageGuild),
      async run(i) {
        const conn = getVoiceConnection(i.guildId); const s = state(i.guildId);
        s.queue = []; s.current = null; s.player.stop(); conn?.destroy(); db.guild(i.guildId).voice = null; db.save(); ok(i, 'تم الخروج.');
      } },
    { data: new S().setName('play').setDescription('تشغيل أغنية (رابط يوتيوب / رابط مباشر / اسم)').addStringOption(o => o.setName('query').setDescription('رابط أو اسم').setRequired(true)),
      async run(i) {
        if (!(await ensure(i))) return;
        await i.deferReply();
        const q = i.options.getString('query').trim();
        try {
          if (/^https?:\/\//i.test(q) && play.yt_validate(q) !== 'video') {
            return enqueue(i, { url: q, title: q.split('/').pop().slice(0, 80) || 'رابط', yt: false });
          }
          let url = q;
          if (play.yt_validate(q) !== 'video') { const r = await play.search(q, { limit: 1 }); if (!r.length) return err(i, 'ما لقيت نتائج.'); url = r[0].url; }
          const info = await play.video_info(url);
          return enqueue(i, { url, title: info.video_details.title, yt: true });
        } catch (e) { console.error(e.message); return err(i, 'فشل التشغيل. جرّب رابط مباشر (mp3) أو رابط ثاني.'); }
      } },
    { data: new S().setName('quran').setDescription('تشغيل سورة من القرآن الكريم')
        .addStringOption(o => o.setName('surah').setDescription('اسم السورة أو رقمها').setAutocomplete(true).setRequired(true))
        .addStringOption(o => o.setName('reciter').setDescription('القارئ').addChoices(...Object.entries(RECITERS).map(([v, r]) => ({ name: r[0], value: v })))),
      async autocomplete(i) {
        const f = i.options.getFocused().trim();
        const all = SURAHS.map((n, k) => ({ name: `${k + 1}. ${n}`, value: String(k + 1) }));
        await i.respond(all.filter(x => !f || x.name.includes(f)).slice(0, 25));
      },
      async run(i) {
        const raw = i.options.getString('surah'); let n = parseInt(raw);
        if (!n) n = SURAHS.findIndex(x => x.includes(raw)) + 1;
        if (!n || n < 1 || n > 114) return err(i, 'سورة غير صحيحة.');
        if (!(await ensure(i))) return;
        await i.deferReply();
        const key = i.options.getString('reciter') || 'afs', r = RECITERS[key];
        return enqueue(i, { url: `https://${r[1]}/${String(n).padStart(3, '0')}.mp3`, title: `سورة ${SURAHS[n - 1]} — ${r[0]}`, yt: false });
      } },
    { data: new S().setName('stop').setDescription('إيقاف التشغيل ومسح القائمة'),
      async run(i) { const s = state(i.guildId); s.queue = []; s.current = null; s.player.stop(); ok(i, 'تم الإيقاف.'); } },
    { data: new S().setName('pause').setDescription('إيقاف مؤقت'), async run(i) { state(i.guildId).player.pause(); ok(i, 'تم.'); } },
    { data: new S().setName('resume').setDescription('متابعة'), async run(i) { state(i.guildId).player.unpause(); ok(i, 'تم.'); } },
    { data: new S().setName('skip').setDescription('تخطي المقطع'), async run(i) { state(i.guildId).player.stop(); ok(i, 'تم التخطي.'); } }
  ],
  async ready(client) {
    for (const id of client.guilds.cache.keys()) {
      const v = db.guild(id).voice; if (!v) continue;
      const g = client.guilds.cache.get(id);
      try { if (g.channels.cache.has(v)) connect(g, v); } catch (e) { console.error('rejoin', e.message); }
    }
  }
};
