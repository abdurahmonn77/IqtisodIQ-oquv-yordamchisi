"use strict";

const STORAGE_KEY = "hix-study-materials-v1";
const MIN_TEXT_LENGTH = 2;
const MAX_FILE_SIZE = 15 * 1024 * 1024;
const MAX_PDF_PAGES = 500;
const MAX_EXTRACTED_PDF_TEXT = 500_000;
const PDFJS_VERSION = "3.11.174";
const STOP_WORDS = new Set([
  "nima",
  "qanday",
  "qaysi",
  "qachon",
  "qayerda",
  "kim",
  "nega",
  "uchun",
  "haqida",
  "bo‘yicha",
  "boyicha",
  "bilan",
  "yoki",
  "hamda",
  "va",
  "bu",
  "shu",
  "ular",
  "uning",
  "uning",
  "deb",
  "ekan",
  "kerak",
  "mumkin",
  "qilib",
  "qandaydir",
  "menga",
  "ayting",
  "tushuntiring",
  "izohlang",
  "misol",
  "bering",
  "ta",
  "da",
  "dan",
  "ga",
  "the",
  "what",
  "how",
  "which",
  "when",
  "where",
  "why",
  "and",
  "for",
  "with",
  "about",
  "does",
  "can",
  "is",
  "are",
]);

const els = {
  fileInput: document.querySelector("#file-input"),
  question: document.querySelector("#question-input"),
  send: document.querySelector("#send-question"),
  conversation: document.querySelector("#conversation"),
  welcome: document.querySelector("#welcome"),
  chatScroll: document.querySelector("#chat-scroll"),
  composerHint: document.querySelector("#composer-hint"),
  navCount: document.querySelector("#nav-count"),
  sidebarSources: document.querySelector("#sidebar-sources"),
  materialsList: document.querySelector("#materials-list"),
  emptyMaterials: document.querySelector("#empty-materials"),
  materialsTotal: document.querySelector("#materials-total"),
  materialCountLabel: document.querySelector("#material-count-label"),
  clearMaterials: document.querySelector("#clear-materials"),
  toast: document.querySelector("#toast"),
  dialog: document.querySelector("#info-dialog"),
  aiModePill: document.querySelector("#ai-mode-pill"),
  aiModeLabel: document.querySelector("#ai-mode-label"),
  aiStatusDot: document.querySelector("#ai-status-dot"),
  aiFeatureStatus: document.querySelector("#ai-feature-status"),
};

let materials = loadMaterials();
let toastTimer;
let aiState = { available: false, enabled: false, model: "" };
let questionPending = false;

function loadMaterials() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    return Array.isArray(parsed)
      ? parsed.filter(
          (item) =>
            item && typeof item.name === "string" && Array.isArray(item.chunks),
        )
      : [];
  } catch {
    return [];
  }
}

function saveMaterials() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(materials));
    return true;
  } catch {
    showToast(
      "Saqlash joyi to‘ldi. Ayrim materiallarni o‘chirib qayta urinib ko‘ring.",
    );
    return false;
  }
}

function escapeHtml(value) {
  return String(value).replace(
    /[&<>"']/g,
    (char) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        char
      ],
  );
}

