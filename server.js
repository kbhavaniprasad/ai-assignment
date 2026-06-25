const http = require("node:http");
const fs = require("node:fs/promises");
const path = require("node:path");
const crypto = require("node:crypto");
const { URL } = require("node:url");

const PORT = process.env.PORT || 3000;
const ROOT = __dirname;
const PUBLIC_DIR = path.join(ROOT, "public");
const DATA_DIR = path.join(ROOT, "data");

const SEEDED_USERS = [
  { id: "alice", name: "Alice Johnson", email: "alice@ajaia.dev" },
  { id: "bob", name: "Bob Singh", email: "bob@ajaia.dev" },
  { id: "carol", name: "Carol Chen", email: "carol@ajaia.dev" }
];

const MIME_TYPES = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".txt": "text/plain; charset=utf-8"
};

function getStorePath() {
  return process.env.AJAIA_STORE_PATH || path.join(DATA_DIR, "store.json");
}

function getUploadsDir() {
  return process.env.AJAIA_UPLOADS_DIR || path.join(DATA_DIR, "uploads");
}

async function ensureStore() {
  await fs.mkdir(PUBLIC_DIR, { recursive: true });
  await fs.mkdir(getUploadsDir(), { recursive: true });
  try {
    await fs.access(getStorePath());
  } catch {
    const now = new Date().toISOString();
    const initialDocumentId = crypto.randomUUID();
    const initialStore = {
      users: SEEDED_USERS,
      documents: [
        {
          id: initialDocumentId,
          ownerId: "alice",
          title: "Launch Brief",
          content:
            "<h1>Launch Brief</h1><p>Start with a crisp summary, then capture decisions, risks, and next steps.</p><ul><li>Audience: Product and Engineering</li><li>Status: Draft</li></ul>",
          attachments: [],
          createdAt: now,
          updatedAt: now
        }
      ],
      shares: [
        {
          id: crypto.randomUUID(),
          documentId: initialDocumentId,
          ownerId: "alice",
          userId: "bob",
          createdAt: now
        }
      ]
    };
    await fs.writeFile(getStorePath(), JSON.stringify(initialStore, null, 2));
  }
}

async function readStore() {
  await ensureStore();
  const raw = await fs.readFile(getStorePath(), "utf8");
  return JSON.parse(raw);
}

async function writeStore(store) {
  await fs.writeFile(getStorePath(), JSON.stringify(store, null, 2));
}

function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store"
  });
  res.end(JSON.stringify(payload));
}

function sendText(res, statusCode, text) {
  res.writeHead(statusCode, {
    "Content-Type": "text/plain; charset=utf-8"
  });
  res.end(text);
}

function sanitizeHtml(html) {
  if (typeof html !== "string") {
    return "";
  }

  return html
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, "")
    .replace(/\son\w+="[^"]*"/gi, "")
    .replace(/\son\w+='[^']*'/gi, "")
    .replace(/javascript:/gi, "");
}

function getUserId(req) {
  const userId = req.headers["x-user-id"];
  return typeof userId === "string" ? userId.trim() : "";
}

function parseJsonBody(req) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk.toString();
      if (body.length > 5_000_000) {
        reject(new Error("Payload too large"));
        req.destroy();
      }
    });
    req.on("end", () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch {
        reject(new Error("Invalid JSON"));
      }
    });
    req.on("error", reject);
  });
}

function parseMultipart(req) {
  return new Promise((resolve, reject) => {
    const type = req.headers["content-type"] || "";
    const match = type.match(/boundary=(?:"([^"]+)"|([^;]+))/i);
    if (!match) {
      reject(new Error("Missing multipart boundary"));
      return;
    }

    const boundary = `--${match[1] || match[2]}`;
    const chunks = [];

    req.on("data", (chunk) => {
      chunks.push(chunk);
    });

    req.on("end", () => {
      const buffer = Buffer.concat(chunks);
      const body = buffer.toString("binary");
      const parts = body.split(boundary).slice(1, -1);
      const parsed = {};

      for (const part of parts) {
        const trimmed = part.replace(/^\r\n/, "").replace(/\r\n$/, "");
        const splitIndex = trimmed.indexOf("\r\n\r\n");
        if (splitIndex === -1) {
          continue;
        }

        const rawHeaders = trimmed.slice(0, splitIndex);
        const content = trimmed.slice(splitIndex + 4).replace(/\r\n$/, "");
        const nameMatch = rawHeaders.match(/name="([^"]+)"/i);
        if (!nameMatch) {
          continue;
        }

        const fieldName = nameMatch[1];
        const filenameMatch = rawHeaders.match(/filename="([^"]*)"/i);
        if (filenameMatch) {
          parsed[fieldName] = {
            filename: path.basename(filenameMatch[1]),
            buffer: Buffer.from(content, "binary")
          };
        } else {
          parsed[fieldName] = content;
        }
      }

      resolve(parsed);
    });

    req.on("error", reject);
  });
}

function requireUser(store, req, res) {
  const userId = getUserId(req);
  const user = store.users.find((item) => item.id === userId);
  if (!user) {
    sendJson(res, 401, { error: "Choose a seeded user to continue." });
    return null;
  }
  return user;
}

