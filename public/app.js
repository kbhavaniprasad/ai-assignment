/* ============================================================
   AJAIA DOCS LITE — Frontend Application
   ============================================================ */

/* ---- Application State ---- */
const state = {
  users: [],
  currentUserId: localStorage.getItem("ajaia-user") || "alice",
  documents: [],
  activeDocumentId: null,
  saveTimer: null,
  saving: false,
  pendingDeleteId: null
};

/* ---- DOM References ---- */
const el = {
  // Sidebar
  sidebar: document.getElementById("sidebar"),
  sidebarBackdrop: document.getElementById("sidebarBackdrop"),
  mobileSidebarToggle: document.getElementById("mobileSidebarToggle"),
  userSelect: document.getElementById("userSelect"),
  newDocButton: document.getElementById("newDocButton"),
  importForm: document.getElementById("importForm"),
  importButton: document.getElementById("importButton"),
  fileInput: document.getElementById("fileInput"),
  fileDropArea: document.getElementById("fileDropArea"),
  fileSelectedName: document.getElementById("fileSelectedName"),
  documentList: document.getElementById("documentList"),
  docCount: document.getElementById("docCount"),

  // Topbar
  titleInput: document.getElementById("titleInput"),
  accessBadge: document.getElementById("accessBadge"),
  saveStatus: document.getElementById("saveStatus"),
  wordCount: document.getElementById("wordCount"),
  shareSelect: document.getElementById("shareSelect"),
  shareButton: document.getElementById("shareButton"),
  sharedWithList: document.getElementById("sharedWithList"),

  // Editor
  editor: document.getElementById("editor"),
  toolbar: document.getElementById("toolbar"),
  formatSelect: document.getElementById("formatSelect"),
  editorOverlay: document.getElementById("editorOverlay"),

  // Toast & Modal
  toastContainer: document.getElementById("toastContainer"),
  deleteModal: document.getElementById("deleteModal"),
  deleteModalBody: document.getElementById("deleteModalBody"),
  deleteCancelBtn: document.getElementById("deleteCancelBtn"),
  deleteConfirmBtn: document.getElementById("deleteConfirmBtn"),

  // Template
  documentItemTemplate: document.getElementById("documentItemTemplate")
};

/* ============================================================
   API HELPER
   ============================================================ */