function normalizeText(value) {
  return String(value)
    .toLocaleLowerCase("uz")
    .replace(/[ʻʼ‘’`´]/g, "'")
    .replace(/o'/g, "o")
    .replace(/g'/g, "g");
}

function meaningfulTerms(value) {
  return [
    ...new Set(normalizeText(value).match(/[\p{L}\p{N}]+/gu) || []),
  ].filter((term) => term.length >= MIN_TEXT_LENGTH && !STOP_WORDS.has(term));
}

function chunkText(text) {
  const lines = String(text).replace(/\r/g, "").split("\n");
  const groups = [];
  let current = null;
  let heading = "";

  const flush = () => {
    if (current && current.text.trim()) groups.push(current);
    current = null;
  };

  lines.forEach((rawLine, index) => {
    const line = rawLine.trim();
    if (!line) {
      flush();
      return;
    }
    const headingMatch = line.match(/^#{1,6}\s+(.+)$/);
    if (headingMatch) {
      flush();
      heading = headingMatch[1].trim();
      return;
    }
    if (!current)
      current = {
        text: line,
        startLine: index + 1,
        endLine: index + 1,
        heading,
      };
    else if ((current.text + " " + line).length <= 850) {
      current.text += "\n" + line;
      current.endLine = index + 1;
    } else {
      flush();
      current = {
        text: line,
        startLine: index + 1,
        endLine: index + 1,
        heading,
      };
    }
  });
  flush();
  return groups;
}

function formatSize(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function getExtension(name) {
  if (name.toLowerCase().endsWith(".md")) return "MD";
  if (name.toLowerCase().endsWith(".pdf")) return "PDF";
  return "TXT";
}

async function extractPdfChunks(file) {
  if (!window.pdfjsLib) {
    throw new Error(
      "PDF kutubxonasi yuklanmadi. Internet ulanishini tekshiring.",
    );
  }
  if (file.size > MAX_FILE_SIZE) {
    throw new Error("PDF hajmi 15 MB dan oshmasligi kerak.");
  }

  window.pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${PDFJS_VERSION}/pdf.worker.min.js`;
  const document = await window.pdfjsLib.getDocument({
    data: await file.arrayBuffer(),
  }).promise;
  if (document.numPages > MAX_PDF_PAGES) {
    await document.destroy();
    throw new Error(`PDF ${MAX_PDF_PAGES} sahifadan oshmasligi kerak.`);
  }

  const chunks = [];
  let extractedLength = 0;
  try {
    for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
      const page = await document.getPage(pageNumber);
      const content = await page.getTextContent();
      const rows = new Map();
      content.items.forEach((item) => {
        if (!item.str || !item.str.trim()) return;
        const y = Math.round(item.transform[5] / 3) * 3;
        if (!rows.has(y)) rows.set(y, []);
        rows.get(y).push({ x: item.transform[4], text: item.str });
      });
      const pageLines = [...rows.entries()]
        .sort(([a], [b]) => b - a)
        .map(([, row]) =>
          row
            .sort((a, b) => a.x - b.x)
            .map((part) => part.text)
            .join(" ")
            .replace(/\s+/g, " ")
            .trim(),
        )
        .filter(Boolean);
      const pageText = pageLines.join("\n");
      extractedLength += pageText.length;
      if (extractedLength > MAX_EXTRACTED_PDF_TEXT) {
        throw new Error("PDF matni juda katta (500 000 belgidan ko‘p).");
      }
      chunkText(pageText).forEach((chunk) =>
        chunks.push({ ...chunk, pageNumber }),
      );
      page.cleanup();
    }
  } finally {
    await document.destroy();
  }
  return chunks;
}

function renderMaterials() {
  els.navCount.textContent = materials.length;
  els.materialsTotal.textContent = materials.length;
  els.materialCountLabel.textContent = `${materials.length} ta material`;
  els.emptyMaterials.classList.toggle("show", materials.length === 0);
  els.clearMaterials.hidden = materials.length === 0;
  els.materialsList.innerHTML = materials
    .map(
      (material) => `
    <article class="material-row">
      <div class="material-file-icon">${escapeHtml(getExtension(material.name))}</div>
      <div class="material-info"><strong title="${escapeHtml(material.name)}">${escapeHtml(material.name)}</strong><small>${escapeHtml(material.sizeLabel || "Matnli fayl")} · ${escapeHtml(material.addedLabel || "Brauzerda saqlangan")}</small></div>
      <span class="material-chunks">${material.chunks.length} parcha</span>
      <button class="delete-material" type="button" data-delete="${escapeHtml(material.id)}" aria-label="${escapeHtml(material.name)} materialini o‘chirish" title="O‘chirish">×</button>
    </article>`,
    )
    .join("");

  if (!materials.length) {
    els.sidebarSources.innerHTML =
      '<div class="empty-sources">Hozircha material yo‘q</div>';
  } else {
    els.sidebarSources.innerHTML = materials
      .slice(0, 5)
      .map(
        (material) => `
      <div class="source-item" title="${escapeHtml(material.name)}"><span class="file-glyph">${escapeHtml(getExtension(material.name))}</span><span class="source-name">${escapeHtml(material.name)}</span></div>`,
      )
      .join("");
  }
  els.question.disabled = materials.length === 0;
  els.send.disabled = materials.length === 0 || !els.question.value.trim();
  els.composerHint.textContent = materials.length
    ? `${materials.length} ta manba qidiruvga tayyor`
    : "Avval o‘quv materiallarini yuklang";

  const gettingStarted = document.querySelector("#getting-started");
  const disclaimer = document.querySelector(".demo-disclaimer");
  if (materials.length) {
    gettingStarted.querySelector(".step-number").textContent = "✓";
    gettingStarted.querySelector(".step-copy strong").textContent =
      "Materiallar qidiruvga tayyor";
    gettingStarted.querySelector(".step-copy span").textContent =
      `${materials.length} ta manbadan so‘zlar bo‘yicha qidiriladi.`;
    gettingStarted.querySelector(".primary-button").innerHTML =
      "<span>＋</span> Yana qo‘shish";
    disclaimer.textContent =
      "Javoblar faqat yuklangan matnlardagi topilgan parchalardan iborat bo‘ladi.";
  } else {
    gettingStarted.querySelector(".step-number").textContent = "01";
    gettingStarted.querySelector(".step-copy strong").textContent =
      "O‘quv materialini qo‘shing";
    gettingStarted.querySelector(".step-copy span").textContent =
      "TXT, Markdown yoki matnli PDF faylini yuklang.";
    gettingStarted.querySelector(".primary-button").innerHTML =
      "<span>＋</span> Material yuklash";
    disclaimer.textContent =
      "Hozircha sizning o‘quv materiallaringiz yuklanmagan. Material qo‘shilmaguncha javob berilmaydi.";
  }
}

function showToast(message) {
  els.toast.textContent = message;
  els.toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => els.toast.classList.remove("show"), 2800);
}

