// Installs the plugin in a real Budibase and uses it. Usage: node run.mjs <plugin.tar.gz | GitHub or npm address> <standin | live | blocked>
import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import { chromium } from "playwright"

const [plugin, api] = process.argv.slice(2)
const SITE = "http://localhost:10000"
const login = { username: "admin@example.com", password: "supersecret12" }
let headers = {}

async function call(method, path, body) {
  const isForm = body instanceof FormData
  const response = await fetch(SITE + path, {
    method,
    headers: { ...headers, ...(body && !isForm && { "content-type": "application/json" }) },
    body: isForm ? body : body && JSON.stringify(body),
  })
  const text = await response.text()
  assert.ok(response.ok, `${method} ${path} ${response.status} ${text.slice(0, 600)}`)
  const cookies = response.headers.getSetCookie().map(c => c.split(";")[0])
  if (cookies.length) headers.cookie = cookies.join("; ")
  return text ? JSON.parse(text) : null
}
await call("POST", "/api/global/auth/default/login", login)
headers["x-csrf-token"] = (await call("GET", "/api/global/self")).csrfToken

if (plugin.startsWith("https://")) {
  await call("POST", "/api/plugin", { source: plugin.includes("npmjs") ? "NPM" : "Github", url: plugin })
} else {
  const form = new FormData()
  form.set("file", new Blob([await readFile(plugin)], { type: "application/gzip" }), "plugin.tar.gz")
  await call("POST", "/api/plugin/upload", form)
}
// The free plan has room for one app, so a second run uses the first one's.
let [app] = await call("GET", "/api/applications?status=all")
if (!app) {
  const form = new FormData()
  for (const [name, value] of Object.entries({ name: "Shop", url: "/shop", useTemplate: "false" })) form.set(name, value)
  app = await call("POST", "/api/applications", form)
}
const { appId } = app
headers["x-budibase-app-id"] = appId

const source = "budibase-datasource-automatio"
const datasourceWith = apiKey => ({ type: "datasource", source, name: "Automatio", config: { apiKey } })
const verify = apiKey => call("POST", "/api/datasources/verify", { datasource: datasourceWith(apiKey) })
if (api === "live") {
  // Automatio's own answer to a key that does not exist: the plugin reached the real API from inside Budibase.
  const refused = await verify("made-up-key")
  assert.equal(refused.connected, false)
  assert.match(refused.error, /invalid API key/i)
  console.log("ok: the real API answered inside Budibase:", refused.error.slice(0, 80))
  process.exit()
}
if (api === "blocked") {
  // Budibase 4.6.0: the plugin installs, but its process may not open a connection.
  assert.deepEqual(await verify("made-up-key"), { connected: false, error: "No answer from Automatio. Try again later." })
  console.log("ok: installed, and as expected the plugin cannot reach any server")
  process.exit()
}
assert.deepEqual(await verify("another-key"), { connected: false, error: "Invalid API key" })
assert.equal((await verify("made-up-key")).connected, true)

const { datasource } = await call("POST", "/api/datasources", { datasource: datasourceWith("made-up-key") })
const query = (queryVerb, fields) => ({
  datasourceId: datasource._id, name: queryVerb, queryVerb, fields, readable: queryVerb !== "startTask",
  parameters: [], schema: {}, transformer: "return data",
})
const preview = async (verb, fields) => (await call("POST", "/api/queries/preview", query(verb, fields))).rows
assert.deepEqual(await preview("readPage", { url: "https://example.com/" }), [{ url: "https://example.com/", title: "Example", content: "Words" }])
assert.equal((await preview("screenshot", { url: "https://example.com/", fullPage: true }))[0].screenshotUrl, "https://example.com/true.png")
const [started] = await preview("startTask", { goal: "Describe a mug", idempotencyKey: "row-12345678" })
assert.equal(started.id, "job-row-12345678")
assert.equal((await preview("getTask", { id: started.id }))[0].result, "A mug for tests.")

// A saved query with a value from the app.
const saved = await call("POST", "/api/queries", {
  ...query("search", { query: "{{ topic }}", country: "" }), parameters: [{ name: "topic", default: "" }],
})
const { data } = await call("POST", `/api/v2/queries/${saved._id}`, { parameters: { topic: "mugs" } })
assert.deepEqual(data, [{ title: "About mugs", url: "https://example.com/", description: "D" }])

const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1400, height: 900 } })
try {
  await page.goto(`${SITE}/builder/auth/login`)
  await page.locator('input[type="email"], input[name="username"], input').first().fill(login.username)
  await page.locator('input[type="password"]').fill(login.password)
  await page.keyboard.press("Enter")
  await page.waitForURL(url => !url.pathname.includes("/auth"))
  await page.goto(`${SITE}/builder/workspace/${appId}/data/query/${saved._id}`)
  await page.getByText("Search for").first().waitFor({ timeout: 60_000 })
  await page.screenshot({ path: "budibase.png" })
} catch (error) {
  await page.screenshot({ path: "budibase.png" }).catch(() => {})
  throw error
} finally {
  await browser.close()
}
console.log("ok: installed in a real Budibase; the key check and all five queries work")