function serializeDocument(store, document, currentUserId) {
  const owner = store.users.find((user) => user.id === document.ownerId);
  const sharedWith = store.shares
    .filter((share) => share.documentId === document.id)
    .map((share) => {
      const user = store.users.find((entry) => entry.id === share.userId);
      return user ? { id: user.id, name: user.name, email: user.email } : null;
    })
    .filter(Boolean);

  return {
    ...document,
    owner,
    sharedWith,
    access: document.ownerId === currentUserId ? "owner" : "shared"
  };
}

function listDocumentsForUser(store, userId) {
  const sharedIds = new Set(
    store.shares.filter((share) => share.userId === userId).map((share) => share.documentId)
  );
  const visibleDocs = store.documents.filter(
    (doc) => doc.ownerId === userId || sharedIds.has(doc.id)
  );

  return visibleDocs
    .map((doc) => serializeDocument(store, doc, userId))
    .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt));
}

function canAccessDocument(store, documentId, userId) {
  return store.documents.find(
    (doc) =>
      doc.id === documentId &&
      (doc.ownerId === userId ||
        store.shares.some((share) => share.documentId === documentId && share.userId === userId))
  );
}

async function serveStatic(req, res, pathname) {
  const targetPath =
    pathname === "/"
      ? path.join(PUBLIC_DIR, "index.html")
      : path.join(PUBLIC_DIR, pathname.replace(/^\/+/, ""));

  if (!targetPath.startsWith(PUBLIC_DIR)) {
    sendText(res, 403, "Forbidden");
    return;
  }

  try {
    const file = await fs.readFile(targetPath);
    const ext = path.extname(targetPath).toLowerCase();
    res.writeHead(200, {
      "Content-Type": MIME_TYPES[ext] || "application/octet-stream"
    });
    res.end(file);
  } catch {
    sendText(res, 404, "Not found");
  }
}

