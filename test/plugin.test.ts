import assert from "node:assert/strict"
import { createRequire } from "node:module"
import { test } from "node:test"

// The built file, loaded the way Budibase loads it.
const { integration: Automatio, schema } = createRequire(import.meta.url)("../dist/plugin.min.js")

type Call = { url: string; body: Record<string, unknown> | undefined; key: string }
function answerWith(status: number, body: unknown): Call[] {
  const calls: Call[] = []
  globalThis.fetch = async (url, init) => {
    const headers = init?.headers as Record<string, string>
    calls.push({ url: String(url), body: init?.body ? JSON.parse(String(init.body)) : undefined, key: headers.authorization ?? "" })
    return new Response(JSON.stringify(body), { status })
  }
  return calls
}

test("every query of the schema has a method", () => {
  for (const verb of Object.keys(schema.schema.query)) assert.equal(typeof Automatio.prototype[verb], "function", verb)
})

test("a search leaves an empty country out", async () => {
  const calls = answerWith(200, { success: true, data: { results: [{ title: "T", url: "https://example.com", description: "D" }] } })
  const rows = await new Automatio({ apiKey: " made-up-key " }).search({ query: "mugs", country: "" })
  assert.deepEqual(rows, [{ title: "T", url: "https://example.com", description: "D" }])
  assert.deepEqual(calls, [{ url: "https://automatio.ai/api/v1/tools/web_search", body: { query: "mugs" }, key: "Bearer made-up-key" }])
})

test("a task gets the caller's own key, or a new one each time", async () => {
  const calls = answerWith(202, { jobId: "job-1", status: "running", creditsSpent: 0 })
  const plugin = new Automatio({ apiKey: "made-up-key" })
  await plugin.startTask({ goal: "Do it", idempotencyKey: "row-12345678" })
  await plugin.startTask({ goal: "Do it" })
  await plugin.startTask({ goal: "Do it" })
  const keys = calls.map(c => c.body?.idempotencyKey)
  assert.equal(keys[0], "row-12345678")
  assert.equal(new Set(keys).size, 3)
})

test("an empty required field never reaches the API", () => {
  const calls = answerWith(200, {})
  const plugin = new Automatio({ apiKey: "made-up-key" })
  assert.throws(() => plugin.getTask({ id: "  " }), /Id of the task is empty/)
  assert.equal(calls.length, 0)
})

test("the connection check says why a key does not work", async () => {
  answerWith(401, { error: "Invalid API key" })
  assert.deepEqual(await new Automatio({ apiKey: "made-up-key" }).testConnection(), { connected: false, error: "Invalid API key" })
  answerWith(200, { ok: true })
  assert.deepEqual(await new Automatio({ apiKey: "made-up-key" }).testConnection(), { connected: true })
})
