// Minimal MCP server over Streamable HTTP: stateless, JSON responses, tools only.

import { appTitle, type Candidate } from "./candidate";

const SUPPORTED = ["2025-11-25", "2025-06-18", "2025-03-26"];
export const MCP_LATEST = SUPPORTED[0]!;

export const mcpTools = (c: Candidate) => [
  {
    name: "ask_candidate",
    title: "Ask about the candidate",
    description: `Ask a question about the candidate ${c.name}: CV, experience, projects, skills, limitations. Answers only from the candidate's approved CV facts and says it does not know otherwise. Polish or English.`,
    inputSchema: {
      type: "object",
      properties: {
        question: { type: "string", description: "The question, up to 1200 characters." },
        session_id: { type: "string", description: "Optional id grouping the questions of one conversation." },
      },
      required: ["question"],
      additionalProperties: false,
    },
  },
  {
    name: "get_candidate_profile",
    title: "Candidate fact sheet",
    description: "Returns the approved fact sheet the agent answers from (no model call).",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
  },
];

export interface JsonRpcRequest { jsonrpc: "2.0"; id?: string | number | null; method: string; params?: Record<string, unknown> }

export function rpcResult(id: JsonRpcRequest["id"], result: unknown) {
  return { jsonrpc: "2.0", id: id ?? null, result };
}

export function rpcError(id: JsonRpcRequest["id"], code: number, message: string) {
  return { jsonrpc: "2.0", id: id ?? null, error: { code, message } };
}

export function initializeResult(params: Record<string, unknown> | undefined, c: Candidate) {
  const asked = typeof params?.protocolVersion === "string" ? params.protocolVersion : MCP_LATEST;
  return {
    protocolVersion: SUPPORTED.includes(asked) ? asked : MCP_LATEST,
    capabilities: { tools: { listChanged: false } },
    serverInfo: { name: "recruiter-agent", title: appTitle(c), version: "1.2.0" },
    instructions: `Use ask_candidate for questions about the candidate ${c.name}. Answers come only from the approved CV facts.`,
  };
}

export function isRpcRequest(x: unknown): x is JsonRpcRequest {
  return !!x && typeof x === "object" && (x as JsonRpcRequest).jsonrpc === "2.0" && typeof (x as JsonRpcRequest).method === "string";
}

/** A JSON-RPC response sent by the client (no method): acknowledged with 202, as the transport requires. */
export function isRpcResponse(x: unknown): boolean {
  return !!x && typeof x === "object" && (x as { jsonrpc?: unknown }).jsonrpc === "2.0"
    && !("method" in (x as object)) && ("result" in (x as object) || "error" in (x as object));
}
