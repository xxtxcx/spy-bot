// Завантажує список людей для раунду «по очах» у Redis: node scripts/upload-corp-people.js
// Сам список (lib/corp-people.js — module.exports = ["Прізвище Ім'я", ...]) у git не лежить.
const cfg = require("../lib/config");
const people = require("../lib/corp-people");

fetch(process.env.UPSTASH_URL || cfg.UPSTASH_URL, {
  method: "POST",
  headers: { Authorization: "Bearer " + (process.env.UPSTASH_TOKEN || cfg.UPSTASH_TOKEN) },
  body: JSON.stringify(["SET", "corp:people", JSON.stringify(people)]),
})
  .then((r) => r.json())
  .then((j) => console.log(j.result === "OK" ? "Завантажено людей: " + people.length : j));
