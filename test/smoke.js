const assert = require("node:assert/strict");

const {
  extractJsonAfterMarker,
  extractVideoId,
  parseTranscriptXml,
  selectCaptionTrack
} = require("../lib/youtube");
const {
  chunkText,
  normalizeOutputType,
  safeJsonParse
} = require("../lib/socialComposer");

function run() {
  assert.equal(extractVideoId("https://www.youtube.com/watch?v=dQw4w9WgXcQ"), "dQw4w9WgXcQ");
  assert.equal(extractVideoId("https://youtu.be/dQw4w9WgXcQ"), "dQw4w9WgXcQ");
  assert.equal(extractVideoId("not-a-url"), "");

  const playerHtml = `
    <script>
      var ytInitialPlayerResponse = {"captions":{"playerCaptionsTracklistRenderer":{"captionTracks":[{"baseUrl":"https://example.com","languageCode":"en","name":{"simpleText":"English"}}]}}};
    </script>
  `;
  const extractedJson = extractJsonAfterMarker(playerHtml, "var ytInitialPlayerResponse = ");
  assert.ok(extractedJson && extractedJson.includes("\"captionTracks\""));

  const transcriptSegments = parseTranscriptXml(`
    <transcript>
      <text start="0.0" dur="1.5">Hello &amp; welcome</text>
      <text start="1.5" dur="2.0">This is a test</text>
    </transcript>
  `);
  assert.equal(transcriptSegments.length, 2);
  assert.equal(transcriptSegments[0].text, "Hello & welcome");

  const selectedTrack = selectCaptionTrack([
    { languageCode: "fr", baseUrl: "https://example.com/fr", name: { simpleText: "French" } },
    { languageCode: "en", baseUrl: "https://example.com/en", name: { simpleText: "English" } }
  ]);
  assert.equal(selectedTrack.languageCode, "en");

  assert.equal(normalizeOutputType("twitter"), "x-thread");
  assert.equal(normalizeOutputType("linkedin-post"), "linkedin-post");

  const parsed = safeJsonParse("```json\n{\"posts\":[\"One\",\"Two\"]}\n```");
  assert.deepEqual(parsed.posts, ["One", "Two"]);

  const chunks = chunkText("One. Two. Three. Four.", 8);
  assert.ok(chunks.length >= 2);

  console.log("Smoke tests passed.");
}

run();