function showView(view) {
  const chat = view === "chat";
  document.querySelector("#chat-view").classList.toggle("hidden", !chat);
  document.querySelector("#materials-view").classList.toggle("hidden", chat);
  document
    .querySelectorAll(".nav-item")
    .forEach((button) =>
      button.classList.toggle("active", button.dataset.view === view),
    );
}

function appendQuestion(text) {
  const article = document.createElement("article");
  article.className = "message user";
  article.innerHTML = `<div class="message-content"><div class="message-label">Siz · hozir</div><div class="message-bubble">${escapeHtml(text)}</div></div><div class="message-avatar">S</div>`;
  els.conversation.append(article);
}

function getChunkLocation(chunk) {
  if (chunk.pageNumber) return `PDF, ${chunk.pageNumber}-sahifa`;
  return chunk.startLine === chunk.endLine
    ? `satr ${chunk.startLine}`
    : `satrlar ${chunk.startLine}–${chunk.endLine}`;
}

function searchMaterials(question) {
  const terms = meaningfulTerms(question);
  if (!terms.length) return { terms, results: [], candidates: [] };

  const required =
    terms.length <= 3 ? terms.length : Math.ceil(terms.length * 0.6);
  const allCandidates = [];
  materials.forEach((material) => {
    material.chunks.forEach((chunk, index) => {
      const haystack = normalizeText(`${chunk.heading || ""} ${chunk.text}`);
      const matches = terms.filter((term) => haystack.includes(term));
      if (!matches.length) return;
      const phraseBonus = haystack.includes(normalizeText(question).trim())
        ? 2
        : 0;
      allCandidates.push({
        material,
        chunk,
        index,
        matches,
        isExactMatch: matches.length >= required,
        score: matches.length / terms.length + phraseBonus,
      });
    });
  });
  allCandidates.sort(
    (a, b) => b.score - a.score || b.matches.length - a.matches.length,
  );
  const candidates = allCandidates.slice(0, 12).map((candidate, index) => ({
    ...candidate,
    id: `passage-${index + 1}`,
  }));
  const results = candidates
    .filter((candidate) => candidate.isExactMatch)
    .slice(0, 3);
  return { terms, results, candidates };
}

