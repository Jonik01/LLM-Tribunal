// Loaded before every test file. A test can only reach a server on this computer, so no mistake can use a free call.
const realFetch = globalThis.fetch

globalThis.fetch = async (input, init) => {
  const url = new URL(input instanceof Request ? input.url : input)
  if (url.hostname !== '127.0.0.1') throw new Error(`Tests may not reach ${url.hostname}`)
  return realFetch(input, init)
}
delete process.env['OPENROUTER_API_KEY']