async function api(path, options = {}) {
  const response = await fetch(path, {
    ...options,
    headers: {
      "x-user-id": state.currentUserId,
      ...(options.body && !(options.body instanceof FormData)
        ? { "Content-Type": "application/json" }
        : {}),
      ...(options.headers || {})
    }
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(payload.error || `Request failed (${response.status})`);
  }
  return payload;
}

/* ============================================================
   TOAST NOTIFICATIONS
   ============================================================ */

function showToast(message, type = "info", duration = 3200) {
  const icons = { success: "✓", error: "✕", warning: "⚠", info: "ℹ" };
  const toast = document.createElement("div");
  toast.className = `toast ${type}`;
  toast.innerHTML = `
    <span class="toast-icon">${icons[type] || icons.info}</span>
    <span class="toast-msg">${message}</span>
  `;
  el.toastContainer.appendChild(toast);

  const remove = () => {
    toast.classList.add("removing");
    toast.addEventListener("animationend", () => toast.remove(), { once: true });
  };
  const timer = setTimeout(remove, duration);
  toast.addEventListener("click", () => { clearTimeout(timer); remove(); });
}

/* ============================================================
   SAVE STATUS (inline, smaller indicator)
   ============================================================ */

function setStatus(message, type = "neutral") {
  el.saveStatus.textContent = message;
  el.saveStatus.dataset.type = type;
}

/* ============================================================
   WORD COUNT
   ============================================================ */

function updateWordCount() {
  if (!el.editor.isContentEditable || el.editor.getAttribute("contenteditable") === "false") {
    el.wordCount.textContent = "";
    return;
  }
  const text = el.editor.innerText || "";
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  const chars = text.length;
  el.wordCount.textContent = words > 0 ? `${words} words · ${chars} chars` : "";
}

/* ============================================================
   STATE HELPERS
   ============================================================ */

function getActiveDocument() {
  return state.documents.find((doc) => doc.id === state.activeDocumentId) || null;
}

function formatRelative(isoString) {
  const date = new Date(isoString);
  const now = new Date();
  const diffMs = now - date;
  const diffMin = Math.floor(diffMs / 60000);
  const diffHr = Math.floor(diffMin / 60);
  const diffDay = Math.floor(diffHr / 24);

  if (diffMin < 1) return "just now";
  if (diffMin < 60) return `${diffMin}m ago`;
  if (diffHr < 24) return `${diffHr}h ago`;
  if (diffDay < 7) return `${diffDay}d ago`;
  return date.toLocaleDateString([], { month: "short", day: "numeric" });
}

/* ============================================================
   RENDER — USERS
   ============================================================ */

function renderUsers() {
  el.userSelect.innerHTML = "";
  state.users.forEach((user) => {
    const option = document.createElement("option");
    option.value = user.id;
    option.textContent = `${user.name} (${user.email})`;
    option.selected = user.id === state.currentUserId;
    el.userSelect.appendChild(option);
  });
}

/* ============================================================
   RENDER — SHARE TARGETS
   ============================================================ */

function renderShareTargets() {
  const active = getActiveDocument();
  el.shareSelect.innerHTML = "";

  if (!active || active.access !== "owner") {
    const option = document.createElement("option");
    option.textContent = active ? "Only owners can share" : "No document selected";
    option.value = "";
    el.shareSelect.appendChild(option);
    el.shareSelect.disabled = true;
    el.shareButton.disabled = true;
    return;
  }

  const sharedIds = new Set(active.sharedWith.map((u) => u.id));
  const candidates = state.users.filter(
    (u) => u.id !== state.currentUserId && !sharedIds.has(u.id)
  );

  if (!candidates.length) {
    const option = document.createElement("option");
    option.textContent = "Everyone has access";
    option.value = "";
    el.shareSelect.appendChild(option);
    el.shareSelect.disabled = true;
    el.shareButton.disabled = true;
    return;
  }

  el.shareSelect.disabled = false;
  el.shareButton.disabled = false;
  candidates.forEach((user) => {
    const option = document.createElement("option");
    option.value = user.id;
    option.textContent = `${user.name}`;
    el.shareSelect.appendChild(option);
  });
}

/* ============================================================
   RENDER — SHARED-WITH CHIPS
   ============================================================ */

function renderSharedWith() {
  const active = getActiveDocument();
  el.sharedWithList.innerHTML = "";
  if (!active || !active.sharedWith.length) return;

  active.sharedWith.forEach((user) => {
    const initials = user.name
      .split(" ")
      .map((n) => n[0])
      .slice(0, 2)
      .join("")
      .toUpperCase();

    const chip = document.createElement("span");
    chip.className = "chip";
    chip.innerHTML = `<span class="chip-avatar" aria-hidden="true">${initials}</span>${user.name}`;
    el.sharedWithList.appendChild(chip);
  });
}

/* ============================================================
   RENDER — DOCUMENT LIST
   ============================================================ */

function renderDocuments() {
  el.documentList.innerHTML = "";
  el.docCount.textContent = String(state.documents.length);

  if (!state.documents.length) {
    const empty = document.createElement("div");
    empty.className = "doc-empty-state";
    empty.innerHTML = `
      <div class="doc-empty-icon">📄</div>
      <p class="doc-empty-text">No documents yet.<br>Create one or import a file to begin.</p>
    `;
    el.documentList.appendChild(empty);
    return;
  }

  const owned = state.documents.filter((doc) => doc.access === "owner");
  const shared = state.documents.filter((doc) => doc.access === "shared");

  if (owned.length) appendDocGroup("Owned by you", owned);
  if (shared.length) appendDocGroup("Shared with you", shared);
}

function appendDocGroup(label, docs) {
  const group = document.createElement("div");
  group.className = "doc-group";

  const heading = document.createElement("p");
  heading.className = "doc-group-label";
  heading.textContent = label;
  group.appendChild(heading);

  docs.forEach((doc) => {
    const fragment = el.documentItemTemplate.content.cloneNode(true);
    const wrapper = fragment.querySelector(".doc-item");
    const bodyBtn = fragment.querySelector(".doc-item-body");
    const titleEl = fragment.querySelector(".doc-item-title");
    const metaEl = fragment.querySelector(".doc-item-meta");
    const deleteBtn = fragment.querySelector(".doc-delete-btn");

    wrapper.classList.add(doc.access === "owner" ? "owner" : "shared");
    if (doc.id === state.activeDocumentId) wrapper.classList.add("active");

    titleEl.textContent = doc.title || "Untitled";
    metaEl.textContent = `Updated ${formatRelative(doc.updatedAt)}`;

    bodyBtn.addEventListener("click", () => openDocument(doc.id));

    // Only owners can delete
    if (doc.access === "owner") {
      deleteBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        requestDeleteDocument(doc.id, doc.title);
      });
    } else {
      deleteBtn.remove();
    }

    group.appendChild(fragment);
  });

  el.documentList.appendChild(group);
}

