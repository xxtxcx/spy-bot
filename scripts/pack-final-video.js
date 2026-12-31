// Шифрує відео для фіналу «Корпоративу»: node scripts/pack-final-video.js відео.mp4
// Ключ — той самий, що для фото раунду «по очах» (corp-photos/_key.txt).
const fs = require("fs"), path = require("path"), crypto = require("crypto");
const root = path.join(__dirname, "..");
const key = Buffer.from(fs.readFileSync(path.join(root, "corp-photos/_key.txt"), "utf8").trim(), "base64url");
const iv = crypto.randomBytes(12), c = crypto.createCipheriv("aes-128-gcm", key, iv);
const out = Buffer.concat([iv, c.update(fs.readFileSync(process.argv[2])), c.final(), c.getAuthTag()]);
fs.writeFileSync(path.join(root, "public/corp/final-video.bin"), out);
console.log("зашифровано, МБ:", (out.length / 1048576).toFixed(1));
