const state = {
  fileData: "",
  fileName: "",
  creatorResult: null,
  lastVerificationContext: ""
};

// --- DOM Elements ---
const verifiedList = document.getElementById("verifiedList");
const fakeList = document.getElementById("fakeList");
const sourceGrid = document.getElementById("sourceGrid");
const communityLogsGrid = document.getElementById("communityLogsGrid");
const tickerTrack = document.getElementById("tickerTrack");
const statsGrid = document.getElementById("statsGrid");
const sampleButtons = document.getElementById("sampleButtons");
const verifyForm = document.getElementById("verifyForm");
const resultPanel = document.getElementById("resultPanel");
const dropzone = document.getElementById("dropzone");
const fileInput = document.getElementById("fileInput");
const filePreviewWrap = document.getElementById("filePreviewWrap");
const fileNameLabel = document.getElementById("fileName");
const clearFileButton = document.getElementById("clearFile");
const filePreviewImage = document.getElementById("filePreviewImage");
const verifyButton = document.getElementById("verifyButton");
const newsText = document.getElementById("newsText");
const sourceUrl = document.getElementById("sourceUrl");

const creatorForm = document.getElementById("creatorForm");
const creatorResult = document.getElementById("creatorResult");
const creatorButton = document.getElementById("creatorButton");
const youtubeUrl = document.getElementById("youtubeUrl");
const outputType = document.getElementById("outputType");
const toneSelect = document.getElementById("toneSelect");
const audienceInput = document.getElementById("audienceInput");

const qaForm = document.getElementById("qaForm");
const qaInput = document.getElementById("qaInput");
const qaButton = document.getElementById("qaButton");
const qaResult = document.getElementById("qaResult");
const qaAnswerText = document.getElementById("qaAnswerText");

document.addEventListener("DOMContentLoaded", () => {
  loadDashboard();
  wireEvents();
  setInterval(silentDashboardRefresh, 60000);
});

async function silentDashboardRefresh() {
  try {
    const response = await fetch("/api/dashboard");
    const data = await response.json();

    renderStats(data.stats);
    renderTicker(data.ticker || []);
    renderNewsColumn(verifiedList, data.verified || [], "verified");
    renderNewsColumn(fakeList, data.fake || [], "fake");
    if (communityLogsGrid) renderCommunityLogs(data.recentLogs || []);
  } catch (error) {
    // Silent refresh should not interrupt the user.
  }
}

// --- API Calls ---
async function loadDashboard() {
  try {
    renderLoadingState();
    const response = await fetch("/api/dashboard");
    const data = await response.json();

    renderStats(data.stats);
    renderTicker(data.ticker || []);
    renderNewsColumn(verifiedList, data.verified || [], "verified");
    renderNewsColumn(fakeList, data.fake || [], "fake");
    renderSources(data.sources || []);
    renderSamples(data.sampleQueries || []);
    if (communityLogsGrid) renderCommunityLogs(data.recentLogs || []);
  } catch (error) {
    verifiedList.innerHTML = `<div class="empty-state">Could not load dashboard data.</div>`;
    fakeList.innerHTML = `<div class="empty-state">Could not load dashboard data.</div>`;
    sourceGrid.innerHTML = `<div class="empty-state">Trusted sources are unavailable right now.</div>`;
    if (communityLogsGrid) communityLogsGrid.innerHTML = `<div class="empty-state">Community logs unavailable.</div>`;
  }
}

