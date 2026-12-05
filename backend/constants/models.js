const DEFAULT_MODEL = "x-ai/grok-4.3";

const SUPPORTED_MODELS = [
  {
    id: "x-ai/grok-4.3",
    label: "Grok 4.3 (recommended)",
    description: "Balanced speed and quality; works well with ~1–2k max tokens.",
  },
  {
    id: "x-ai/grok-4.7",
    label: "Grok 4.7",
    description:
      "Flagship model; uses many tokens on internal reasoning — prefer 4096+ max tokens.",
  },
  {
    id: "x-ai/grok-4.20",
    label: "Grok 4.20",
    description: "Latest reasoning-focused Grok when you want deeper analysis.",
  },
];

function resolveModel(requested) {
  if (typeof requested === "string" && requested.trim()) {
    return requested.trim();
  }
  return DEFAULT_MODEL;
}

module.exports = { DEFAULT_MODEL, SUPPORTED_MODELS, resolveModel };