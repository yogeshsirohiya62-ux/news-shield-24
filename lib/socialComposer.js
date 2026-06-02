const { generateTextWithAI } = require("./gemini");

const OUTPUT_TYPES = new Set(["x-thread", "linkedin-post"]);

function normalizeOutputType(value) {
  const normalized = String(value || "").trim().toLowerCase();

  if (normalized === "x" || normalized === "twitter" || normalized === "twitter-thread" || normalized === "x-thread") {
    return "x-thread";
  }

  return "linkedin-post";
}

function sanitizeInput(value, maxLength) {
  if (typeof value !== "string") {
    return "";
  }

  return value.trim().replace(/\s+/g, " ").slice(0, maxLength);
}

function safeJsonParse(rawText) {
  const text = String(rawText || "").trim();

  if (!text) {
    return null;
  }

  const withoutFence = text
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  try {
    return JSON.parse(withoutFence);
  } catch (error) {
    const start = withoutFence.indexOf("{");
    const end = withoutFence.lastIndexOf("}");

    if (start === -1 || end === -1 || end <= start) {
      return null;
    }

    try {
      return JSON.parse(withoutFence.slice(start, end + 1));
    } catch (innerError) {
      return null;
    }
  }
}

function chunkText(text, maxChunkLength) {
  const source = String(text || "").trim();

  if (!source) {
    return [];
  }

  const chunks = [];
  let cursor = 0;

  while (cursor < source.length) {
    let end = Math.min(cursor + maxChunkLength, source.length);

    if (end < source.length) {
      const sentenceBoundary = source.lastIndexOf(". ", end);
      const paragraphBoundary = source.lastIndexOf("\n", end);
      const boundary = Math.max(sentenceBoundary, paragraphBoundary);

      if (boundary > cursor + Math.floor(maxChunkLength * 0.5)) {
        end = boundary + 1;
      }
    }

    chunks.push(source.slice(cursor, end).trim());
    cursor = end;
  }

  return chunks.filter(Boolean);
}

function trimToLength(text, maxLength) {
  const cleanText = String(text || "").replace(/\s+/g, " ").trim();

  if (cleanText.length <= maxLength) {
    return cleanText;
  }

  const shortened = cleanText.slice(0, Math.max(0, maxLength - 3));
  const lastSpace = shortened.lastIndexOf(" ");
  const body = lastSpace > Math.floor(maxLength * 0.55)
    ? shortened.slice(0, lastSpace)
    : shortened;

  return `${body.trim()}...`;
}

function normalizeThreadPosts(posts) {
  const rawPosts = Array.isArray(posts)
    ? posts
    : typeof posts === "string"
      ? posts.split(/\n{2,}/)
      : [];

  const cleaned = rawPosts
    .map((post) => String(post || "").replace(/^\s*[-*]\s*/, "").trim())
    .filter(Boolean);

  return cleaned.map((post, index, collection) => {
    const prefix = `${index + 1}/${collection.length} `;
    const body = post.replace(/^\s*\d+\s*\/\s*\d*\s*/, "").trim();
    return `${prefix}${trimToLength(body, 280 - prefix.length)}`;
  });
}

function normalizeTakeaways(takeaways) {
  const list = Array.isArray(takeaways)
    ? takeaways
    : typeof takeaways === "string"
      ? takeaways.split(/\n+/)
      : [];

  return list
    .map((item) => String(item || "").replace(/^\s*[-*]\s*/, "").trim())
    .filter(Boolean)
    .slice(0, 6);
}

function buildSummarizePrompt(video, chunkTextValue, index, totalChunks) {
  return [
    "You are distilling a transcript chunk from a long YouTube video.",
    `Video title: "${video.title}"`,
    `Channel: ${video.channelName}`,
    `Chunk: ${index + 1} of ${totalChunks}`,
    "Return 6-8 concise bullets that preserve the strongest claims, examples, steps, and memorable phrases.",
    "Do not invent facts or quotes.",
    "",
    "Transcript chunk:",
    chunkTextValue
  ].join("\n");
}

async function prepareSourceMaterial(transcriptText, video) {
  const cleanTranscript = String(transcriptText || "").trim();

  if (!cleanTranscript) {
    return "";
  }

  if (cleanTranscript.length <= 60000) {
    return cleanTranscript;
  }

  const chunkLength = Math.max(16000, Math.ceil(cleanTranscript.length / 8));
  const chunks = chunkText(cleanTranscript, chunkLength);
  const summaries = [];

  for (let index = 0; index < chunks.length; index += 1) {
    const result = await generateTextWithAI(buildSummarizePrompt(video, chunks[index], index, chunks.length));

    if (!result.success) {
      return cleanTranscript.slice(0, 60000);
    }

    summaries.push(`Chunk ${index + 1} notes:\n${result.text.trim()}`);
  }

  return [
    `Transcript digest for "${video.title}" by ${video.channelName}.`,
    `This digest was generated from ${chunks.length} transcript sections.`,
    "",
    summaries.join("\n\n")
  ].join("\n");
}

