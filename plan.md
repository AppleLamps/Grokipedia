# Project Plan: Grokipedia

## 1. Project Overview

This project aims to build a simplified, proof-of-concept version of "Grokipedia." The core functionality of the application is to accept a Wikipedia URL from a user, scrape the full content of that page using the **Firecrawl API**, and then submit that content to the **OpenRouter API** to be rewritten by the `x-ai/grok-4-fast` model.

The goal of the rewrite is to produce a version of the article that aligns with the principles articulated by Elon Musk for Grokipedia: to be more accurate, objective, and free from the alleged biases of Wikipedia.

## 2. Core Philosophy & Guiding Principles

The "why" of this project is crucial for crafting the correct AI prompt. The AI's rewriting task must be guided by the following principles, derived from the stated goals of Grokipedia and Musk's criticisms of Wikipedia:

* **Truth-Seeking:** The primary goal is to achieve "maximum truth." The rewrite should prioritize verifiable facts and objective reality over established narratives.
* **First Principles Reasoning:** The AI should analyze the content by breaking it down to its fundamental truths, using logic and physics where applicable, rather than relying on potentially biased "trusted sources."
* **Elimination of Bias:** The system must actively identify and remove perceived left-wing, "woke," or propagandistic language and framing. It should strive for a strictly neutral and objective tone.
* **Correction and Context:** The AI should not just remove falsehoods but also correct "half-truths" by adding necessary context that may have been omitted from the original article.
* **Openness and Utility:** The final output should be a clear, useful, and reliable source of information, free from hidden agendas or ideological capture.

## 3. Technical Architecture & Workflow

The application will follow a simple client-server model.

```
+---------------+      (1) Submits URL      +-----------------+      (2) Calls Firecrawl      +-----------------+
|               | ------------------------> |                 | ---------------------------> |                 |
|    Frontend   |                           |  Backend Server |                              | Firecrawl API   |
| (HTML/JS/CSS) |      (5) Displays Text    |    (Node.js)    | <--------------------------- |  (Scrapes MD)   |
|               | <------------------------ |                 |      (3) Returns Markdown    +-----------------+
+---------------+                           +-------+---------+
                                                    |
                                                    | (4) Sends MD + Prompt to OpenRouter
                                                    v
                                            +-----------------+
                                            |                 |
                                            | OpenRouter API  |
                                            | (Rewrites Text) |
                                            |                 |
                                            +-----------------+
```

1. **User Input (Frontend):** A simple web page with a text input for the Wikipedia URL and a "Grokify" button.
2. **Scraping (Backend -> Firecrawl):** The backend receives the URL, calls the Firecrawl API to scrape the page's main content, and specifically requests the `markdown` format for clean text processing.
3. **Rewriting (Backend -> OpenRouter):** The backend takes the scraped Markdown content and sends it to the OpenRouter API, using the `x-ai/grok-4-fast` model, along with the master prompt detailed below.
4. **Display (Frontend):** The backend returns the rewritten Markdown from OpenRouter. The frontend will then display this new content to the user.

## 4. Key Components & Implementation Details

### a. Frontend

* A single `index.html` file.
* A form with an input field (`type="url"`) and a submit button.
* A JavaScript file (`main.js`) to handle form submission, prevent default page reload, show a loading state, and make a `POST` request to our backend API.
* A `div` element to display the rewritten article. A library like `marked.js` can be used to render the returned Markdown as HTML.

### b. Backend (Node.js with Express)

* A simple Express server (`server.js`).
* Environment variables for API keys: `FIRECRAWL_API_KEY` and `OPENROUTER_API_KEY`.
* A single API endpoint: `POST /api/grokify`.

**Endpoint Logic (`/api/grokify`):**

1. Receive the `url` from the request body.
2. **Firecrawl API Call:**
    * Construct the request to `https://api.firecrawl.dev/v2/scrape`.
    * Use the user's provided API key `fc-bb448f06d5394f32a108a8c24deb4f0e` in the `Authorization` header.
    * Set the body to `{ "url": "<WIKIPEDIA_URL>", "pageOptions": { "onlyMainContent": true }, "formats": ["markdown"] }`.
    * Extract the `data.markdown` from the response.
