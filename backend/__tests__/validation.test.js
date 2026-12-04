const { parseArticleUrl } = require("../utils/validation");

describe("parseArticleUrl", () => {
  test("accepts Wikipedia article URLs", () => {
    const result = parseArticleUrl("https://en.wikipedia.org/wiki/Elon_Musk");
    expect(result.source).toBe("wikipedia");
    expect(result.slug).toBe("Elon_Musk");
    expect(result.url).toBe("https://en.wikipedia.org/wiki/Elon_Musk");
  });

  test("accepts Grokipedia page URLs", () => {
    const result = parseArticleUrl("https://grokipedia.com/page/United_States");
    expect(result.source).toBe("grokipedia");
    expect(result.slug).toBe("United_States");
  });

  test("rejects non-encyclopedia hosts", () => {
    expect(() => parseArticleUrl("https://example.com/page/Test")).toThrow(
      /Wikipedia or Grokipedia/
    );
  });

  test("rejects Grokipedia URLs without /page/", () => {
    expect(() =>
      parseArticleUrl("https://grokipedia.com/about")
    ).toThrow(/Grokipedia page/);
  });
});