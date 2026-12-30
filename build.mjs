// Budibase wants one CommonJS file beside schema.json (with that file's hash and version), package.json and the icon.
import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { build } from "esbuild"

const { name, version, description } = JSON.parse(readFileSync("package.json", "utf8"))
mkdirSync("dist", { recursive: true })
await build({
  entryPoints: ["src/index.ts"],
  outfile: "dist/plugin.min.js",
  bundle: true,
  minify: true,
  format: "cjs",
  platform: "node",
  target: "node20",
})
const hash = createHash("sha1").update(readFileSync("dist/plugin.min.js")).digest("hex")
const schema = JSON.parse(readFileSync("schema.json", "utf8"))
writeFileSync("dist/schema.json", JSON.stringify({ ...schema, hash, version }, null, 2))
writeFileSync("dist/package.json", JSON.stringify({ name, version, description }, null, 2))
copyFileSync("icon.svg", "dist/icon.svg")
execFileSync("tar", ["czf", `${name}-${version}.tar.gz`, "package.json", "schema.json", "plugin.min.js", "icon.svg"], { cwd: "dist" })