async function handleVerify(event) {
  event.preventDefault();

  verifyButton.disabled = true;
  verifyButton.textContent = "Checking local database...";

  const progressLabels = [
    "Checking local database...",
    "Scanning global news networks...",
    "Analyzing context with AI...",
    "Finalizing fact-check..."
  ];

  let progressState = 0;
  const loadingInterval = setInterval(() => {
    progressState = Math.min(progressState + 1, progressLabels.length - 1);
    verifyButton.textContent = progressLabels[progressState];
  }, 1800);

  try {
    const response = await fetch("/api/verify", {
      method: "POST",
      headers: {
        "content-type": "application/json"
      },
      body: JSON.stringify({
        text: newsText.value.trim(),
        sourceUrl: sourceUrl.value.trim(),
        fileData: state.fileData,
        fileName: state.fileName
      })
    });

    const result = await response.json();
    renderResult(result);
  } catch (error) {
    resultPanel.innerHTML = `
      <div class="result-card">
        <p class="eyebrow danger">Verification Error</p>
        <h4>Request failed</h4>
        <p>The API could not process the verification request right now. Check if the server is running.</p>
      </div>
    `;
  } finally {
    clearInterval(loadingInterval);
    verifyButton.disabled = false;
    verifyButton.textContent = "Run Verification";
  }
}

async function handleRepurpose(event) {
  event.preventDefault();

  const youtubeValue = youtubeUrl ? youtubeUrl.value.trim() : "";
  if (!youtubeValue || !creatorButton) {
    return;
  }

  creatorButton.disabled = true;
  creatorButton.textContent = "Fetching transcript...";

  const progressLabels = [
    "Fetching transcript...",
    "Extracting key ideas...",
    "Drafting the post...",
    "Packaging copy buttons..."
  ];

  let progressState = 0;
  const loadingInterval = setInterval(() => {
    progressState = Math.min(progressState + 1, progressLabels.length - 1);
    creatorButton.textContent = progressLabels[progressState];
  }, 1800);

  try {
    const response = await fetch("/api/repurpose", {
      method: "POST",
      headers: {
        "content-type": "application/json"
      },
      body: JSON.stringify({
        youtubeUrl: youtubeValue,
        outputType: outputType ? outputType.value : "x-thread",
        tone: toneSelect ? toneSelect.value : "",
        audience: audienceInput ? audienceInput.value.trim() : ""
      })
    });

    const result = await response.json();

    if (!response.ok) {
      renderCreatorError(result.error || "The generator could not complete this request.", result);
      return;
    }

    renderCreatorResult(result);
  } catch (error) {
    renderCreatorError("The generator could not reach the server. Make sure the app is running.");
  } finally {
    clearInterval(loadingInterval);
    creatorButton.disabled = false;
    creatorButton.textContent = "Generate Social Post";
  }
}

// --- Event Listeners ---
function wireEvents() {
  verifyForm.addEventListener("submit", handleVerify);

  if (creatorForm) {
    creatorForm.addEventListener("submit", handleRepurpose);
  }

  if (creatorResult) {
    creatorResult.addEventListener("click", handleCreatorCopyClick);
  }

  if (qaForm) {
    qaForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      const question = qaInput.value.trim();
      if (!question) return;

      qaButton.disabled = true;
      qaButton.textContent = "Asking...";
      qaResult.classList.add("hidden");

      try {
        const response = await fetch("/api/verify", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ text: question, isQuestion: true })
        });
        const result = await response.json();

        qaAnswerText.innerHTML = escapeHtml(result.aiDetails || "Sorry, I could not find an answer to that question.");
        qaResult.classList.remove("hidden");
      } catch (error) {
        qaAnswerText.innerHTML = "An error occurred while connecting to the AI.";
        qaResult.classList.remove("hidden");
      } finally {
        qaButton.disabled = false;
        qaButton.textContent = "Ask AI";
      }
    });
  }

  dropzone.addEventListener("click", () => fileInput.click());
  dropzone.addEventListener("dragover", (event) => {
    event.preventDefault();
    dropzone.classList.add("dragover");
  });
  dropzone.addEventListener("dragleave", () => dropzone.classList.remove("dragover"));
  dropzone.addEventListener("drop", (event) => {
    event.preventDefault();
    dropzone.classList.remove("dragover");
    const file = event.dataTransfer.files[0];
    if (file) attachFile(file);
  });

  fileInput.addEventListener("change", (event) => {
    const file = event.target.files[0];
    if (file) attachFile(file);
  });

  clearFileButton.addEventListener("click", (event) => {
    event.stopPropagation();
    removeFile();
  });

  document.addEventListener("paste", (event) => {
    const fileItem = [...(event.clipboardData?.items || [])].find((item) => item.kind === "file");
    if (!fileItem) return;

    const file = fileItem.getAsFile();
    if (file) attachFile(file, "clipboard-file");
  });
}