function buildOutputPrompt({ video, sourceMaterial, outputType, tone, audience }) {
  const isThread = outputType === "x-thread";
  const outputInstructions = isThread
    ? [
        "Create a punchy X thread.",
        "Write 6 to 10 posts.",
        "Each post must stay under 260 characters before numbering.",
        "Post 1 needs a sharp hook.",
        "The final post should include a practical takeaway or CTA.",
        "Return JSON only in this shape:",
        "{\"title\":\"...\",\"hook\":\"...\",\"summary\":\"...\",\"posts\":[\"...\"],\"callToAction\":\"...\"}"
      ]
    : [
        "Create a polished LinkedIn post.",
        "Use a strong opening line, short paragraphs, and readable spacing.",
        "Keep the post under 2200 characters.",
        "End with a light CTA or conversation prompt.",
        "Return JSON only in this shape:",
        "{\"title\":\"...\",\"hook\":\"...\",\"summary\":\"...\",\"post\":\"...\",\"takeaways\":[\"...\"],\"callToAction\":\"...\"}"
      ];

  return [
    "You are an expert social media strategist for long-form video content.",
    "Turn the source material into a platform-native post without inventing facts.",
    "Preserve the real claims, examples, and sequence of ideas from the transcript.",
    "Do not mention that you are summarizing a transcript.",
    `Platform: ${isThread ? "X thread" : "LinkedIn post"}`,
    `Tone: ${tone}`,
    `Audience: ${audience}`,
    `Video title: "${video.title}"`,
    `Channel: ${video.channelName}`,
    "",
    ...outputInstructions,
    "",
    "Source material:",
    sourceMaterial
  ].join("\n");
}

async function repairThreadLengths(posts, video, tone, audience) {
  const prompt = [
    "Rewrite the following X thread posts so every post stays under 260 characters before numbering.",
    "Keep the meaning and ordering intact.",
    `Video title: "${video.title}"`,
    `Tone: ${tone}`,
    `Audience: ${audience}`,
    "Return JSON only in this shape:",
    "{\"posts\":[\"...\",\"...\"]}",
    "",
    posts.map((post, index) => `Post ${index + 1}: ${post}`).join("\n")
  ].join("\n");

  const result = await generateTextWithAI(prompt);

  if (!result.success) {
    return normalizeThreadPosts(posts);
  }

  const parsed = safeJsonParse(result.text);
  return parsed && Array.isArray(parsed.posts) ? normalizeThreadPosts(parsed.posts) : normalizeThreadPosts(posts);
}

async function composeSocialPostFromTranscript(input = {}) {
  const outputType = normalizeOutputType(input.outputType);
  const tone = sanitizeInput(input.tone, 80) || "clear, engaging, and credible";
  const audience = sanitizeInput(input.audience, 120) || "busy professionals who want the key ideas fast";
  const video = input.video || {};
  const transcriptText = String(input.transcriptText || "").trim();

  if (!OUTPUT_TYPES.has(outputType)) {
    return {
      success: false,
      error: "Unsupported output type."
    };
  }

  if (!transcriptText) {
    return {
      success: false,
      error: "No transcript text was available for generation."
    };
  }

  const sourceMaterial = await prepareSourceMaterial(transcriptText, video);
  const generation = await generateTextWithAI(buildOutputPrompt({
    video,
    sourceMaterial,
    outputType,
    tone,
    audience
  }));

  if (!generation.success) {
    return generation;
  }

  const parsed = safeJsonParse(generation.text);

  if (!parsed) {
    return {
      success: false,
      error: "The AI returned an unexpected format."
    };
  }

  if (outputType === "x-thread") {
    let threadPosts = normalizeThreadPosts(parsed.posts || parsed.thread || []);

    if (!threadPosts.length) {
      return {
        success: false,
        error: "The AI did not return a usable X thread."
      };
    }

    if (threadPosts.some((post) => post.length > 280)) {
      threadPosts = await repairThreadLengths(threadPosts, video, tone, audience);
    }

    return {
      success: true,
      outputType,
      title: sanitizeInput(parsed.title, 140) || video.title || "X Thread",
      hook: sanitizeInput(parsed.hook, 280) || threadPosts[0],
      summary: sanitizeInput(parsed.summary, 300) || "",
      callToAction: sanitizeInput(parsed.callToAction, 280) || threadPosts[threadPosts.length - 1],
      threadPosts,
      fullText: threadPosts.join("\n\n"),
      sourcePreview: trimToLength(sourceMaterial, 800),
      model: generation.model,
      warnings: []
    };
  }

  const post = trimToLength(parsed.post || parsed.content || "", 2200);

  if (!post) {
    return {
      success: false,
      error: "The AI did not return a usable LinkedIn post."
    };
  }

  return {
    success: true,
    outputType,
    title: sanitizeInput(parsed.title, 140) || video.title || "LinkedIn Post",
    hook: sanitizeInput(parsed.hook, 220) || "",
    summary: sanitizeInput(parsed.summary, 300) || "",
    callToAction: sanitizeInput(parsed.callToAction, 220) || "",
    linkedinPost: post,
    takeaways: normalizeTakeaways(parsed.takeaways),
    fullText: post,
    sourcePreview: trimToLength(sourceMaterial, 800),
    model: generation.model,
    warnings: []
  };
}

module.exports = {
  chunkText,
  composeSocialPostFromTranscript,
  normalizeOutputType,
  safeJsonParse
};
