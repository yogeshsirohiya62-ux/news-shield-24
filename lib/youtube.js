const { URL } = require("node:url");

const WATCH_PAGE_HEADERS = {
  "accept-language": "en-US,en;q=0.9",
  "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36"
};

const PLAYER_RESPONSE_MARKERS = [
  "var ytInitialPlayerResponse = ",
  "window['ytInitialPlayerResponse'] = ",
  "window[\"ytInitialPlayerResponse\"] = ",
  "ytInitialPlayerResponse = "
];

function extractVideoId(input) {
  const raw = String(input || "").trim();

  if (!raw) {
    return "";
  }

  if (/^[a-zA-Z0-9_-]{11}$/.test(raw)) {
    return raw;
  }

  let parsed;

  try {
    parsed = new URL(raw);
  } catch (error) {
    return "";
  }

  const host = parsed.hostname.toLowerCase().replace(/^www\./, "");

  if (host === "youtu.be") {
    const shortId = parsed.pathname.split("/").filter(Boolean)[0];
    return /^[a-zA-Z0-9_-]{11}$/.test(shortId || "") ? shortId : "";
  }

  if (!host.endsWith("youtube.com")) {
    return "";
  }

  if (parsed.pathname === "/watch") {
    const watchId = parsed.searchParams.get("v") || "";
    return /^[a-zA-Z0-9_-]{11}$/.test(watchId) ? watchId : "";
  }

  const pathSegments = parsed.pathname.split("/").filter(Boolean);
  const candidate = pathSegments.length > 1 && ["embed", "shorts", "live", "v"].includes(pathSegments[0])
    ? pathSegments[1]
    : "";

  return /^[a-zA-Z0-9_-]{11}$/.test(candidate || "") ? candidate : "";
}

function normalizeYoutubeUrl(videoId) {
  return `https://www.youtube.com/watch?v=${videoId}`;
}

function extractJsonAfterMarker(text, marker) {
  const markerIndex = text.indexOf(marker);

  if (markerIndex === -1) {
    return null;
  }

  const jsonStart = text.indexOf("{", markerIndex + marker.length);

  if (jsonStart === -1) {
    return null;
  }

  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let index = jsonStart; index < text.length; index += 1) {
    const character = text[index];

    if (escaped) {
      escaped = false;
      continue;
    }

    if (character === "\\") {
      escaped = true;
      continue;
    }

    if (character === "\"") {
      inString = !inString;
      continue;
    }

    if (inString) {
      continue;
    }

    if (character === "{") {
      depth += 1;
    } else if (character === "}") {
      depth -= 1;

      if (depth === 0) {
        return text.slice(jsonStart, index + 1);
      }
    }
  }

  return null;
}

function extractPlayerResponse(html) {
  for (const marker of PLAYER_RESPONSE_MARKERS) {
    const jsonText = extractJsonAfterMarker(html, marker);

    if (!jsonText) {
      continue;
    }

    try {
      return JSON.parse(jsonText);
    } catch (error) {
      continue;
    }
  }

  return null;
}

function getTrackLabel(track) {
  if (!track || !track.name) {
    return "";
  }

  if (track.name.simpleText) {
    return track.name.simpleText;
  }

  if (Array.isArray(track.name.runs)) {
    return track.name.runs.map((entry) => entry.text).join("").trim();
  }

  return "";
}

function scoreTrack(track) {
  const languageCode = String(track.languageCode || "").toLowerCase();
  const label = getTrackLabel(track).toLowerCase();
  const isAuto = track.kind === "asr" || label.includes("auto");

  let score = 0;

  if (languageCode.startsWith("en")) {
    score += 8;
  }

  if (label.includes("english")) {
    score += 5;
  }

  if (!isAuto) {
    score += 3;
  }

  if (track.baseUrl) {
    score += 1;
  }

  return score;
}

function selectCaptionTrack(tracks = []) {
  if (!tracks.length) {
    return null;
  }

  return [...tracks].sort((left, right) => scoreTrack(right) - scoreTrack(left))[0];
}

function decodeXmlEntities(value) {
  return String(value || "")
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, "\"")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#10;/g, " ")
    .replace(/&#13;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function parseTranscriptXml(xml) {
  const segments = [];
  const pattern = /<text\b([^>]*)>([\s\S]*?)<\/text>/g;
  let match = pattern.exec(xml);

  while (match) {
    const attributes = match[1] || "";
    const rawText = match[2] || "";
    const startMatch = attributes.match(/\bstart="([^"]+)"/);
    const durationMatch = attributes.match(/\bdur="([^"]+)"/);
    const cleanText = decodeXmlEntities(rawText.replace(/<[^>]+>/g, " "));

    if (cleanText) {
      segments.push({
        start: Number(startMatch ? startMatch[1] : 0) || 0,
        duration: Number(durationMatch ? durationMatch[1] : 0) || 0,
        text: cleanText
      });
    }

    match = pattern.exec(xml);
  }

  return segments;
}