// --- File Handling ---
function attachFile(file, fallbackName) {
  if (file.size > 15 * 1024 * 1024) {
    alert("File is too large! Please select a file under 15MB.");
    return;
  }

  const reader = new FileReader();
  reader.onload = () => {
    state.fileData = typeof reader.result === "string" ? reader.result : "";
    state.fileName = file.name || fallbackName || "uploaded-file";

    if (file.type.startsWith("image/")) {
      filePreviewImage.src = state.fileData;
      filePreviewImage.style.display = "block";
    } else {
      filePreviewImage.style.display = "none";
    }

    fileNameLabel.textContent = state.fileName;
    filePreviewWrap.classList.remove("hidden");
  };
  reader.readAsDataURL(file);
}

function removeFile() {
  state.fileData = "";
  state.fileName = "";
  fileInput.value = "";
  filePreviewImage.src = "";
  filePreviewImage.style.display = "none";
  fileNameLabel.textContent = "No file attached";
  filePreviewWrap.classList.add("hidden");
}

// --- Rendering Functions ---
function renderLoadingState() {
  verifiedList.innerHTML = `<div class="loading">Loading verified headlines...</div>`;
  fakeList.innerHTML = `<div class="loading">Loading fake-news watchlist...</div>`;
  sourceGrid.innerHTML = `<div class="loading">Loading trusted sources...</div>`;
}

function renderStats(stats = {}) {
  const entries = [
    ["Verified Stories", stats.verifiedCount || 0],
    ["Fake Claims", stats.fakeCount || 0],
    ["Trusted Sources", stats.sourceCount || 0],
    ["Checks Run", stats.checksRun || 0]
  ];

  statsGrid.innerHTML = entries.map(([label, value]) => `
    <div class="stat-card">
      <span class="stat-label">${escapeHtml(label)}</span>
      <strong>${escapeHtml(String(value))}</strong>
    </div>
  `).join("");
}

function renderTicker(items) {
  if (!items.length) {
    tickerTrack.innerHTML = "<span>No headlines available right now.</span>";
    return;
  }

  const tripledItems = [...items, ...items, ...items];

  tickerTrack.innerHTML = tripledItems
    .map((item) => `<span>${escapeHtml(item)}</span>`)
    .join("");
}

function renderNewsColumn(container, items, variant) {
  if (!items.length) {
    container.innerHTML = `<div class="empty-state">No stories available.</div>`;
    return;
  }

  container.innerHTML = items.map((item) => `
    <article class="story-card ${variant}">
      <div class="story-top">
        <span class="pill">${escapeHtml(item.category)}</span>
        <span class="pill">${escapeHtml(item.sourceName)}</span>
      </div>
      <h4>${escapeHtml(item.headline)}</h4>
      <p>${escapeHtml(item.summary)}</p>
      <div class="story-footer">
        <span class="pill">Trend ${escapeHtml(String(item.trendingScore))}</span>
        <a href="${escapeAttribute(item.sourceUrl)}" target="_blank" rel="noreferrer">Open source</a>
      </div>
    </article>
  `).join("");
}

