// Put in front of Budibase's own plugin runner inside the test container: no key belongs in CI, so Automatio's answers
// are made here. Every query runs in a process of its own, so nothing is remembered between two calls.
globalThis.fetch = async (url, init) => {
  const json = (status, body) => new Response(JSON.stringify(body), { status })
  if (!String(url).startsWith("https://automatio.ai/api/v1/")) throw new Error(`Unexpected address ${url}`)
  if (init.headers.authorization !== "Bearer made-up-key") return json(401, { error: "Invalid API key" })
  const path = String(url).slice("https://automatio.ai/api/v1".length)
  const body = init.body && JSON.parse(init.body)
  if (path === "/me") return json(200, { ok: true })
  if (path === "/tools/web_search") {
    return json(200, { success: true, data: { results: [{ title: `About ${body.query}`, url: "https://example.com/", description: "D" }] } })
  }
  if (path === "/tools/web_read_url") return json(200, { success: true, data: { url: body.url, title: "Example", content: "Words" } })
  if (path === "/tools/web_screenshot") {
    return json(200, { success: true, data: { screenshotUrl: `https://example.com/${body.fullPage}.png`, expiresAt: "2027-01-01" } })
  }
  if (path === "/agent") return json(202, { jobId: `job-${body.idempotencyKey}`, status: "running", creditsSpent: 0 })
  return json(200, { jobId: path.split("/").at(-1), status: "completed", result: "A mug for tests.", creditsSpent: 7 })
}
