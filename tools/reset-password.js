#!/usr/bin/env node
/* 合言葉の再設定(管理者用)
   使い方:  node tools/reset-password.js "名前" "新しい合言葉" --key 秘密鍵のファイル.json
   準備の手順は tools/README.md を見てください。

   ページが名前からログイン用の仮のメールアドレスを作るのと同じ方法でアカウントを探し、合言葉だけを書き換えます。
   カードやチケットなどの記録は、そのまま残ります。 */
const fs = require("fs");
const path = require("path");

function die(msg) { console.error("エラー: " + msg); process.exit(1); }

const args = process.argv.slice(2);
let keyPath = null;
const ki = args.indexOf("--key");
if (ki >= 0) { keyPath = args[ki + 1]; args.splice(ki, 2); }
if (args.length !== 2) die('使い方: node tools/reset-password.js "名前" "新しい合言葉" --key 鍵のファイル.json');
const [name, pass] = args;
if (!name.trim()) die("名前が空です。");
if ([...pass].length < 6) die("新しい合言葉は、6文字以上にしてください。");

let admin;
try { admin = require("firebase-admin"); }
catch (e) { die("先に、tools フォルダで npm install を実行してください。"); }

// ページ(index.html)の nameKey と nameEmail と同じ作り方
const nameKey = n => n.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();
function nameEmail(key) {
  const abc = "abcdefghijklmnopqrstuvwxyz234567";
  let bits = "", out = "";
  for (const b of new TextEncoder().encode(key)) bits += b.toString(2).padStart(8, "0");
  for (let i = 0; i < bits.length; i += 5) out += abc[parseInt(bits.slice(i, i + 5).padEnd(5, "0"), 2)];
  return `n-${out}@players.agri-gacha.invalid`;
}

const opts = { projectId: "agri-gacha" };
if (!process.env.FIREBASE_AUTH_EMULATOR_HOST) { // 手元の試験用エミュレータのときは、鍵は要らない
  if (!keyPath) die("--key で、秘密鍵のファイル(JSON)を指定してください。");
  const full = path.resolve(keyPath);
  let text;
  try { text = fs.readFileSync(full, "utf8"); }
  catch (e) {
    if (e.code === "ENOENT") die(`秘密鍵のファイルが見つかりません。\n  探した場所: ${full}\n  ・ファイルが、その場所にあるか確かめてください。Windowsでは、ファイルの名前が「serviceAccount.json.json」のように、後ろに .json が重なっていることがあります。\n  ・別の場所にあるときは、場所つきの名前（例：C:\\Users\\名前\\Downloads\\ファイル名.json）にしてください。\n  ・「秘密鍵のファイル.json」は例の名前です。実際のファイルの名前に置き換えてください。`);
    die(`秘密鍵のファイルを開けませんでした: ${full}\n  (${e.code || e.message})`);
  }
  let key;
  try { key = JSON.parse(text); }
  catch (e) { die(`秘密鍵のファイルの中身が、正しい形ではありません: ${full}\n  Firebase からダウンロードした JSON のファイルを、そのまま使ってください。`); }
  try { opts.credential = admin.credential.cert(key); }
  catch (e) { die(`このファイルは、Firebase の秘密鍵ではないようです: ${full}\n  「サービス アカウント」→「新しい秘密鍵を生成」でダウンロードしたファイルを使ってください。`); }
}
admin.initializeApp(opts);

(async () => {
  const email = nameEmail(nameKey(name.normalize("NFKC").trim().replace(/\s+/g, " ")));
  let user;
  try { user = await admin.auth().getUserByEmail(email); }
  catch (e) {
    if (e.code === "auth/user-not-found") die(`「${name}」というアカウントは見つかりませんでした。名前の書き間違いがないか確かめてください。`);
    throw e;
  }
  await admin.auth().updateUser(user.uid, { password: pass });
  console.log(`できました。「${name}」の合言葉を、新しく決めた合言葉に変えました。（UID: ${user.uid}）`);
  console.log("本人に、新しい合言葉を伝えてください。");
})().catch(e => die((e && e.message) || String(e)));