function renderSources(items) {
  if (!items.length) {
    sourceGrid.innerHTML = `<div class="empty-state">No source registry available.</div>`;
    return;
  }

  sourceGrid.innerHTML = items.map((item) => `
    <article class="source-card">
      <div class="story-top">
        <h4>${escapeHtml(item.name)}</h4>
        <span class="pill">Trust ${escapeHtml(String(item.trustScore || item.trust_score))}</span>
      </div>
      <p>${escapeHtml(item.domain)}</p>
      <a href="${escapeAttribute(item.website)}" target="_blank" rel="noreferrer">Visit website</a>
    </article>
  `).join("");
}

function renderCommunityLogs(logs) {
  if (!logs.length) {
    communityLogsGrid.innerHTML = `<div class="empty-state">No recent queries found.</div>`;
    return;
  }

  communityLogsGrid.innerHTML = logs.map((log) => {
    let verdictClass = "unverified";
    const upperVerdict = String(log.verdict).toUpperCase();
    if (upperVerdict === "VERIFIED" || upperVerdict.includes("TRUE")) verdictClass = "verified";
    else if (upperVerdict === "FAKE" || upperVerdict.includes("FALSE")) verdictClass = "fake";

    return `
      <article class="source-card">
        <div class="story-top">
          <h4 style="font-size: 1rem; line-height: 1.4;">"${escapeHtml(log.submitted_text)}"</h4>
        </div>
        <div style="margin-top: 10px; display: flex; justify-content: space-between; align-items: center;">
          <span class="pill" style="background: var(--${verdictClass === "verified" ? "success" : verdictClass === "fake" ? "danger" : "paper"}); color: var(--${verdictClass === "verified" || verdictClass === "fake" ? "paper" : "ink"}); font-weight: bold;">
            ${escapeHtml(log.verdict)}
          </span>
          <span style="font-size: 0.8rem; color: var(--muted);">${new Date(log.created_at).toLocaleDateString()}</span>
        </div>
      </article>
    `;
  }).join("");
}

function renderSamples(items) {
  sampleButtons.innerHTML = items.map((item) => `
    <button
      type="button"
      class="sample-button"
      data-text="${escapeAttribute(item.text)}"
      data-url="${escapeAttribute(item.sourceUrl)}"
    >
      ${escapeHtml(item.label)}
    </button>
  `).join("");

  sampleButtons.querySelectorAll(".sample-button").forEach((button) => {
    button.addEventListener("click", () => {
      newsText.value = button.dataset.text || "";
      sourceUrl.value = button.dataset.url || "";
      newsText.focus();
    });
  });
}

