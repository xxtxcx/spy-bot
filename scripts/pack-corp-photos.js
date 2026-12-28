// Шифрує фото для раунду «по очах» у public/corp/p/: node scripts/pack-corp-photos.js export.json
// export.json — [{name, eyes, jpg(base64)}]. Ключ лежить лише локально в corp-photos/_key.txt.
const fs = require("fs"), path = require("path"), crypto = require("crypto");
const root = path.join(__dirname, ".."), out = path.join(root, "public/corp/p"), keyFile = path.join(root, "corp-photos/_key.txt");

if (!fs.existsSync(keyFile)) fs.writeFileSync(keyFile, crypto.randomBytes(16).toString("base64url") + "\n");
const key = Buffer.from(fs.readFileSync(keyFile, "utf8").trim(), "base64url");
const seal = (data) => {
  const iv = crypto.randomBytes(12), c = crypto.createCipheriv("aes-128-gcm", key, iv);
  return Buffer.concat([iv, c.update(data), c.final(), c.getAuthTag()]);
};

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
const list = JSON.parse(fs.readFileSync(process.argv[2], "utf8")).map((p, i) => {
  const jpg = Buffer.from(p.jpg, "base64"), file = i + ".bin";
  fs.writeFileSync(path.join(out, file), seal(jpg));
  return { name: p.name, eyes: p.eyes, file, sig: crypto.createHash("sha256").update(jpg).update(JSON.stringify(p.eyes)).digest("hex").slice(0, 16) };
});
fs.writeFileSync(path.join(out, "manifest.bin"), seal(Buffer.from(JSON.stringify(list))));
console.log("зашифровано фото:", list.length);
