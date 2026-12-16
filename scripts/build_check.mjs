import { access, readFile } from "node:fs/promises";

const required = [
  "public/index.html",
  "public/css/app.css",
  "public/js/app.js",
  "public/js/api.js",
  "public/js/auth.js",
  "api/index.py",
  "vercel.json",
];

for (const file of required) {
  await access(file);
}

const html = await readFile("public/index.html", "utf8");
if (!html.includes("<html") || !html.includes("/js/app.js")) {
  throw new Error("static frontend entrypoint is incomplete");
}

console.log(`build: validated ${required.length} static/runtime entrypoints`);