function appendLoadingMessage() {
  const article = document.createElement("article");
  article.className = "message";
  article.innerHTML =
    '<div class="message-avatar">H</div><div class="message-content"><div class="message-label">HIX yordamchisi · manbalarni tahlil qilmoqda</div><div class="ai-loading">Faqat topilgan parchalar tekshirilmoqda…</div></div>';
  els.conversation.append(article);
  els.chatScroll.scrollTop = els.chatScroll.scrollHeight;
  return article;
}

function renderEvidenceCards(evidence, heading) {
  if (!evidence.length) return "";
  const cards = evidence
    .map(({ material, chunk, matches }) => {
      const location = getChunkLocation(chunk);
      const section = chunk.heading ? ` · ${chunk.heading}` : "";
      return `<div class="evidence-card"><div class="evidence-head"><span>▤</span><strong>${escapeHtml(material.name)}</strong><span class="source-tag">PARCHA</span></div><div class="evidence-quote">${escapeHtml(chunk.text)}</div><div class="evidence-meta">${escapeHtml(location + section)}${matches?.length ? ` · mos atamalar: ${escapeHtml(matches.join(", "))}` : ""}</div></div>`;
    })
    .join("");
  return `<p class="answer-intro">${escapeHtml(heading)}</p>${cards}`;
}

function appendAnswer(question, found, options = {}) {
  const article = document.createElement("article");
  article.className = "message";
  const avatar = '<div class="message-avatar">H</div>';
  const citationIds = new Set(options.citationIds || []);
  const citedEvidence = citationIds.size
    ? found.candidates.filter((candidate) => citationIds.has(candidate.id))
    : found.results;
  const hasSummary = options.summary && citedEvidence.length > 0;
  const heading = hasSummary
    ? "Xulosa uchun ishlatilgan o‘zgartirilmagan manba parchalari:"
    : options.unconfirmed
      ? "Kalit so‘z bo‘yicha mos kelgan, lekin AI dalil sifatida tasdiqlamagan asl parchalar:"
      : "Manbadagi o‘zgartirilmagan matn parchalari:";
  const evidenceHtml = renderEvidenceCards(citedEvidence, heading);
  const summaryHtml = hasSummary
    ? `<section class="ai-summary-card"><div class="ai-summary-heading"><span>✳</span> AI xulosasi · ${escapeHtml(aiState.model || "OpenAI")}</div><div class="ai-summary-text">${escapeHtml(options.summary)}</div><div class="ai-summary-footnote">Xulosa faqat ko‘rsatilgan parchalar asosida yozildi. Asl matnni tekshirib oling.</div></section>`
    : "";
  const errorHtml = options.unavailable
    ? `<div class="ai-unavailable-note">${escapeHtml(options.unavailable)} ${found.results.length ? "AI sizga mos ko‘rinadigan asl parchalar quyida saqlandi." : "AI ulanmagani sababli xulosa yaratilmadi."}</div>`
    : "";
  const noEvidence = !hasSummary && citedEvidence.length === 0;
  const abstainHtml = noEvidence
    ? '<div class="abstain-box"><span>ⓘ</span><div><strong>Yuklangan materiallardan yetarli dalil topilmadi.</strong><br />Bu platforma taxminiy javob bermaydi. Savolni boshqacha ifodalab ko‘ring yoki tegishli o‘quv manbasini qo‘shing.</div></div>'
    : "";
  article.innerHTML = `${avatar}<div class="message-content"><div class="message-label">HIX yordamchisi · ${hasSummary ? "manbaga tayangan xulosa" : "manbalar tekshirildi"}</div>${summaryHtml}${errorHtml}${abstainHtml}${evidenceHtml}${citedEvidence.length ? '<div class="answer-confidence">Manba parchalari saqlangan</div>' : ""}</div>`;
  els.conversation.append(article);
  els.chatScroll.scrollTop = els.chatScroll.scrollHeight;
}

