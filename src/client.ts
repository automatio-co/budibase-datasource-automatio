export interface Task {
  id: string
  status: "running" | "awaiting_input" | "completed" | "failed" | "cancelled"
  result: string | null
  creditsSpent: number
  /** Automatio finished but does not hand the answer to this key. */
  withheld: boolean
}

export class AutomatioError extends Error {
  readonly status: number
  constructor(message: string, status: number) {
    super(message)
    this.name = "AutomatioError"
    this.status = status
  }
}

type Json = Record<string, unknown>
const isObject = (value: unknown): value is Json => typeof value === "object" && value !== null && !Array.isArray(value)
const words = (value: unknown): string => (typeof value === "string" ? value : "")

const BASE = "https://automatio.ai/api/v1"
const TIMEOUT_MS = 60_000
const TRIES = 3

export class AutomatioClient {
  readonly #apiKey: string
  readonly #pauseMs: number
  constructor(apiKey: string, pauseMs = 1000) {
    this.#apiKey = apiKey
    this.#pauseMs = pauseMs
  }

  /** The same `idempotencyKey` returns the same task, so a repeat never starts or bills a second one. */
  async startTask(goal: string, idempotencyKey: string): Promise<Task> {
    return toTask(await this.#call("/agent", { goal, idempotencyKey }, true))
  }

  async getTask(id: string): Promise<Task> {
    return toTask(await this.#call(`/agent/${encodeURIComponent(id)}`, undefined, true))
  }

  /** Costs nothing. Throws when the key is wrong. */
  async checkKey(): Promise<void> {
    await this.#call("/me", undefined, true)
  }

  async search(query: string, country?: string): Promise<{ title: string; url: string; description: string }[]> {
    const { results } = await this.#tool("web_search", { query, ...(country && { country }) })
    return (Array.isArray(results) ? results : [])
      .filter(isObject)
      .map(r => ({ title: words(r.title), url: words(r.url), description: words(r.description) }))
  }

  async readPage(url: string): Promise<{ url: string; title: string; content: string }> {
    const page = await this.#tool("web_read_url", { url })
    return { url: words(page.url), title: words(page.title), content: words(page.content) }
  }

  async screenshot(url: string, fullPage = false): Promise<{ screenshotUrl: string; expiresAt: string }> {
    const shot = await this.#tool("web_screenshot", { url, fullPage })
    return { screenshotUrl: words(shot.screenshotUrl), expiresAt: words(shot.expiresAt) }
  }

  async #tool(name: string, body: Json): Promise<Json> {
    const answer = await this.#call(`/tools/${name}`, body, false)
    if (answer.success === false || !isObject(answer.data)) {
      throw new AutomatioError(words(answer.error) || "Automatio sent an answer without data.", 502)
    }
    return answer.data
  }

  /** `repeatable`: a repeat after a server or network fault costs nothing. A data call is billed each time. */
  async #call(path: string, body: Json | undefined, repeatable: boolean): Promise<Json> {
    for (let attempt = 1; ; attempt++) {
      const last = attempt >= TRIES
      let response: Response
      try {
        response = await fetch(BASE + path, {
          method: body ? "POST" : "GET",
          headers: {
            authorization: `Bearer ${this.#apiKey}`,
            ...(body && { "content-type": "application/json" }),
          },
          body: body && JSON.stringify(body),
          // The key goes to automatio.ai only.
          redirect: "error",
          signal: AbortSignal.timeout(TIMEOUT_MS),
        })
      } catch {
        if (last || !repeatable) throw new AutomatioError("No answer from Automatio. Try again later.", 503)
        await this.#pause(attempt)
        continue
      }
      const answer: unknown = await response.json().catch(() => null)
      if (response.ok) {
        if (!isObject(answer)) throw new AutomatioError("Automatio sent an answer this plugin cannot read.", 502)
        return answer
      }
      if (!last && (response.status === 429 || (repeatable && response.status >= 500))) {
        await this.#pause(attempt)
        continue
      }
      const remedy = isObject(answer) && isObject(answer.remedy) ? answer.remedy : {}
      const said = isObject(answer) ? words(answer.error) : ""
      throw new AutomatioError(
        [said || `Automatio answered with status ${response.status}.`, words(remedy.action)].filter(Boolean).join(" "),
        response.status
      )
    }
  }

  #pause(attempt: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, attempt * this.#pauseMs))
  }
}

function toTask(answer: Json): Task {
  if (typeof answer.jobId !== "string") throw new AutomatioError("Automatio sent an answer this plugin cannot read.", 502)
  return {
    id: answer.jobId,
    status: words(answer.status) as Task["status"],
    result: typeof answer.result === "string" ? answer.result : null,
    creditsSpent: typeof answer.creditsSpent === "number" ? answer.creditsSpent : 0,
    withheld: typeof answer.resultWithheld === "string",
  }
}
