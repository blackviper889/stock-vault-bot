const { Telegraf, Markup } = require("telegraf");
const fs = require("fs");
const http = require("http");

const TOKEN = process.env.BOT_TOKEN;
const ADMIN_ID = Number(process.env.ADMIN_ID);
const PORT = process.env.PORT || 3000;

if (!TOKEN || !ADMIN_ID) {
  throw new Error("BOT_TOKEN and ADMIN_ID are required");
}

const bot = new Telegraf(TOKEN);
const DB = "./stock.json";

let data = fs.existsSync(DB)
  ? JSON.parse(fs.readFileSync(DB, "utf8"))
  : { stock: [], used: [], history: [] };

function save() {
  fs.writeFileSync(DB, JSON.stringify(data, null, 2));
}

const pending = new Map();

function isAdmin(ctx) {
  return ctx.from && ctx.from.id === ADMIN_ID;
}

const menu = Markup.keyboard([
  ["📥 Add Item", "📦 My Stock"],
  ["📂 Used Items", "📊 History"]
]).resize();

bot.start(async (ctx) => {
  if (!isAdmin(ctx)) return;
  await ctx.reply("🤖 Welcome to StockVaultBot!", menu);
});

bot.hears("📥 Add Item", async (ctx) => {
  if (!isAdmin(ctx)) return;
  pending.set(ctx.from.id, true);
  await ctx.reply(
    "আইটেমের নাম পাঠাও। একাধিক হলে প্রতি লাইনে একটি নাম দাও।"
  );
});

bot.hears("📦 My Stock", async (ctx) => {
  if (!isAdmin(ctx)) return;

  if (!data.stock.length) {
    return ctx.reply("📦 Stock empty!");
  }

  for (let i = 0; i < data.stock.length; i++) {
    await ctx.reply(
      `${i + 1}. ${data.stock[i]}`,
      Markup.inlineKeyboard([
        Markup.button.callback("📤 Move to Used", `use_${i}`)
      ])
    );
  }
});

bot.hears("📂 Used Items", async (ctx) => {
  if (!isAdmin(ctx)) return;

  const items = data.used.length
    ? data.used.map((x, i) => `${i + 1}. ${x}`).join("\n")
    : "📂 Used folder empty!";

  await ctx.reply(items);
});

bot.hears("📊 History", async (ctx) => {
  if (!isAdmin(ctx)) return;

  await ctx.reply(
    `📦 Available: ${data.stock.length}\n` +
    `📂 Used: ${data.used.length}\n` +
    `📊 Total activities: ${data.history.length}`
  );
});

bot.action(/^use_(\d+)$/, async (ctx) => {
  if (!isAdmin(ctx)) return ctx.answerCbQuery("Not authorized");

  const i = Number(ctx.match[1]);

  if (i < 0 || i >= data.stock.length) {
    return ctx.answerCbQuery("Item not found");
  }

  const item = data.stock.splice(i, 1)[0];

  data.used.push(item);
  data.history.push({
    item,
    action: "used",
    date: new Date().toISOString()
  });

  save();

  await ctx.answerCbQuery("Moved successfully!");
  await ctx.editMessageText(`✅ ${item} moved to Used.`);
});

bot.on("text", async (ctx) => {
  if (!isAdmin(ctx)) return;
  if (!pending.has(ctx.from.id)) return;

  const items = ctx.message.text
    .split(/\r?\n/)
    .map(x => x.trim())
    .filter(Boolean);

  if (!items.length) return;

  data.stock.push(...items);

  data.history.push({
    action: "added",
    count: items.length,
    date: new Date().toISOString()
  });

  pending.delete(ctx.from.id);
  save();

  await ctx.reply(
    `✅ ${items.length} items added!`,
    menu
  );
});

http.createServer((req, res) => {
  res.writeHead(200, {
    "Content-Type": "text/plain"
  });
  res.end("StockVaultBot is running!");
}).listen(PORT, "0.0.0.0");

bot.launch();
console.log("StockVaultBot started");

process.once("SIGINT", () => bot.stop("SIGINT"));
process.once("SIGTERM", () => bot.stop("SIGTERM"));