async function requestAiSummary(question, candidates) {
  const response = await fetch("/api/summarize", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      question,
      candidates: candidates.map((candidate) => ({
        id: candidate.id,
        name: candidate.material.name,
        location: getChunkLocation(candidate.chunk),
        text: candidate.chunk.text,
      })),
    }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok)
    throw new Error(data.error || "AI xulosasini olib bo‘lmadi.");
  return data;
}

async function refreshAiStatus() {
  try {
    const response = await fetch("/api/status", { cache: "no-store" });
    if (!response.ok) throw new Error("AI server mavjud emas");
    const data = await response.json();
    aiState = {
      available: true,
      enabled: data.enabled === true,
      model: data.model || "OpenAI",
    };
  } catch {
    aiState = { available: false, enabled: false, model: "" };
  }
  if (els.aiModeLabel) {
    els.aiModeLabel.textContent = aiState.enabled
      ? "AI xulosasi + manba"
      : aiState.available
        ? "AI sozlanmagan · manbalar"
        : "Faqat manbalar asosida";
    els.aiModePill.classList.toggle("ai-ready", aiState.enabled);
    els.aiModePill.classList.toggle("ai-offline", !aiState.enabled);
  }
  if (els.aiFeatureStatus) {
    els.aiFeatureStatus.innerHTML = `<span></span>${aiState.enabled ? "Tayyor" : aiState.available ? "API kaliti kerak" : "Server ishga tushmagan"}`;
  }
}

async function submitQuestion() {
  const question = els.question.value.trim();
  if (!question || !materials.length || questionPending) return;
  questionPending = true;
  els.question.disabled = true;
  els.send.disabled = true;
  els.welcome.classList.add("hidden");
  appendQuestion(question);
  const found = searchMaterials(question);
  const loadingMessage = found.candidates.length
    ? appendLoadingMessage()
    : null;
  let summary = null;
  let unavailable = "";
  if (found.candidates.length && aiState.enabled) {
    try {
      summary = await requestAiSummary(question, found.candidates);
    } catch (error) {
      unavailable = error.message || "AI xulosasini hozir yaratib bo‘lmadi.";
    }
  } else if (found.candidates.length) {
    unavailable = aiState.available
      ? "AI xulosasi ishlashi uchun serverga OpenAI API kalitini sozlang."
      : "AI serveri ishga tushmagan. Hozircha faqat kalit so‘z mosliklari ko‘rsatiladi.";
  }
  loadingMessage?.remove();
  appendAnswer(question, found, {
    summary: summary?.hasEvidence ? summary.summary : "",
    citationIds: summary?.hasEvidence ? summary.citations : [],
    unconfirmed: summary?.hasEvidence === false,
    unavailable,
  });
  els.question.value = "";
  els.question.style.height = "auto";
  questionPending = false;
  els.question.disabled = materials.length === 0;
  els.send.disabled = true;
  els.composerHint.textContent = aiState.enabled
    ? `${materials.length} ta manba tekshirildi · xulosa manbali`
    : `${materials.length} ta manba qidirildi · AI sozlanmagan`;
}

