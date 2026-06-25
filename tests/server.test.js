const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");

const { createServer, markdownToHtml, sanitizeHtml, textToHtml } = require("../server");

test("markdownToHtml converts headings and bullet lists", () => {
  const html = markdownToHtml("# Title\n\n- first\n- second");
  assert.match(html, /<h1>Title<\/h1>/);
  assert.match(html, /<ul><li>first<\/li><li>second<\/li><\/ul>/);
});

test("sanitizeHtml removes script tags and inline handlers", () => {
  const html = sanitizeHtml('<p onclick="alert(1)">Hello</p><script>alert(2)</script>');
  assert.equal(html.includes("script"), false);
  assert.equal(html.includes("onclick"), false);
  assert.match(html, /<p>Hello<\/p>/);
});

test("textToHtml preserves visible paragraph content", () => {
  const html = textToHtml("Alpha\nBeta\n\nGamma");
  assert.equal(html, "<p>Alpha<br>Beta</p><p>Gamma</p>");
});

test("documents can be imported, shared, and reopened from persisted storage", async () => {
  const tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), "ajaia-docs-test-"));
  process.env.AJAIA_STORE_PATH = path.join(tempRoot, "store.json");
  process.env.AJAIA_UPLOADS_DIR = path.join(tempRoot, "uploads");

  const server = createServer();
  await new Promise((resolve) => server.listen(0, resolve));
  const address = server.address();
  const baseUrl = `http://127.0.0.1:${address.port}`;

  try {
    const form = new FormData();
    form.append("file", new Blob(["# Imported Doc\n\n- one\n- two"], { type: "text/markdown" }), "imported.md");
    const importResponse = await fetch(`${baseUrl}/api/documents/import`, {
      method: "POST",
      headers: { "x-user-id": "alice" },
      body: form
    });
    assert.equal(importResponse.status, 201);
    const importedPayload = await importResponse.json();
    assert.equal(importedPayload.document.title, "imported");
    assert.match(importedPayload.document.content, /<h1>Imported Doc<\/h1>/);

    const shareResponse = await fetch(`${baseUrl}/api/documents/${importedPayload.document.id}/share`, {
      method: "POST",
      headers: {
        "x-user-id": "alice",
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ targetUserId: "carol" })
    });
    assert.equal(shareResponse.status, 201);

    const listResponse = await fetch(`${baseUrl}/api/documents`, {
      headers: { "x-user-id": "carol" }
    });
    assert.equal(listResponse.status, 200);
    const carolPayload = await listResponse.json();
    assert.equal(
      carolPayload.documents.some(
        (document) => document.id === importedPayload.document.id && document.access === "shared"
      ),
      true
    );

    const storedRaw = await fs.readFile(process.env.AJAIA_STORE_PATH, "utf8");
    const stored = JSON.parse(storedRaw);
    assert.equal(stored.documents.some((document) => document.id === importedPayload.document.id), true);
    assert.equal(stored.shares.some((share) => share.userId === "carol"), true);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    delete process.env.AJAIA_STORE_PATH;
    delete process.env.AJAIA_UPLOADS_DIR;
    await fs.rm(tempRoot, { recursive: true, force: true });
  }
});

test("DELETE document removes document and its shares; non-owner gets 403", async () => {
  const tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), "ajaia-docs-del-"));
  process.env.AJAIA_STORE_PATH = path.join(tempRoot, "store.json");
  process.env.AJAIA_UPLOADS_DIR = path.join(tempRoot, "uploads");

  const server = createServer();
  await new Promise((resolve) => server.listen(0, resolve));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;

  try {
    // Create a document as alice
    const createRes = await fetch(`${base}/api/documents`, {
      method: "POST",
      headers: { "x-user-id": "alice", "Content-Type": "application/json" },
      body: JSON.stringify({ title: "To Delete" })
    });
    assert.equal(createRes.status, 201);
    const { document: doc } = await createRes.json();

    // Share with bob
    const shareRes = await fetch(`${base}/api/documents/${doc.id}/share`, {
      method: "POST",
      headers: { "x-user-id": "alice", "Content-Type": "application/json" },
      body: JSON.stringify({ targetUserId: "bob" })
    });
    assert.equal(shareRes.status, 201);

    // Bob (non-owner) cannot delete
    const forbiddenRes = await fetch(`${base}/api/documents/${doc.id}`, {
      method: "DELETE",
      headers: { "x-user-id": "bob" }
    });
    assert.equal(forbiddenRes.status, 403);

    // Alice (owner) can delete
    const deleteRes = await fetch(`${base}/api/documents/${doc.id}`, {
      method: "DELETE",
      headers: { "x-user-id": "alice" }
    });
    assert.equal(deleteRes.status, 200);
    const delPayload = await deleteRes.json();
    assert.equal(delPayload.deleted, doc.id);

    // Document no longer visible to alice
    const listRes = await fetch(`${base}/api/documents`, {
      headers: { "x-user-id": "alice" }
    });
    const listPayload = await listRes.json();
    assert.equal(listPayload.documents.some((d) => d.id === doc.id), false);

    // Share also removed from store
    const raw = await fs.readFile(process.env.AJAIA_STORE_PATH, "utf8");
    const stored = JSON.parse(raw);
    assert.equal(stored.documents.some((d) => d.id === doc.id), false);
    assert.equal(stored.shares.some((s) => s.documentId === doc.id), false);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    delete process.env.AJAIA_STORE_PATH;
    delete process.env.AJAIA_UPLOADS_DIR;
    await fs.rm(tempRoot, { recursive: true, force: true });
  }
});

test("PUT document rejects empty title", async () => {
  const tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), "ajaia-docs-title-"));
  process.env.AJAIA_STORE_PATH = path.join(tempRoot, "store.json");
  process.env.AJAIA_UPLOADS_DIR = path.join(tempRoot, "uploads");

  const server = createServer();
  await new Promise((resolve) => server.listen(0, resolve));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;

  try {
    const createRes = await fetch(`${base}/api/documents`, {
      method: "POST",
      headers: { "x-user-id": "alice", "Content-Type": "application/json" },
      body: JSON.stringify({ title: "Valid Title" })
    });
    assert.equal(createRes.status, 201);
    const { document: doc } = await createRes.json();

    const putRes = await fetch(`${base}/api/documents/${doc.id}`, {
      method: "PUT",
      headers: { "x-user-id": "alice", "Content-Type": "application/json" },
      body: JSON.stringify({ title: "   " }) // only whitespace
    });
    assert.equal(putRes.status, 400);
    const body = await putRes.json();
    assert.ok(body.error, "Should return an error message");
  } finally {
    await new Promise((resolve) => server.close(resolve));
    delete process.env.AJAIA_STORE_PATH;
    delete process.env.AJAIA_UPLOADS_DIR;
    await fs.rm(tempRoot, { recursive: true, force: true });
  }
});