function renderResult(result) {
  let verdictClass = "unverified";
  const displayLabel = result.statusLabel || result.verdict;
  const upperVerdict = String(result.verdict).toUpperCase();

  if (displayLabel === "Verified News" || upperVerdict === "VERIFIED" || upperVerdict.includes("TRUE")) {
    verdictClass = "verified";
  } else if (displayLabel === "Confirmed Fake" || upperVerdict === "FAKE" || upperVerdict.includes("FALSE")) {
    verdictClass = "fake";
  }

  const sourceStatus = result.sourceCheck?.status || "not_provided";
  const sourceCopy = sourceStatus === "trusted"
    ? "Trusted source linked in database"
    : sourceStatus === "untrusted"
      ? "Source is outside the trusted registry"
      : sourceStatus === "fetch_failed"
        ? "Website could not be checked live"
        : sourceStatus === "blocked"
          ? "Unsafe source URL blocked"
          : sourceStatus === "invalid"
            ? "Source URL is invalid"
            : "No source URL provided";

  let reasonsHTML = "";
  if (result.aiDetails) {
    reasonsHTML += `<p class="ai-explanation" style="font-size: 1.05rem; line-height: 1.5; margin-bottom: 1rem;"><strong>AI Analysis:</strong> ${escapeHtml(result.aiDetails)}</p>`;
  }

  if (result.reasons && result.reasons.length > 0) {
    reasonsHTML += `<ul>${result.reasons.map((reason) => `<li>${escapeHtml(reason)}</li>`).join("")}</ul>`;
  } else if (!result.aiDetails && result.notes) {
    reasonsHTML += `<p>${escapeHtml(result.notes)}</p>`;
  } else if (!result.aiDetails) {
    reasonsHTML += `<p>No additional details available.</p>`;
  }

  state.lastVerificationContext = `Claim: ${result.submitted?.text || "Unknown"}\nAnalysis: ${result.aiDetails || result.notes || ""}`;
  let followupHTML = `
    <div class="result-block followup-block" style="grid-column: span 2; margin-top: 1.5rem; background: var(--surface); padding: 1.5rem; border-radius: 8px; border: 1px solid var(--line);">
      <h5 style="margin-bottom: 1rem;">Ask a Follow-up Question</h5>
      <form id="followupForm" style="display: flex; gap: 0.5rem; margin-bottom: 0;">
        <input type="text" id="followupInput" placeholder="What else do you want to know about this news?" style="flex: 1; margin-bottom: 0;" required autocomplete="off">
        <button type="submit" class="primary-button" id="followupButton" style="width: auto; margin-top: 0;">Ask AI</button>
      </form>
      <div id="followupResult" style="display: none; margin-top: 1rem; padding: 1rem; background: var(--paper); border: 1px solid var(--line); border-radius: 4px; line-height: 1.5;">
        <strong style="color: var(--accent);">Answer:</strong> <span id="followupAnswerText"></span>
      </div>
    </div>
  `;

  resultPanel.innerHTML = `
    <div class="result-card" style="display: flex; flex-direction: column; gap: 1.5rem;">
      <div class="result-top" style="display: flex; align-items: center; justify-content: space-between; width: 100%; border-bottom: 1px solid var(--line); padding-bottom: 1rem;">
        <div>
          <p class="eyebrow" style="margin-bottom: 0.5rem;">Verification Result</p>
          <div class="verdict-chip ${verdictClass}" style="font-size: 1.2rem; padding: 0.5rem 1rem;">${escapeHtml(displayLabel)}</div>
        </div>
        <div class="confidence-meter" style="width: min(300px, 100%); margin: 0;">
          <span><strong>Confidence Score</strong><strong>${escapeHtml(String(result.confidence))}%</strong></span>
          <div class="meter-track">
            <div class="meter-fill" style="width:${Math.max(8, Number(result.confidence) || 0)}%; background: var(--${verdictClass === "fake" ? "danger" : verdictClass === "verified" ? "success" : "line"});"></div>
          </div>
        </div>
      </div>

      <div class="result-grid" style="display: flex; flex-direction: column; width: 100%; gap: 1rem;">
        <div class="result-block" style="width: 100%;">
          <h5 style="border-bottom: 1px solid #ddd; padding-bottom: 0.5rem; margin-bottom: 0.5rem;">Why this result</h5>
          ${reasonsHTML}
        </div>

        <div class="result-block" style="width: 100%;">
          <h5 style="border-bottom: 1px solid #ddd; padding-bottom: 0.5rem; margin-bottom: 0.5rem;">Source Check</h5>
          <div class="source-meta">
            <span class="pill">${escapeHtml(sourceCopy)}</span>
            <span class="pill">Live overlap ${escapeHtml(String(Math.round((result.sourceCheck?.liveSupport || 0) * 100)))}%</span>
          </div>
          <p style="margin-top: 0.5rem;">${escapeHtml(result.sourceCheck?.message || "No source information available.")}</p>
        </div>
      </div>

      ${renderVerifiedSource(result.verifiedSource)}
      ${followupHTML}
    </div>
  `;

  // Attach follow-up event listener after injecting HTML
  const followupForm = document.getElementById("followupForm");
  const followupInput = document.getElementById("followupInput");
  const followupButton = document.getElementById("followupButton");
  const followupResult = document.getElementById("followupResult");
  const followupAnswerText = document.getElementById("followupAnswerText");

  if (followupForm) {
    followupForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const question = followupInput.value.trim();
      if (!question) return;

      followupButton.disabled = true;
      followupButton.textContent = "Asking...";
      followupResult.style.display = "none";

      try {
        const response = await fetch("/api/followup", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ question, context: state.lastVerificationContext })
        });
        const data = await response.json();
        followupAnswerText.innerHTML = escapeHtml(data.answer || "Sorry, I couldn't find an answer.");
        followupResult.style.display = "block";
      } catch (error) {
        followupAnswerText.innerHTML = "Error connecting to AI.";
        followupResult.style.display = "block";
      } finally {
        followupButton.disabled = false;
        followupButton.textContent = "Ask AI";
      }
    });
  }
}

