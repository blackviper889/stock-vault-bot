
const { Telegraf, Markup } = require("telegraf");
const fs = require("fs");

const bot = new Telegraf(process.env.BOT_TOKEN);
const DB = "./stock.json";

let data = fs.existsSync(DB)
  ? JSON.parse(fs.readFileSync(DB, "utf8"))
  : { stock: [], used: [], history: [] };

const save = () =>
  fs.writeFileSync(DB, JSON.stringify(data, null, 2));

const menu = Markup.keyboard([
  ["📥 Add Item", "📦 My Stock"],
  ["📂 Used Items", "📊 History"]
]).resize();

const pending = new Map();

bot.start(ctx => {
  ctx.reply("🤖 Welcome to StockVaultBot!", menu);
});

bot.hears("📥 Add Item", ctx => {
  pending.set(ctx.from.id, true);
  ctx.reply("আইটেমের নাম পাঠাও। একাধিক হলে প্রতি লাইনে একটি নাম দাও।");
});

bot.hears("📦 My Stock", ctx => {
  if (!data.stock.length) return ctx.reply("📦 Stock empty!");

  data.stock.forEach((item, i) => {
    ctx.reply(
      `${i + 1}. ${item}`,
      Markup.inlineKeyboard([
        Markup.button.callback("📤 Move to Used", `use_${i}`)
      ])
    );
  });
});

bot.hears("📂 Used Items", ctx => {
  ctx.reply(data.used.length
    ? data.used.map((x, i) => `${i + 1}. ${x}`).join("\n")
    : "📂 Used folder empty!");
});

bot.hears("📊 History", ctx => {
  ctx.reply(
    `📦 Available: ${data.stock.length}\n` +
    `📂 Used: ${data.used.length}\n` +
    `📊 Total: ${data.history.length}`
  );
});

bot.action(/^use_(\d+)$/, async ctx => {
  const i = Number(ctx.match[1]);
  if (!data.stock[i]) return ctx.answerCbQuery("Item not found");

  const item = data.stock.splice(i, 1)[0];
  data.used.push(item);
  data.history.push({ item, action: "used", date: new Date().toISOString() });
  save();

  await ctx.answerCbQuery("Moved!");
  await ctx.editMessageText(`✅ ${item} moved to Used.`);
});

bot.on("text", ctx => {
  if (!pending.has(ctx.from.id)) return;

  const items = ctx.message.text
    .split(/\r?\n/)
    .map(x => x.trim())
    .filter(Boolean);

  data.stock.push(...items);
  data.history.push({
    action: "added",
    count: items.length,
    date: new Date().toISOString()
  });

  pending.delete(ctx.from.id);
  save();
  ctx.reply(`✅ ${items.length} items added!`, menu);
});

bot.launch();
console.log("StockVaultBot running");

process.once("SIGINT", () => bot.stop("SIGINT"));
process.once("SIGTERM", () => bot.stop("SIGTERM"));
