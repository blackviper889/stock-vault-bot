
const { Telegraf, Markup } = require("telegraf");
const fs = require("fs");

const bot = new Telegraf(process.env.BOT_TOKEN);
const ADMIN_ID = Number(process.env.ADMIN_ID);
const DB = "./stock.json";

let db = fs.existsSync(DB)
  ? JSON.parse(fs.readFileSync(DB, "utf8"))
  : { files: {} };

const save = () =>
  fs.writeFileSync(DB, JSON.stringify(db, null, 2));

const pending = new Map();

const menu = Markup.keyboard([
  ["➕ Add Stock", "📂 My Files"],
  ["📁 Used Items", "📊 Statistics"],
  ["❌ Cancel"]
]).resize();

const isAdmin = ctx =>
  ctx.from && ctx.from.id === ADMIN_ID;

bot.start(ctx => {
  if (!isAdmin(ctx)) return;
  ctx.reply("📦 STOCK VAULT\n\nWelcome Admin!", menu);
});

bot.hears("➕ Add Stock", ctx => {
  if (!isAdmin(ctx)) return;
  pending.set(ctx.from.id, { step: "filename" });
  ctx.reply("📁 Enter File Name:");
});

bot.hears("📂 My Files", ctx => {
  if (!isAdmin(ctx)) return;

  const names = Object.keys(db.files);

  if (!names.length)
    return ctx.reply("📂 No files available.");

  const buttons = names.map((name, i) => [
    Markup.button.callback(
      `📁 ${name}`,
      `file_${i}`
    )
  ]);

  pending.set(ctx.from.id, { names });

  ctx.reply(
    "📂 SELECT FILE",
    Markup.inlineKeyboard(buttons)
  );
});

bot.action(/^file_(\d+)$/, async ctx => {
  if (!isAdmin(ctx)) return;

  const p = pending.get(ctx.from.id);
  if (!p || !p.names) return ctx.answerCbQuery();

  const name = p.names[Number(ctx.match[1])];
  if (!name || !db.files[name])
    return ctx.answerCbQuery("Not found");

  const items = db.files[name];

  const buttons = items.map((item, i) => [
    Markup.button.callback(
      `${item.used ? "✅" : "📦"} ${item.name}`,
      `item_${encodeURIComponent(name)}_${i}`
    )
  ]);

  await ctx.answerCbQuery();
  await ctx.reply(
    `📁 ${name}\n\nAvailable: ${items.filter(x => !x.used).length}`,
    Markup.inlineKeyboard(buttons)
  );
});

bot.action(/^item_(.+)_(\d+)$/, async ctx => {
  if (!isAdmin(ctx)) return;

  const name = decodeURIComponent(ctx.match[1]);
  const i = Number(ctx.match[2]);
  const item = db.files[name]?.[i];

  if (!item) return ctx.answerCbQuery("Not found");

  await ctx.answerCbQuery();

  await ctx.reply(
    `📦 ITEM DETAILS\n\nName: ${item.name}\nStatus: ${item.used ? "Used" : "Available"}`,
    Markup.inlineKeyboard([
      ...(item.used ? [] : [
        Markup.button.callback(
          "✅ Mark Used",
          `used_${encodeURIComponent(name)}_${i}`
        )
      ]),
      Markup.button.callback("❌ Cancel", "cancel")
    ])
  );
});

bot.action(/^used_(.+)_(\d+)$/, async ctx => {
  if (!isAdmin(ctx)) return;

  const name = decodeURIComponent(ctx.match[1]);
  const i = Number(ctx.match[2]);
  const item = db.files[name]?.[i];

  if (!item) return ctx.answerCbQuery("Not found");

  item.used = true;
  save();

  await ctx.answerCbQuery("Marked as used");
  await ctx.editMessageText("✅ Item moved to Used Items.");
});

bot.hears("📁 Used Items", ctx => {
  if (!isAdmin(ctx)) return;

  let result = [];

  for (const [file, items] of Object.entries(db.files)) {
    items.forEach(item => {
      if (item.used)
        result.push(`${file} → ${item.name}`);
    });
  }

  ctx.reply(
    result.length
      ? "📁 USED ITEMS\n\n" + result.join("\n")
      : "No used items."
  );
});

bot.hears("📊 Statistics", ctx => {
  if (!isAdmin(ctx)) return;

  let all = Object.values(db.files).flat();
  let used = all.filter(x => x.used).length;

  ctx.reply(
    `📊 STOCK STATISTICS\n\n📁 Files: ${Object.keys(db.files).length}\n📦 Total: ${all.length}\n🟢 Available: ${all.length - used}\n✅ Used: ${used}`
  );
});

bot.hears("❌ Cancel", ctx => {
  if (!isAdmin(ctx)) return;
  pending.delete(ctx.from.id);
  ctx.reply("❌ Cancelled.", menu);
});

bot.action("cancel", async ctx => {
  await ctx.answerCbQuery("Cancelled");
  await ctx.deleteMessage();
});

bot.on("text", ctx => {
  if (!isAdmin(ctx)) return;

  const p = pending.get(ctx.from.id);
  if (!p) return;

  const value = ctx.message.text.trim();

  if (p.step === "filename") {
    if (value.length > 60)
      return ctx.reply("File name too long.");

    if (!db.files[value])
      db.files[value] = [];

    p.step = "items";
    p.filename = value;

    return ctx.reply(
      "📥 Send items, one per line.\n\nExample:\nItem One\nItem Two\nItem Three"
    );
  }

  if (p.step === "items") {
    const items = value
      .split(/\r?\n/)
      .map(x => x.trim())
      .filter(Boolean);

    db.files[p.filename].push(
      ...items.map(name => ({
        name,
        used: false
      }))
    );

    save();
    pending.delete(ctx.from.id);

    return ctx.reply(
      `✅ Added ${items.length} items to ${p.filename}`,
      menu
    );
  }
});

bot.catch(err => console.error(err));

bot.launch();
console.log("StockVaultBot started");

process.once("SIGINT", () => bot.stop("SIGINT"));
process.once("SIGTERM", () => bot.stop("SIGTERM"));