function renderCreatorError(message, payload = null) {
  state.creatorResult = null;

  if (!creatorResult) {
    return;
  }

  const videoTitle = payload && payload.video && payload.video.title ? payload.video.title : "";
  const warningHtml = payload && Array.isArray(payload.warnings) && payload.warnings.length
    ? `
      <div class="warning-list">
        ${payload.warnings.map((warning) => `<div class="warning-chip">${escapeHtml(warning)}</div>`).join("")}
      </div>
    `
    : "";

  creatorResult.innerHTML = `
    <div class="result-card">
      <p class="eyebrow danger">Creator Error</p>
      <h4>${escapeHtml(videoTitle || "Could not generate post")}</h4>
      <p>${escapeHtml(message)}</p>
      ${warningHtml}
    </div>
  `;
}

function renderCreatorResult(result) {
  if (!creatorResult) {
    return;
  }

  state.creatorResult = result;
  const platformLabel = result.outputType === "x-thread" ? "X Thread" : "LinkedIn Post";
  const warningHtml = result.warnings && result.warnings.length
    ? `
      <div class="result-block">
        <h5>Watch-outs</h5>
        <div class="warning-list">
          ${result.warnings.map((warning) => `<div class="warning-chip">${escapeHtml(warning)}</div>`).join("")}
        </div>
      </div>
    `
    : "";

  creatorResult.innerHTML = `
    <div class="creator-card">
      <div class="result-top">
        <div>
          <p class="eyebrow">Creator Result</p>
          <h3>${escapeHtml(result.title || platformLabel)}</h3>
          <div class="creator-meta">
            <span class="pill">${escapeHtml(platformLabel)}</span>
            <span class="pill">${escapeHtml(result.video?.channelName || "Unknown channel")}</span>
            <span class="pill">${escapeHtml(formatDuration(result.video?.durationSeconds || 0))}</span>
            <span class="pill">${escapeHtml(String(result.video?.transcriptWordCount || 0))} transcript words</span>
          </div>
        </div>
        <div class="copy-row">
          <button type="button" class="copy-button" data-copy-type="full">Copy Full Draft</button>
        </div>
      </div>

      <div class="creator-video">
        <img src="${escapeAttribute(result.video?.thumbnailUrl || "")}" alt="${escapeAttribute(result.video?.title || "Video thumbnail")}" />
        <div class="result-block">
          <h5>${escapeHtml(result.video?.title || "YouTube video")}</h5>
          <p>${escapeHtml(result.summary || result.hook || "Transcript extracted successfully and converted into a platform-ready draft.")}</p>
          <div class="creator-meta">
            <span class="pill">${escapeHtml(result.video?.captionLabel || "Captions detected")}</span>
            <a href="${escapeAttribute(result.video?.url || "#")}" target="_blank" rel="noreferrer">Open video</a>
          </div>
        </div>
      </div>

      <div class="creator-summary">
        <p><strong>Hook:</strong> ${escapeHtml(result.hook || "No separate hook returned.")}</p>
      </div>

      ${renderCreatorOutput(result)}

      <div class="result-block">
        <h5>Transcript Snapshot</h5>
        <p>${escapeHtml(result.transcriptPreview || result.sourcePreview || "No transcript preview available.")}</p>
      </div>

      ${warningHtml}
    </div>
  `;
}