/* ============================================================
   RENDER — ACTIVE DOCUMENT
   ============================================================ */

function renderActiveDocument() {
  const active = getActiveDocument();

  if (!active) {
    el.titleInput.value = "";
    el.titleInput.disabled = true;
    el.editor.innerHTML = "";
    el.editor.setAttribute("contenteditable", "false");
    el.accessBadge.textContent = "No document selected";
    el.accessBadge.className = "access-badge empty";
    el.editorOverlay.classList.add("visible");
    el.editorOverlay.setAttribute("aria-hidden", "false");
    el.wordCount.textContent = "";
    renderShareTargets();
    renderSharedWith();
    return;
  }

  el.editorOverlay.classList.remove("visible");
  el.editorOverlay.setAttribute("aria-hidden", "true");
  el.titleInput.disabled = false;

  if (el.titleInput.value !== active.title) {
    el.titleInput.value = active.title;
  }

  const nextContent = active.content || "<p></p>";
  if (el.editor.innerHTML !== nextContent) {
    el.editor.innerHTML = nextContent;
  }
  el.editor.setAttribute("contenteditable", "true");

  if (active.access === "owner") {
    el.accessBadge.textContent = "Owner";
    el.accessBadge.className = "access-badge owner";
  } else {
    el.accessBadge.textContent = "Shared with you";
    el.accessBadge.className = "access-badge shared";
  }

  updateWordCount();
  renderShareTargets();
  renderSharedWith();
}

/* ============================================================
   RENDER — TOOLBAR ACTIVE STATES
   ============================================================ */

function updateToolbarState() {
  const commands = ["bold", "italic", "underline", "strikeThrough",
                    "insertUnorderedList", "insertOrderedList"];
  commands.forEach((cmd) => {
    const btn = el.toolbar.querySelector(`[data-command="${cmd}"]`);
    if (!btn) return;
    try {
      const active = document.queryCommandState(cmd);
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-pressed", String(active));
    } catch {
      // ignore unsupported commands
    }
  });
}

/* ============================================================
   DATA LOADING
   ============================================================ */

async function loadUsers() {
  const payload = await fetch("/api/users").then((r) => r.json());
  state.users = payload.users || [];
  if (!state.users.some((u) => u.id === state.currentUserId)) {
    state.currentUserId = state.users[0]?.id || "";
  }
  renderUsers();
}

async function loadDocuments() {
  const payload = await api("/api/documents");
  state.documents = payload.documents || [];

  if (!state.documents.some((doc) => doc.id === state.activeDocumentId)) {
    state.activeDocumentId = state.documents[0]?.id || null;
  }

  renderDocuments();
  renderActiveDocument();
}

/* ============================================================
   DOCUMENT ACTIONS
   ============================================================ */

function upsertDocument(doc) {
  const idx = state.documents.findIndex((d) => d.id === doc.id);
  if (idx === -1) {
    state.documents.unshift(doc);
  } else {
    state.documents[idx] = doc;
  }
  state.documents.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  renderDocuments();
}

async function openDocument(docId) {
  state.activeDocumentId = docId;
  renderDocuments();
  setStatus("Loading…");

  try {
    const payload = await api(`/api/documents/${docId}`);
    upsertDocument(payload.document);
    renderActiveDocument();
    setStatus("Document loaded.");
    closeMobileSidebar();
  } catch (err) {
    showToast(err.message, "error");
    setStatus(err.message, "error");
  }
}

async function createDocument() {
  try {
    const payload = await api("/api/documents", {
      method: "POST",
      body: JSON.stringify({ title: "Untitled document" })
    });
    state.activeDocumentId = payload.document.id;
    upsertDocument(payload.document);
    renderActiveDocument();
    el.titleInput.focus();
    el.titleInput.select();
    setStatus("New document created.");
    showToast("Document created!", "success", 2500);
    closeMobileSidebar();
  } catch (err) {
    showToast(err.message, "error");
    setStatus(err.message, "error");
  }
}

async function saveDocument(partial) {
  const active = getActiveDocument();
  if (!active) return;

  state.saving = true;
  setStatus("Saving…");
  el.saveStatus.classList.add("saving-pulse");

  try {
    const payload = await api(`/api/documents/${active.id}`, {
      method: "PUT",
      body: JSON.stringify(partial)
    });
    upsertDocument(payload.document);
    renderShareTargets();
    renderSharedWith();
    setStatus("All changes saved.", "success");
  } finally {
    state.saving = false;
    el.saveStatus.classList.remove("saving-pulse");
  }
}

