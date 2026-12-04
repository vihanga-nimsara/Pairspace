// Fails the release build if the Supabase project was not baked into main.
const fs = require("node:fs");
const path = require("node:path");

const url = process.env.SUPABASE_URL;
const paddockUrl = process.env.PADDOCK_SUPABASE_URL;
if (!url) {
  console.error("SUPABASE_URL is missing; refusing to publish an unconfigured app.");
  process.exit(1);
}

const root = path.join(__dirname, "..", "out", "main");
function files(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? files(full) : [full];
  });
}

const source = files(root)
  .filter((file) => file.endsWith(".js"))
  .map((file) => fs.readFileSync(file, "utf8"))
  .join("\n");

if (!source.includes(url)) {
  console.error("The Supabase URL was not baked into out/main. Check the build env.");
  process.exit(1);
}

if (!paddockUrl) {
  console.error("PADDOCK_SUPABASE_URL is missing; refusing to publish without the Paddock blog studio.");
  process.exit(1);
}

if (!source.includes(paddockUrl)) {
  console.error("The Paddock Supabase URL was not baked into out/main. Check the build env.");
  process.exit(1);
}

console.log("Supabase and Paddock config are baked into the release bundle.");
