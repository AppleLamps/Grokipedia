const DEFAULT_MODEL = "x-ai/grok-4.7";

const SUPPORTED_MODELS = [
  {
    id: "x-ai/grok-4.7",
    label: "Grok 4.7 (recommended)",
    description: "Flagship model for knowledge work and long-form writing.",
  },
  {
    id: "x-ai/grok-4-fast",
    label: "Grok 4 Fast",
    description: "Lower latency and cost; good for quick passes.",
  },
  {
    id: "x-ai/grok-4.20",
    label: "Grok 4.20",
    description: "Newer reasoning model when you want deeper analysis.",
  },
];

function resolveModel(requested) {
  if (typeof requested === "string" && requested.trim()) {
    return requested.trim();
  }
  return DEFAULT_MODEL;
}

module.exports = { DEFAULT_MODEL, SUPPORTED_MODELS, resolveModel };