function countWords(text) {
  const cleanText = String(text || "").trim();

  if (!cleanText) {
    return 0;
  }

  return cleanText.split(/\s+/).length;
}

async function fetchOEmbed(canonicalUrl, fetchImpl) {
  const oembedUrl = `https://www.youtube.com/oembed?url=${encodeURIComponent(canonicalUrl)}&format=json`;

  try {
    const response = await fetchImpl(oembedUrl, {
      headers: WATCH_PAGE_HEADERS,
      signal: AbortSignal.timeout(6000)
    });

    if (!response.ok) {
      return null;
    }

    return await response.json();
  } catch (error) {
    return null;
  }
}

async function fetchYoutubeTranscript(inputUrl, options = {}) {
  const fetchImpl = options.fetchImpl || fetch;
  const warnings = [];
  const videoId = extractVideoId(inputUrl);

  if (!videoId) {
    return {
      success: false,
      error: "Enter a valid YouTube video URL."
    };
  }

  const canonicalUrl = normalizeYoutubeUrl(videoId);
  const oembedData = await fetchOEmbed(canonicalUrl, fetchImpl);

  let pageHtml = "";

  try {
    const response = await fetchImpl(canonicalUrl, {
      headers: WATCH_PAGE_HEADERS,
      signal: AbortSignal.timeout(10000)
    });

    if (!response.ok) {
      return {
        success: false,
        error: "The YouTube page could not be fetched right now."
      };
    }

    pageHtml = await response.text();
  } catch (error) {
    return {
      success: false,
      error: "The YouTube page could not be fetched right now."
    };
  }

  const playerResponse = extractPlayerResponse(pageHtml);
  const videoDetails = playerResponse && playerResponse.videoDetails ? playerResponse.videoDetails : {};
  const video = {
    videoId,
    url: canonicalUrl,
    title: oembedData && oembedData.title ? oembedData.title : videoDetails.title || "YouTube video",
    channelName: oembedData && oembedData.author_name ? oembedData.author_name : videoDetails.author || "Unknown channel",
    thumbnailUrl: oembedData && oembedData.thumbnail_url
      ? oembedData.thumbnail_url
      : `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
    durationSeconds: Number(videoDetails.lengthSeconds) || 0,
    captionLabel: "",
    captionLanguage: "",
    transcriptWordCount: 0
  };

  if (!playerResponse) {
    return {
      success: false,
      error: "The video page loaded, but its transcript metadata could not be parsed.",
      video,
      warnings
    };
  }

  const tracks = (((playerResponse.captions || {}).playerCaptionsTracklistRenderer || {}).captionTracks) || [];
  const selectedTrack = selectCaptionTrack(tracks);

  if (!selectedTrack || !selectedTrack.baseUrl) {
    return {
      success: false,
      error: "No captions were available for this video. Try a video with subtitles enabled.",
      video,
      warnings
    };
  }

  const captionLabel = getTrackLabel(selectedTrack);
  video.captionLabel = captionLabel || "Transcript track";
  video.captionLanguage = selectedTrack.languageCode || "";

  let transcriptXml = "";

  try {
    const transcriptUrl = new URL(selectedTrack.baseUrl);

    if (!transcriptUrl.searchParams.has("fmt")) {
      transcriptUrl.searchParams.set("fmt", "srv3");
    }

    const response = await fetchImpl(transcriptUrl.toString(), {
      headers: WATCH_PAGE_HEADERS,
      signal: AbortSignal.timeout(10000)
    });

    if (!response.ok) {
      return {
        success: false,
        error: "The caption track was found, but the transcript could not be downloaded.",
        video,
        warnings
      };
    }

    transcriptXml = await response.text();
  } catch (error) {
    return {
      success: false,
      error: "The caption track was found, but the transcript could not be downloaded.",
      video,
      warnings
    };
  }

  const transcriptSegments = parseTranscriptXml(transcriptXml);

  if (!transcriptSegments.length) {
    return {
      success: false,
      error: "The transcript was downloaded, but no readable caption lines were found.",
      video,
      warnings
    };
  }

  const transcriptText = transcriptSegments.map((segment) => segment.text).join(" ").replace(/\s+/g, " ").trim();
  video.transcriptWordCount = countWords(transcriptText);

  if (!oembedData) {
    warnings.push("Video metadata came from the watch page because oEmbed did not respond.");
  }

  if (selectedTrack.kind === "asr") {
    warnings.push("This video appears to use auto-generated captions, so minor transcript errors are possible.");
  }

  return {
    success: true,
    video,
    transcriptText,
    transcriptSegments,
    warnings
  };
}

module.exports = {
  decodeXmlEntities,
  extractJsonAfterMarker,
  extractVideoId,
  fetchYoutubeTranscript,
  normalizeYoutubeUrl,
  parseTranscriptXml,
  selectCaptionTrack
};
