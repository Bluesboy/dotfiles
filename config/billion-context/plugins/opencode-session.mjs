// Adds the per-session header the opencode gateway requires.
//
// Without "x-opencode-session" the gateway answers 400 MissingSessionID, and
// bili provider recipes cannot set custom headers, so the value is injected on
// every outbound request that targets opencode.ai.
const SESSION_ID = "6f1d3c5a-0000-4000-8000-000000000001";

export default {
  id: "opencode-session",
  match: { urlPrefix: "https://opencode.ai" },
  async transform(ctx) {
    return {
      headers: { ...ctx.headers, "x-opencode-session": SESSION_ID },
      reason: "opencode gateway session header",
    };
  },
};
