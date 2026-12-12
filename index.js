require('dotenv').config();
const fs = require('fs'), path = require('path');
const { Client, GatewayIntentBits: G, Partials, REST, Routes, Collection, Events, PermissionFlagsBits: P } = require('discord.js');
const db = require('./utils/db');
const { err } = require('./utils/helpers');

const TOKEN = process.env.TOKEN;
if (!TOKEN) { console.error('❌ ضع TOKEN في ملف .env'); process.exit(1); }

const client = new Client({
  intents: [G.Guilds, G.GuildMembers, G.GuildMessages, G.MessageContent, G.GuildVoiceStates, G.GuildModeration],
  partials: [Partials.Message, Partials.Channel]
});

const modules = fs.readdirSync(path.join(__dirname, 'modules')).filter(f => f.endsWith('.js')).map(f => require('./modules/' + f));
const commands = new Collection();
for (const m of modules) for (const c of m.commands || []) commands.set(c.data.name, c);
for (const m of modules) m.init?.(client);

const rest = new REST({ version: '10' }).setToken(TOKEN);
async function register(guildId) {
  try {
    await rest.put(Routes.applicationGuildCommands(client.user.id, guildId), { body: commands.map(c => c.data.toJSON()) });
  } catch (e) { console.error('فشل تسجيل الأوامر في', guildId, e.message); }
}

client.once(Events.ClientReady, async () => {
  console.log(`✅ البوت شغال: ${client.user.tag} | الأوامر: ${commands.size}`);
  for (const id of client.guilds.cache.keys()) await register(id);
  for (const m of modules) { try { await m.ready?.(client); } catch (e) { console.error(e); } }
});
client.on(Events.GuildCreate, g => register(g.id));

client.on(Events.InteractionCreate, async i => {
  try {
    if (i.isAutocomplete()) { await commands.get(i.commandName)?.autocomplete?.(i); return; }
    if (!i.guildId) return;
    if (i.isChatInputCommand()) {
      const c = commands.get(i.commandName);
      if (!c) return;
      if (c.scope) {
        const list = db.guild(i.guildId).channels[c.scope] || [];
        const chId = i.channel?.isThread() ? i.channel.parentId : i.channelId;
        if (list.length && !list.includes(chId) && !i.memberPermissions.has(P.Administrator))
          return err(i, `استخدم هذا الأمر في: ${list.map(x => `<#${x}>`).join(' ')}`);
      }
      await c.run(i);
    } else {
      for (const m of modules) if (m.component && await m.component(i)) return;
    }
  } catch (e) {
    console.error(e);
    try { await err(i, 'حصل خطأ غير متوقع، تأكد من صلاحيات البوت.'); } catch {}
  }
});

process.on('unhandledRejection', e => console.error('unhandled', e));
client.login(TOKEN);