function debounceSave(partialFactory, delay = 600) {
  clearTimeout(state.saveTimer);
  setStatus("Unsaved changes…");
  state.saveTimer = setTimeout(async () => {
    try {
      await saveDocument(partialFactory());
    } catch (err) {
      setStatus(err.message, "error");
      showToast("Save failed: " + err.message, "error");
    }
  }, delay);
}

async function shareDocument() {
  const active = getActiveDocument();
  if (!active) return;

  const targetUserId = el.shareSelect.value;
  if (!targetUserId) return;

  const targetUser = state.users.find((u) => u.id === targetUserId);
  const name = targetUser ? targetUser.name : targetUserId;

  try {
    el.shareButton.disabled = true;
    const payload = await api(`/api/documents/${active.id}/share`, {
      method: "POST",
      body: JSON.stringify({ targetUserId })
    });
    upsertDocument(payload.document);
    renderActiveDocument();
    setStatus("Access granted.");
    showToast(`Shared with ${name}`, "success", 2800);
  } catch (err) {
    showToast(err.message, "error");
    setStatus(err.message, "error");
  } finally {
    el.shareButton.disabled = false;
  }
}

/* ---- Delete document ---- */

function requestDeleteDocument(docId, docTitle) {
  state.pendingDeleteId = docId;
  el.deleteModalBody.textContent = `"${docTitle}" will be permanently deleted. This cannot be undone.`;
  el.deleteModal.classList.remove("hidden");
  el.deleteConfirmBtn.focus();
}

async function confirmDelete() {
  const docId = state.pendingDeleteId;
  if (!docId) return;

  el.deleteModal.classList.add("hidden");
  state.pendingDeleteId = null;

  try {
    await api(`/api/documents/${docId}`, { method: "DELETE" });

    // Remove from state
    state.documents = state.documents.filter((d) => d.id !== docId);
    if (state.activeDocumentId === docId) {
      state.activeDocumentId = state.documents[0]?.id || null;
    }
    renderDocuments();
    renderActiveDocument();
    showToast("Document deleted.", "info", 2500);
    setStatus("Document deleted.");
  } catch (err) {
    showToast(err.message, "error");
  }
}

function cancelDelete() {
  state.pendingDeleteId = null;
  el.deleteModal.classList.add("hidden");
}

/* ---- File import ---- */

async function importFile(event) {
  event.preventDefault();
  const file = el.fileInput.files[0];
  if (!file) {
    showToast("Please select a file to import.", "warning");
    return;
  }

  const formData = new FormData();
  formData.append("file", file);

  el.importButton.disabled = true;
  el.importButton.innerHTML = `<span class="spinner"></span> Importing…`;

  try {
    const payload = await api("/api/documents/import", {
      method: "POST",
      body: formData
    });
    state.activeDocumentId = payload.document.id;
    upsertDocument(payload.document);
    renderActiveDocument();
    el.importForm.reset();
    el.fileSelectedName.style.display = "none";
    el.fileSelectedName.textContent = "";
    setStatus(`Imported "${file.name}" as a new document.`);
    showToast(`Imported "${file.name}"`, "success");
    closeMobileSidebar();
  } catch (err) {
    showToast(err.message, "error");
    setStatus(err.message, "error");
  } finally {
    el.importButton.disabled = false;
    el.importButton.innerHTML = `<span>⬆</span> Import as document`;
  }
}

/* ============================================================
   MOBILE SIDEBAR
   ============================================================ */

function openMobileSidebar() {
  el.sidebar.classList.add("open");
  el.sidebarBackdrop.classList.add("visible");
  el.mobileSidebarToggle.setAttribute("aria-expanded", "true");
  document.body.style.overflow = "hidden";
}

function closeMobileSidebar() {
  el.sidebar.classList.remove("open");
  el.sidebarBackdrop.classList.remove("visible");
  el.mobileSidebarToggle.setAttribute("aria-expanded", "false");
  document.body.style.overflow = "";
}

/* ============================================================
   EVENT BINDINGS
   ============================================================ */