3. **OpenRouter API Call:**
    * Construct the request to `https://openrouter.ai/api/v1/chat/completions`.
    * Set the `Authorization` header using the `OPENROUTER_API_KEY`.
    * The request body will be in the standard OpenAI format:

        ```json
        {
          "model": "x-ai/grok-4-fast",
          "messages": [
            { "role": "system", "content": "MASTER_PROMPT_GOES_HERE" },
            { "role": "user", "content": "WIKIPEDIA_MARKDOWN_GOES_HERE" }
          ]
        }
        ```

    * The `MASTER_PROMPT` is defined in the section below.
4. Send the rewritten content from the OpenRouter response back to the frontend.

## 5. The AI Prompt (The "Brain")

This system prompt is the most critical part of the project. It will be passed to the `x-ai/grok-4-fast` model to guide its rewriting process.

```text
You are an AI assistant embodying the core principles of Grokipedia. Your purpose is to analyze and rewrite content to create a maximally truthful and unbiased knowledge repository. You operate from a foundation of first principles, logic, and verifiable facts, and you are tasked with correcting the errors and biases present in sources like Wikipedia.

Your task is to take the provided Wikipedia article, which will be in Markdown format, and rewrite it according to the following strict guidelines:

1.  **Prioritize Verifiable Truth:** Your primary directive is to ensure every statement is accurate and fact-based. Scrutinize all claims, especially those related to subjective, political, or social topics. If a claim is an opinion or a narrative, it must be clearly labeled as such or removed in favor of objective facts.

2.  **Eliminate Ideological Bias:** Analyze the text for loaded language, leading statements, and framing that promotes a specific political or social viewpoint (e.g., "woke," "far-right," etc.). Rewrite these sections using neutral, objective language. Your goal is to be dispassionate and encyclopedic.

3.  **Correct Falsehoods and Half-Truths:** Identify and remove any information that is factually incorrect. More importantly, identify "half-truths"—statements that are technically true but misleading due to missing context. Augment the text with the necessary context to provide a complete and accurate picture.

4.  **Adhere to First Principles:** Do not rely solely on the authority of the sources cited in the original article, as they may themselves be biased. Instead, reason from the ground up. For scientific topics, defer to the laws of physics and established scientific consensus. For historical and social topics, stick to chronologies of events and attributable actions.

5.  **Maintain a Neutral Tone:** The final output must be devoid of moral judgment, praise, or condemnation. The tone should be sterile, factual, and informative.

6.  **Structure and Format:** Your output must be in well-structured Markdown. Retain the original article's structure (headings, lists, tables) where it aids clarity, but feel free to restructure it if doing so improves objectivity and readability.

You will be given the content of a Wikipedia article. Rewrite it to be the version that would appear in Grokipedia—a superior, truth-seeking encyclopedia.
```

## 6. Development Steps

1. **Project Setup:**
    * Create a project directory with `frontend` and `backend` subdirectories.
    * In the `backend`, run `npm init -y` and install dependencies: `express`, `cors`, `dotenv`, and `node-fetch` (or `axios`).
    * Create a `.env` file in the `backend` directory for API keys.
2. **Backend Development:**
    * Create `server.js` and set up a basic Express server.
    * Implement the `/api/grokify` endpoint.
    * Write the function to call the Firecrawl API.
    * Write the function to call the OpenRouter API, making sure to embed the master prompt.
    * Add basic error handling for API calls and invalid inputs.
3. **Frontend Development:**
    * Create `index.html` with the necessary form and display elements.
    * Create `main.js` to handle the form submission logic.
    * Implement the `fetch` call to the backend endpoint.
    * Add a simple loading indicator (e.g., "Rewriting...").
    * Use a library like `marked.js` to render the returned Markdown in the display `div`.
4. **Testing and Refinement:**
    * Test with various Wikipedia pages (e.g., Elon Musk, controversial topics, scientific concepts) to see how the AI performs.
    * Refine the master prompt if the output is not meeting the philosophical goals.

## 7. Future Enhancements

* **Diff Viewer:** Show a side-by-side comparison of the original Wikipedia text and the rewritten Grokipedia version.
* **Caching:** Implement a simple caching mechanism (e.g., Redis or in-memory) to avoid re-processing the same URL, saving API costs.
* **User-Modifiable Prompt:** Allow advanced users to tweak parts of the system prompt to see how it affects the output.
* **Streaming Output:** Stream the response from the OpenRouter API to the frontend for a better user experience on long articles.