function renderCreatorOutput(result) {
  if (result.outputType === "x-thread") {
    const threadPosts = result.threadPosts || [];

    return `
      <div class="result-block creator-output">
        <h5>X Thread Draft</h5>
        <div class="copy-row">
          <button type="button" class="copy-button" data-copy-type="full">Copy Entire Thread</button>
        </div>
        <div class="thread-list">
          ${threadPosts.map((post, index) => `
            <article class="thread-post">
              <p>${escapeHtml(post)}</p>
              <div class="copy-row">
                <button type="button" class="copy-button" data-copy-type="thread" data-copy-index="${index}">Copy Post ${index + 1}</button>
              </div>
            </article>
          `).join("")}
        </div>
      </div>
    `;
  }

  const takeaways = result.takeaways || [];

  return `
    <div class="result-block creator-output">
      <h5>LinkedIn Draft</h5>
      <div class="copy-row">
        <button type="button" class="copy-button" data-copy-type="full">Copy LinkedIn Post</button>
      </div>
      <pre class="preformatted-output">${escapeHtml(result.linkedinPost || result.fullText || "")}</pre>
      ${takeaways.length ? `
        <div>
          <h5 style="margin-top: 18px;">Key Takeaways</h5>
          <ul>
            ${takeaways.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}
          </ul>
        </div>
      ` : ""}
    </div>
  `;
}

async function handleCreatorCopyClick(event) {
  const button = event.target.closest("[data-copy-type]");
  if (!button || !state.creatorResult) {
    return;
  }

  const copyType = button.dataset.copyType;
  const copyIndex = Number(button.dataset.copyIndex || -1);
  const textToCopy = resolveCreatorCopy(copyType, copyIndex);

  if (!textToCopy) {
    return;
  }

  const originalLabel = button.textContent;

  try {
    await copyText(textToCopy);
    button.textContent = "Copied";
    setTimeout(() => {
      button.textContent = originalLabel;
    }, 1400);
  } catch (error) {
    button.textContent = "Copy failed";
    setTimeout(() => {
      button.textContent = originalLabel;
    }, 1400);
  }
}

function resolveCreatorCopy(copyType, copyIndex) {
  if (!state.creatorResult) {
    return "";
  }

  if (copyType === "full") {
    return state.creatorResult.fullText || state.creatorResult.linkedinPost || "";
  }

  if (copyType === "thread") {
    return state.creatorResult.threadPosts && state.creatorResult.threadPosts[copyIndex]
      ? state.creatorResult.threadPosts[copyIndex]
      : "";
  }

  return "";
}

function renderMatchedRecord(record) {
  if (!record) return "";

  return `
    <div class="result-block" style="margin-top: 1rem;">
      <h5 style="border-bottom: 1px solid #ddd; padding-bottom: 0.5rem; margin-bottom: 0.5rem;">Best Database Match</h5>
      <div class="match-card">
        <div class="match-meta">
          <span class="pill">${escapeHtml(record.category)}</span>
          <span class="pill">${escapeHtml(record.sourceName)}</span>
          <span class="pill">${escapeHtml(formatDate(record.publishedAt))}</span>
        </div>
        <h5 style="margin: 0.5rem 0;">${escapeHtml(record.headline)}</h5>
        <p>${escapeHtml(record.summary)}</p>
        <a href="${escapeAttribute(record.sourceUrl)}" target="_blank" rel="noreferrer" style="display: inline-block; margin-top: 0.5rem;">Open linked source</a>
      </div>
    </div>
  `;
}