function bindEvents() {

  /* ---- Mobile sidebar toggle ---- */
  el.mobileSidebarToggle.addEventListener("click", () => {
    const isOpen = el.sidebar.classList.contains("open");
    isOpen ? closeMobileSidebar() : openMobileSidebar();
  });
  el.sidebarBackdrop.addEventListener("click", closeMobileSidebar);

  /* ---- User switch ---- */
  el.userSelect.addEventListener("change", async (e) => {
    state.currentUserId = e.target.value;
    localStorage.setItem("ajaia-user", state.currentUserId);
    state.activeDocumentId = null;
    setStatus("Switching user…");
    try {
      await loadDocuments();
      showToast(`Switched to ${e.target.options[e.target.selectedIndex].text.split(" (")[0]}`, "info", 2000);
    } catch (err) {
      showToast(err.message, "error");
    }
  });

  /* ---- New document ---- */
  el.newDocButton.addEventListener("click", createDocument);

  /* ---- File input display ---- */
  el.fileInput.addEventListener("change", () => {
    const file = el.fileInput.files[0];
    if (file) {
      el.fileSelectedName.textContent = `📎 ${file.name}`;
      el.fileSelectedName.style.display = "block";
    } else {
      el.fileSelectedName.style.display = "none";
    }
  });

  /* ---- Drag-over styling ---- */
  el.fileDropArea.addEventListener("dragover", (e) => {
    e.preventDefault();
    el.fileDropArea.classList.add("drag-over");
  });
  el.fileDropArea.addEventListener("dragleave", () => {
    el.fileDropArea.classList.remove("drag-over");
  });
  el.fileDropArea.addEventListener("drop", (e) => {
    e.preventDefault();
    el.fileDropArea.classList.remove("drag-over");
    const dt = e.dataTransfer;
    if (dt && dt.files.length) {
      el.fileInput.files = dt.files;
      el.fileInput.dispatchEvent(new Event("change"));
    }
  });

  /* ---- Import form ---- */
  el.importForm.addEventListener("submit", importFile);

  /* ---- Title input ---- */
  el.titleInput.addEventListener("input", () => {
    patchActiveDocumentState({ title: el.titleInput.value }, { renderList: true });
    debounceSave(() => ({ title: el.titleInput.value }));
  });

  /* ---- Editor content ---- */
  el.editor.addEventListener("input", () => {
    patchActiveDocumentState({ content: el.editor.innerHTML });
    debounceSave(() => ({ content: el.editor.innerHTML }));
    updateWordCount();
  });

  el.editor.addEventListener("keyup", updateToolbarState);
  el.editor.addEventListener("mouseup", updateToolbarState);

  /* ---- Keyboard shortcuts ---- */
  el.editor.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === "s") {
      e.preventDefault();
      clearTimeout(state.saveTimer);
      saveDocument({ content: el.editor.innerHTML }).catch((err) => {
        showToast(err.message, "error");
      });
    }
  });

  /* ---- Toolbar buttons ---- */
  el.toolbar.addEventListener("click", (e) => {
    const btn = e.target.closest(".toolbar-btn");
    if (!btn || !btn.dataset.command) return;
    e.preventDefault();

    const command = btn.dataset.command;
    try {
      document.execCommand(command, false, null);
    } catch {
      // ignore
    }
    el.editor.focus();
    updateToolbarState();
    debounceSave(() => ({ content: el.editor.innerHTML }), 400);
  });

  /* ---- Format/heading select ---- */
  el.formatSelect.addEventListener("change", () => {
    const val = el.formatSelect.value;
    if (!val) {
      document.execCommand("formatBlock", false, "p");
    } else {
      document.execCommand("formatBlock", false, val);
    }
    el.editor.focus();
    el.formatSelect.value = "";
    debounceSave(() => ({ content: el.editor.innerHTML }), 400);
  });

  /* ---- Share ---- */
  el.shareButton.addEventListener("click", shareDocument);

  /* ---- Delete modal ---- */
  el.deleteConfirmBtn.addEventListener("click", confirmDelete);
  el.deleteCancelBtn.addEventListener("click", cancelDelete);
  el.deleteModal.addEventListener("click", (e) => {
    if (e.target === el.deleteModal) cancelDelete();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !el.deleteModal.classList.contains("hidden")) {
      cancelDelete();
    }
  });
}

/* ============================================================
   STATE PATCH
   ============================================================ */

function patchActiveDocumentState(partial, options = {}) {
  const active = getActiveDocument();
  if (!active) return;
  Object.assign(active, partial);
  if (options.renderList) renderDocuments();
}

/* ============================================================
   BOOT
   ============================================================ */

async function boot() {
  try {
    await loadUsers();
    bindEvents();
    await loadDocuments();
    setStatus("Workspace ready.");
  } catch (err) {
    setStatus(err.message, "error");
    showToast("Failed to load workspace: " + err.message, "error", 6000);
  }
}

boot();