async function handleApi(req, res, url) {
  const store = await readStore();
  const { pathname } = url;

  if (req.method === "GET" && pathname === "/api/users") {
    sendJson(res, 200, { users: store.users });
    return;
  }

  if (req.method === "GET" && pathname === "/api/documents") {
    const user = requireUser(store, req, res);
    if (!user) {
      return;
    }
    sendJson(res, 200, { documents: listDocumentsForUser(store, user.id) });
    return;
  }

  if (req.method === "POST" && pathname === "/api/documents") {
    const user = requireUser(store, req, res);
    if (!user) {
      return;
    }

    const body = await parseJsonBody(req).catch((error) => ({ __error: error.message }));
    if (body.__error) {
      sendJson(res, 400, { error: body.__error });
      return;
    }

    const now = new Date().toISOString();
    const title = typeof body.title === "string" && body.title.trim() ? body.title.trim() : "Untitled document";
    const document = {
      id: crypto.randomUUID(),
      ownerId: user.id,
      title,
      content: "<p></p>",
      attachments: [],
      createdAt: now,
      updatedAt: now
    };
    store.documents.push(document);
    await writeStore(store);
    sendJson(res, 201, { document: serializeDocument(store, document, user.id) });
    return;
  }

  if (pathname === "/api/documents/import" && req.method === "POST") {
    const user = requireUser(store, req, res);
    if (!user) {
      return;
    }

    const fields = await parseMultipart(req).catch((error) => ({ __error: error.message }));
    if (fields.__error) {
      sendJson(res, 400, { error: fields.__error });
      return;
    }

    const uploadedFile = fields.file;
    if (!uploadedFile || !uploadedFile.filename) {
      sendJson(res, 400, { error: "Choose a .txt, .md, or .html file to import." });
      return;
    }

    const ext = path.extname(uploadedFile.filename).toLowerCase();
    if (![".txt", ".md", ".html"].includes(ext)) {
      sendJson(res, 400, { error: "Supported import types: .txt, .md, .html" });
      return;
    }

    const now = new Date().toISOString();
    const savedName = `${Date.now()}-${uploadedFile.filename.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
    await fs.writeFile(path.join(getUploadsDir(), savedName), uploadedFile.buffer);

    let content = uploadedFile.buffer.toString("utf8");
    if (ext === ".txt") {
      content = textToHtml(content);
    } else if (ext === ".md") {
      content = markdownToHtml(content);
    } else {
      content = sanitizeHtml(content);
    }

    const title = path.basename(uploadedFile.filename, ext);
    const document = {
      id: crypto.randomUUID(),
      ownerId: user.id,
      title,
      content,
      attachments: [
        {
          id: crypto.randomUUID(),
          originalName: uploadedFile.filename,
          storedName: savedName,
          uploadedAt: now
        }
      ],
      createdAt: now,
      updatedAt: now
    };

    store.documents.push(document);
    await writeStore(store);
    sendJson(res, 201, { document: serializeDocument(store, document, user.id) });
    return;
  }

  const documentMatch = pathname.match(/^\/api\/documents\/([^/]+)$/);
  if (documentMatch) {
    const user = requireUser(store, req, res);
    if (!user) {
      return;
    }

    const documentId = documentMatch[1];
    const document = canAccessDocument(store, documentId, user.id);
    if (!document) {
      sendJson(res, 404, { error: "Document not found or not shared with you." });
      return;
    }

    if (req.method === "GET") {
      sendJson(res, 200, { document: serializeDocument(store, document, user.id) });
      return;
    }

    if (req.method === "PUT") {
      const body = await parseJsonBody(req).catch((error) => ({ __error: error.message }));
      if (body.__error) {
        sendJson(res, 400, { error: body.__error });
        return;
      }

      if (body.title !== undefined) {
        const nextTitle = String(body.title || "").trim();
        if (!nextTitle) {
          sendJson(res, 400, { error: "Document title cannot be empty." });
          return;
        }
        document.title = nextTitle;
      }

      if (body.content !== undefined) {
        document.content = sanitizeHtml(String(body.content || ""));
      }

      document.updatedAt = new Date().toISOString();
      await writeStore(store);
      sendJson(res, 200, { document: serializeDocument(store, document, user.id) });
      return;
    }

    if (req.method === "DELETE") {
      if (document.ownerId !== user.id) {
        sendJson(res, 403, { error: "Only the owner can delete this document." });
        return;
      }
      store.documents = store.documents.filter((doc) => doc.id !== documentId);
      store.shares = store.shares.filter((share) => share.documentId !== documentId);
      await writeStore(store);
      sendJson(res, 200, { deleted: documentId });
      return;
    }
  }

  const shareMatch = pathname.match(/^\/api\/documents\/([^/]+)\/share$/);
  if (shareMatch && req.method === "POST") {
    const user = requireUser(store, req, res);
    if (!user) {
      return;
    }

    const documentId = shareMatch[1];
    const document = store.documents.find((doc) => doc.id === documentId);
    if (!document || document.ownerId !== user.id) {
      sendJson(res, 403, { error: "Only the owner can share this document." });
      return;
    }

    const body = await parseJsonBody(req).catch((error) => ({ __error: error.message }));
    if (body.__error) {
      sendJson(res, 400, { error: body.__error });
      return;
    }

    const targetUserId = String(body.targetUserId || "");
    if (!store.users.some((entry) => entry.id === targetUserId)) {
      sendJson(res, 400, { error: "Pick a valid teammate to share with." });
      return;
    }

    if (targetUserId === user.id) {
      sendJson(res, 400, { error: "You already own this document." });
      return;
    }

    const existingShare = store.shares.find(
      (share) => share.documentId === documentId && share.userId === targetUserId
    );
    if (existingShare) {
      sendJson(res, 409, { error: "That teammate already has access." });
      return;
    }

    store.shares.push({
      id: crypto.randomUUID(),
      documentId,
      ownerId: user.id,
      userId: targetUserId,
      createdAt: new Date().toISOString()
    });
    await writeStore(store);
    sendJson(res, 201, { document: serializeDocument(store, document, user.id) });
    return;
  }

  sendJson(res, 404, { error: "API route not found." });
}

function textToHtml(text) {
  return text
    .split(/\r?\n\r?\n/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean)
    .map(
      (paragraph) =>
        `<p>${paragraph
          .replace(/&/g, "&amp;")
          .replace(/</g, "&lt;")
          .replace(/>/g, "&gt;")
          .replace(/\r?\n/g, "<br>")}</p>`
    )
    .join("");
}

function markdownToHtml(markdown) {
  const safe = markdown
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

  return safe
    .split(/\r?\n\r?\n/)
    .map((block) => {
      const trimmed = block.trim();
      if (!trimmed) {
        return "";
      }
      if (trimmed.startsWith("# ")) {
        return `<h1>${trimmed.slice(2)}</h1>`;
      }
      if (trimmed.startsWith("## ")) {
        return `<h2>${trimmed.slice(3)}</h2>`;
      }
      if (/^[-*]\s+/m.test(trimmed)) {
        const items = trimmed
          .split(/\r?\n/)
          .map((line) => line.replace(/^[-*]\s+/, "").trim())
          .filter(Boolean)
          .map((item) => `<li>${item}</li>`)
          .join("");
        return `<ul>${items}</ul>`;
      }
      return `<p>${trimmed.replace(/\r?\n/g, "<br>")}</p>`;
    })
    .join("");
}

function createServer() {
  return http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, `http://${req.headers.host}`);
      if (url.pathname.startsWith("/api/")) {
        await handleApi(req, res, url);
        return;
      }
      await serveStatic(req, res, url.pathname);
    } catch (error) {
      console.error(error);
      sendJson(res, 500, { error: "Unexpected server error." });
    }
  });
}

if (require.main === module) {
  ensureStore()
    .then(() => {
      createServer().listen(PORT, () => {
        console.log(`Ajaia Docs Lite is running on http://localhost:${PORT}`);
      });
    })
    .catch((error) => {
      console.error("Failed to start server", error);
      process.exit(1);
    });
}

module.exports = {
  SEEDED_USERS,
  createServer,
  ensureStore,
  markdownToHtml,
  sanitizeHtml,
  textToHtml
};