function renderVerifiedSource(source) {
  if (!source) return "";

  return `
    <div class="result-block" style="margin-top: 1rem;">
      <h5 style="border-bottom: 1px solid #ddd; padding-bottom: 0.5rem; margin-bottom: 0.5rem;">Verified By Source</h5>
      <div class="match-card">
        <div class="match-meta">
          <span class="pill">${escapeHtml(source.label)}</span>
          <span class="pill">${escapeHtml(source.name)}</span>
        </div>
        ${source.title ? `<h5 style="margin: 0.5rem 0;">${escapeHtml(source.title)}</h5>` : ""}
        <a href="${escapeAttribute(source.url || '#')}" target="_blank" rel="noreferrer" style="display: inline-block; margin-top: 0.5rem;">Read Original Source</a>
      </div>
    </div>
  `;
}

function renderRelatedMatches(matches) {
  if (!matches || !matches.length) return "";

  return `
    <div class="result-block" style="margin-top: 1rem;">
      <h5 style="border-bottom: 1px solid #ddd; padding-bottom: 0.5rem; margin-bottom: 0.5rem;">Related Matches</h5>
      ${matches.map((item) => `
        <div class="match-card">
          <div class="match-meta">
            <span class="pill">${escapeHtml(item.verdict)}</span>
            <span class="pill">Match ${escapeHtml(String(item.matchScore))}%</span>
          </div>
          <p><strong>${escapeHtml(item.headline)}</strong></p>
          <p>${escapeHtml(item.sourceName)} • ${escapeHtml(item.category)}</p>
        </div>
      `).join("")}
    </div>
  `;
}

// --- Utilities ---
function formatDate(value) {
  if (!value) return "Unknown date";
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric"
  }).format(new Date(value));
}

function formatDuration(seconds) {
  if (!seconds) {
    return "Unknown length";
  }

  const totalSeconds = Number(seconds) || 0;
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);

  if (hours > 0) {
    return `${hours}h ${minutes}m video`;
  }

  return `${minutes}m video`;
}

function escapeHtml(value) {
  return String(value || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll("\"", "&quot;")
    .replaceAll("'", "&#39;");
}

function escapeAttribute(value) {
  return escapeHtml(value).replaceAll("`", "&#96;");
}

async function copyText(value) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    await navigator.clipboard.writeText(value);
    return;
  }

  const helper = document.createElement("textarea");
  helper.value = value;
  helper.setAttribute("readonly", "");
  helper.style.position = "absolute";
  helper.style.left = "-9999px";
  document.body.appendChild(helper);
  helper.select();
  document.execCommand("copy");
  document.body.removeChild(helper);
}

// --- Speech Recognition ---
document.addEventListener("DOMContentLoaded", () => {
  const micButton = document.getElementById("micButton");
  const newsTextArea = document.getElementById("newsText");

  if (!micButton || !newsTextArea) return;

  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;

  if (SpeechRecognition) {
    const recognition = new SpeechRecognition();
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.lang = "en-US";

    let isRecording = false;

    micButton.addEventListener("click", () => {
      if (isRecording) {
        recognition.stop();
      } else {
        recognition.start();
      }
    });

    recognition.onstart = () => {
      isRecording = true;
      micButton.classList.add("recording");
      newsTextArea.placeholder = "Listening... speak now.";
      newsTextArea.value = "";
    };

    recognition.onresult = (event) => {
      let transcript = "";
      for (let index = 0; index < event.results.length; index += 1) {
        transcript += event.results[index][0].transcript;
      }
      newsTextArea.value = transcript;
    };

    recognition.onend = () => {
      isRecording = false;
      micButton.classList.remove("recording");
      newsTextArea.placeholder = "Paste the news claim, viral message, or headline here...";
    };

    recognition.onerror = (event) => {
      console.error("Speech recognition error", event.error);
      isRecording = false;
      micButton.classList.remove("recording");
      newsTextArea.placeholder = "Paste the news claim, viral message, or headline here...";
    };
  } else {
    micButton.style.display = "none";
  }
});
