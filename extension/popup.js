const API_BASE = "http://127.0.0.1:18473/api";
const DASHBOARD_URL = "http://127.0.0.1:5173";
let currentUrl = "";
let currentTitle = "";

const ICON_SAVE =
  '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z"/><line x1="12" y1="7" x2="12" y2="13"/><line x1="9.5" y1="10" x2="14.5" y2="10"/></svg>';

async function checkServer() {
  try {
    const res = await fetch(`${API_BASE}/stats`);
    if (res.ok) {
      updateStatus(true);

      try {
        const stats = await res.json();
        const total = stats.total || stats.total_memories || 0;
        document.getElementById("memCount").textContent = Number(total).toLocaleString();
      } catch {
        document.getElementById("memCount").textContent = "—";
      }
      document.getElementById("quickRow").style.display = "flex";

      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (tab) {
        currentUrl = tab.url || "";
        currentTitle = tab.title || "Untitled page";
        document.getElementById("pageTitle").textContent = currentTitle;
        document.getElementById("pageTitle").title = currentTitle;
        document.getElementById("urlDisplay").textContent = currentUrl;
        document.getElementById("urlDisplay").title = currentUrl;
        if (/^https?:/.test(currentUrl)) {
          document.getElementById("saveBtn").disabled = false;
        } else {
          document.getElementById("pageTitle").textContent = "This page can't be captured";
        }
      }
    } else {
      updateStatus(false);
    }
  } catch {
    updateStatus(false);
  }
}

function updateStatus(connected) {
  const statusEl = document.getElementById("status");
  const statusText = document.getElementById("statusText");
  if (connected) {
    statusEl.className = "status-pill connected";
    statusText.textContent = "Operational";
  } else {
    statusEl.className = "status-pill disconnected";
    statusText.textContent = "Offline";
    document.getElementById("pageTitle").textContent = "Backend offline";
    document.getElementById("urlDisplay").textContent = "Start Smriti app to save memories";
  }
}

function showResult(head, meta = "", isError = false) {
  const resultEl = document.getElementById("result");
  resultEl.className = `result-msg ${isError ? "error" : "success"}`;
  resultEl.innerHTML =
    `<strong>${isError ? "✕ " : "✓ "}${head}</strong>` +
    (meta ? `<div style="margin-top:2px;opacity:0.85;">${meta}</div>` : "");
  setTimeout(() => { resultEl.className = "result-msg"; }, 5000);
}

function escapeHtml(text) {
  const div = document.createElement("div");
  div.textContent = text;
  return div.innerHTML;
}

async function saveToMemory() {
  if (!currentUrl) {
    showResult("No page to save.", "", true);
    return;
  }

  const btn = document.getElementById("saveBtn");
  btn.disabled = true;
  btn.innerHTML = `<div class="spinner"></div><span>Summarizing page…</span>`;

  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id || !/^https?:/.test(tab.url || "")) {
      throw new Error("This page cannot be captured. Open a web page and try again.");
    }

    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["content.js"] });
    const extraction = await chrome.tabs.sendMessage(tab.id, { action: "extract" });
    if (!extraction?.success || !extraction.data?.content) {
      throw new Error(extraction?.error || "No readable page content was found.");
    }

    const res = await fetch(`${API_BASE}/store`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        url: extraction.data.url,
        title: extraction.data.title,
        content: extraction.data.content,
        timestamp: extraction.data.metadata?.captured_at,
        extra: {
          source_hint: extraction.data.source,
          page_metadata: extraction.data.metadata || {}
        }
      })
    });

    const result = await res.json();

    if (res.ok) {
      const tags = (result.tags || []).map(escapeHtml).join(" · ");
      showResult(
        "Saved to Smriti memory",
        `Source: ${escapeHtml(result.source || "web")}${tags ? ` · ${tags}` : ""}`
      );
    } else {
      showResult("Could not save", escapeHtml(result.detail || "Unknown error"), true);
    }
  } catch (err) {
    showResult("Could not save", escapeHtml(err.message), true);
  }

  btn.disabled = false;
  btn.innerHTML = `${ICON_SAVE}<span>Save to Memory</span>`;
}

document.addEventListener("DOMContentLoaded", async () => {
  await checkServer();
  document.getElementById("saveBtn").addEventListener("click", saveToMemory);
  document.getElementById("dashBtn").addEventListener("click", () => {
    chrome.tabs.create({ url: DASHBOARD_URL });
  });
});
