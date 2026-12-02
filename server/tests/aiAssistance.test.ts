import assert from "node:assert/strict";
import test from "node:test";
import {
  AI_SYSTEM_PROMPT,
  AiConfigurationError,
  getAiAvailability,
  getAiProvider,
  OpenAiCompatibleProvider,
  resolveChatCompletionsEndpoint
} from "../src/aiAssistance";

test("AI stays disabled until an endpoint and model are configured", () => {
  assert.deepEqual(getAiAvailability({}), { enabled: false, reason: "not_configured" });
  assert.deepEqual(getAiAvailability({ AI_MODEL: "model-name" }), {
    enabled: false,
    reason: "invalid_configuration"
  });
  assert.throws(
    () => getAiProvider({ AI_API_URL: "https://ai.example/v1/chat/completions" }),
    AiConfigurationError
  );
  assert.throws(() => getAiProvider({
    AI_API_URL: "https://ai.example/v1/chat/completions",
    AI_MODEL: "model-name"
  }), AiConfigurationError);
  assert.equal(getAiProvider({
    AI_API_URL: "https://ai.example/v1/chat/completions",
    AI_MODEL: "model-name",
    AI_API_KEY: "test-key"
  }) !== null, true);
});

test("AI endpoint configuration rejects insecure public URLs", () => {
  assert.throws(
    () => getAiProvider({ AI_API_URL: "http://ai.example/chat", AI_MODEL: "model-name" }),
    AiConfigurationError
  );
  assert.equal(getAiProvider({
    AI_API_URL: "http://localhost:11434/v1/chat/completions",
    AI_MODEL: "local-model"
  }) !== null, true);
  assert.deepEqual(getAiAvailability({
    AI_API_URL: "https://ai.example/v1",
    AI_MODEL: "model-name"
  }), { enabled: false, reason: "invalid_configuration" });
});

test("AI accepts either a /v1 base URL or the full chat-completions URL", () => {
  assert.equal(
    resolveChatCompletionsEndpoint("https://agentrouter.org/v1"),
    "https://agentrouter.org/v1/chat/completions"
  );
  assert.equal(
    resolveChatCompletionsEndpoint("https://agentrouter.org/v1/chat/completions"),
    "https://agentrouter.org/v1/chat/completions"
  );
  assert.throws(() => resolveChatCompletionsEndpoint("https://agentrouter.org/api"), AiConfigurationError);
});

test("OpenAI-compatible provider sends server credentials and returns generated text", async () => {
  let requestUrl = "";
  let requestHeaders: HeadersInit | undefined;
  let requestBody: Record<string, unknown> | undefined;
  const fetchStub = (async (input: RequestInfo | URL, init?: RequestInit) => {
    requestUrl = String(input);
    requestHeaders = init?.headers;
    requestBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
    return new Response(JSON.stringify({ choices: [{ message: { content: "  Human-reviewed draft.  " } }] }));
  }) as typeof fetch;
  const provider = new OpenAiCompatibleProvider(
    "https://ai.example/v1/chat/completions",
    "private-model",
    "server-secret",
    fetchStub
  );
  const result = await provider.generate([
    { role: "system", content: AI_SYSTEM_PROMPT },
    { role: "user", content: "A complaint draft" }
  ]);
  assert.equal(result, "Human-reviewed draft.");
  assert.equal(requestUrl, "https://ai.example/v1/chat/completions");
  assert.equal(new Headers(requestHeaders).get("authorization"), "Bearer server-secret");
  assert.equal(requestBody?.model, "private-model");
});

test("provider reports non-success responses without forwarding response bodies", async () => {
  const fetchStub = (async () => new Response("private provider error detail", { status: 503 })) as typeof fetch;
  const provider = new OpenAiCompatibleProvider(
    "https://ai.example/v1/chat/completions",
    "model",
    undefined,
    fetchStub
  );
  await assert.rejects(
    provider.generate([{ role: "user", content: "test" }]),
    (error: Error) => error.message === "AI service returned HTTP 503" &&
      !error.message.includes("private provider error detail")
  );
});

test("provider explains unauthorized responses without exposing provider details", async () => {
  const fetchStub = (async () => new Response("private provider error detail", { status: 401 })) as typeof fetch;
  const provider = new OpenAiCompatibleProvider(
    "https://ai.example/v1/chat/completions",
    "model",
    "server-secret",
    fetchStub
  );
  await assert.rejects(
    provider.generate([{ role: "user", content: "test" }]),
    (error: Error) => error.message === "AI provider rejected its credentials (HTTP 401). Check that the local API key is correct and active." &&
      !error.message.includes("private provider error detail") &&
      !error.message.includes("server-secret")
  );
});
