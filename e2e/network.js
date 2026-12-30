// The smallest datasource plugin that calls a server, started with the flags Budibase starts plugins with.
fetch("https://example.com").then(
  response => console.log("example.com answered with status", response.status),
  error => console.log("no network:", error.cause?.code, error.cause?.message)
)
