# Workspace guidance

- This is an Uzbek-language study assistant for Harbiy Iqtisodiy Xavfsizlik, with a browser client and a small Node.js server.
- The user explicitly approved OpenAI API summaries and sending only the question-matched extracted text excerpts to the API. Never send the full original file or any unmatched material.
- AI summaries may paraphrase only facts supported by supplied excerpts. Preserve the verbatim excerpts beneath summaries with source names and page/line locations; abstain when evidence is weak or missing.
- Keep the OpenAI API key server-side in `.env`; never place it in browser code, logs, or committed files. `.env` must remain ignored.
- Clearly disclose that questions and selected excerpts go to OpenAI when AI summaries are enabled; browser materials remain local and are not uploaded as files.
- Escape all question, summary, source-name, and file content before rendering HTML.
- Verify changes in a browser and run applicable diagnostics before finishing.