async function handleFiles(files) {
  const accepted = Array.from(files).filter((file) =>
    /\.(txt|md|pdf)$/i.test(file.name),
  );
  if (accepted.length !== files.length)
    showToast("Faqat .txt, .md va .pdf fayllar qo‘llab-quvvatlanadi.");
  if (!accepted.length) return;
  let added = 0;

  for (const file of accepted) {
    try {
      const isPdf = file.name.toLowerCase().endsWith(".pdf");
      if (isPdf && file.size > MAX_FILE_SIZE) {
        showToast(`${file.name}: fayl hajmi 15 MB dan oshmasligi kerak.`);
        continue;
      }
      const chunks = isPdf
        ? await extractPdfChunks(file)
        : chunkText(await file.text());
      if (!chunks.length) {
        showToast(
          isPdf
            ? `${file.name}: ajratiladigan matn topilmadi. PDF skanerlangan bo‘lsa, OCR kerak bo‘ladi.`
            : `${file.name}: qidirish uchun matnli parcha topilmadi.`,
        );
        continue;
      }
      const duplicate = materials.some(
        (item) =>
          item.name === file.name &&
          item.size === file.size &&
          item.lastModified === file.lastModified,
      );
      if (duplicate) {
        showToast(`${file.name} avval yuklangan.`);
        continue;
      }
      materials.push({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        name: file.name,
        size: file.size,
        lastModified: file.lastModified,
        sizeLabel: formatSize(file.size),
        addedLabel: new Date().toLocaleDateString("uz-UZ"),
        chunks,
      });
      added += 1;
    } catch (error) {
      showToast(
        error instanceof Error
          ? `${file.name}: ${error.message}`
          : `${file.name} faylini o‘qib bo‘lmadi yoki PDF shikastlangan.`,
      );
    }
  }

  if (added && saveMaterials()) {
    renderMaterials();
    showToast(`${added} ta material muvaffaqiyatli qo‘shildi.`);
  } else if (added) {
    materials = loadMaterials();
    renderMaterials();
  }
  els.fileInput.value = "";
}

function openUpload() {
  els.fileInput.click();
}

function openInfo() {
  if (typeof els.dialog.showModal === "function") els.dialog.showModal();
}

function closeInfo() {
  if (els.dialog.open) els.dialog.close();
}

document
  .querySelectorAll("[data-view]")
  .forEach((button) =>
    button.addEventListener("click", () => showView(button.dataset.view)),
  );
document
  .querySelectorAll(
    "#sidebar-add,#welcome-upload,#materials-upload,#empty-upload",
  )
  .forEach((button) => button.addEventListener("click", openUpload));
els.fileInput.addEventListener("change", (event) =>
  handleFiles(event.target.files),
);
els.send.addEventListener("click", submitQuestion);
els.question.addEventListener("input", () => {
  els.question.style.height = "auto";
  els.question.style.height = `${Math.min(els.question.scrollHeight, 120)}px`;
  els.send.disabled = !els.question.value.trim() || !materials.length;
});
els.question.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    submitQuestion();
  }
});
els.materialsList.addEventListener("click", (event) => {
  const button = event.target.closest("[data-delete]");
  if (!button) return;
  const material = materials.find((item) => item.id === button.dataset.delete);
  materials = materials.filter((item) => item.id !== button.dataset.delete);
  if (saveMaterials()) {
    renderMaterials();
    showToast(`${material?.name || "Material"} o‘chirildi.`);
  } else {
    materials = loadMaterials();
    renderMaterials();
  }
});
els.clearMaterials.addEventListener("click", () => {
  if (!materials.length) return;
  materials = [];
  if (saveMaterials()) {
    renderMaterials();
    showToast("Barcha materiallar o‘chirildi.");
  } else {
    materials = loadMaterials();
    renderMaterials();
  }
});
document.querySelector("#how-it-works").addEventListener("click", openInfo);
document.querySelector("#dialog-close").addEventListener("click", closeInfo);
document.querySelector("#dialog-done").addEventListener("click", closeInfo);
els.dialog.addEventListener("click", (event) => {
  if (event.target === els.dialog) closeInfo();
});

renderMaterials();
refreshAiStatus();
