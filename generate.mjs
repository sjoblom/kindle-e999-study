#!/usr/bin/env node
// Regenerates the 14 test EPUBs of the 9 December 2026 Send to Kindle E999 experiment.
//
//   npm ci                        # installs fflate 0.8.3, the only dependency
//   node generate.mjs             # writes epubs/*.epub and epubs/SHA256SUMS.txt
//   node generate.mjs out/        # writes them somewhere else
//   node generate.mjs --check     # rebuilds in memory and compares with epubs/, SHA256SUMS.txt,
//                                 # results.json and results.csv; exits 1 on any mismatch
//
// One valid EPUB (01) and thirteen with ONE deliberate defect each. Every file has its own title and
// identifier, so a Kindle never treats two of them as the same book.
//
// All 14 outputs are byte-identical to the attachments of the emails sent on 9 Dec 2026, which were
// recovered from the sender's mailbox and are committed in epubs/. Round 2 (09-14) was made a day
// later than round 1, with its own date and wording; ROUND sets those differences apart.
//
// Output is deterministic. ZIP entry times are written in local time, so the time zone is pinned to
// UTC+1 (CET, where the files were made): without it, other time zones get different bytes.
process.env.TZ = "Etc/GMT-1"; // POSIX sign: Etc/GMT-1 is UTC+1

import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { strToU8, zipSync } from "fflate";

const HERE = dirname(fileURLToPath(import.meta.url));
// Round 1 (01-08) was made on 8 Dec, round 2 (09-14) on the morning of the test.
const ROUND = {
  1: { mtime: new Date("2026-12-08T12:00:00Z"), modified: "2026-12-08T00:00:00Z", kit: "E999 kit", footer: " note “Arrived” in the log." },
  2: { mtime: new Date("2026-12-09T09:00:00Z"), modified: "2026-12-09T00:00:00Z", kit: "Round 2 E999 kit", footer: "" },
};
const XML_DECL = `<?xml version="1.0" encoding="utf-8"?>\n`;

// `what` describes the defect. Round 1 prints it inside the book; round 2 prints `inBook` instead.
// Both must stay exactly as they were, or the bytes change.
export const KIT = [
  { n: 1, round: 1, file: "01-control-valid.epub", defect: "none", what: "None: the baseline. EPUB 3 with nav and NCX, mimetype first and stored, every XML file well-formed UTF-8." },
  { n: 2, round: 1, file: "02-bad-mimetype-order.epub", defect: "mimetype-order", what: "`mimetype` is the second ZIP entry (after `META-INF/container.xml`) and deflated, not stored." },
  { n: 3, round: 1, file: "03-macos-junk.epub", defect: "macos-junk", what: "Valid EPUB plus `__MACOSX/OEBPS/._chapter-1.xhtml`, `.DS_Store` and `OEBPS/.DS_Store`, as Finder's Compress adds them." },
  { n: 4, round: 1, file: "04-missing-xml-decl.epub", defect: "no-xml-decl", what: "`content.opf` and `chapter-1.xhtml` have no `<?xml version=\"1.0\" encoding=\"utf-8\"?>` line." },
  { n: 5, round: 1, file: "05-missing-dc-language.epub", defect: "no-language", what: "No `<dc:language>` in `content.opf`; everything else valid." },
  { n: 6, round: 1, file: "06-windows-1252-bytes.epub", defect: "cp1252-bytes", what: "`chapter-1.xhtml` says UTF-8, but its curly quotes, dash, é and ö are Windows-1252 bytes (0x93, 0x94, 0x92, 0x97, 0xE9, 0xF6): invalid UTF-8." },
  { n: 7, round: 1, file: "07-legacy-html-doctype.epub", defect: "html4-doctype", what: "`chapter-1.xhtml` has an HTML 4.01 doctype and HTML named entities (`&nbsp;` `&mdash;` `&rsquo;` `&ldquo;` `&rdquo;` `&eacute;` `&ouml;`) that XML doesn't define. A parser that doesn't fetch the HTML 4 DTD can't resolve them: xmllint rejects the file, Python's expat skips them silently." },
  { n: 8, round: 1, file: "08-bad-nav-href.epub", defect: "bad-nav-href", what: "The table of contents' (nav and NCX) second entry points to `missing chapter.xhtml#part two`: a file in neither the manifest nor the ZIP, with unescaped spaces." },
  { n: 9, round: 2, inBook: "<dc:language>und</dc:language> and no xml:lang or lang attributes anywhere.", file: "09-invalid-dc-language.epub", defect: "und-language", what: "`<dc:language>und</dc:language>` (undetermined), and no `lang` or `xml:lang` anywhere in the book." },
  { n: 10, round: 2, inBook: "Valid UTF-8 with non-ASCII chars, but neither XML declaration nor <meta charset>.", file: "10-no-charset-no-xml-decl.epub", defect: "no-charset-no-decl", what: "`chapter-1.xhtml` is UTF-8 with accented letters and curly quotes, but has neither the `<?xml ...?>` line nor `<meta charset=\"utf-8\"/>`. `content.opf` has no `<?xml ...?>` line either (as in 04)." },
  { n: 11, round: 2, inBook: "Malformed XML inside chapter-1.xhtml (bare &, unclosed <p>, stray </div>).", file: "11-broken-xhtml-xml.epub", defect: "broken-xml", what: "`chapter-1.xhtml` isn't well-formed XML: a bare `&`, an unclosed `<p>` and a stray `</div>`." },
  { n: 12, round: 2, inBook: "Manifest and spine reference chapter-2.xhtml which is missing from the ZIP.", file: "12-missing-spine-file.epub", defect: "missing-spine-file", what: "The manifest and spine list `chapter-2.xhtml`, which isn't in the ZIP." },
  { n: 13, round: 2, inBook: "META-INF/container.xml is omitted from the ZIP.", file: "13-missing-container.epub", defect: "missing-container", what: "No `META-INF/container.xml`, so nothing says where the package file is." },
  { n: 14, round: 2, inBook: "chapter-1.xhtml embeds pic.jpg (image/jpeg) whose bytes are 16 bytes of invalid garbage.", file: "14-corrupt-image.epub", defect: "corrupt-image", what: "The chapter shows `pic.jpg`, declared `image/jpeg`, which is the 16 bytes 00 01 02 … 0F, not a JPEG." },
];

const pad = (n) => String(n).padStart(2, "0");

// The chapter's words, with the characters 06 turns into Windows-1252 bytes.
const paragraphs = (k) => [
  `This is file ${pad(k.n)} of Postbook’s ${ROUND[k.round].kit}: ${k.file}.`,
  `What’s wrong with it on purpose: ${k.inBook ?? k.what.replace(/`/g, "")}`,
  `If you can read this on your Kindle, Amazon accepted the file —${ROUND[k.round].footer} A café in Malmö serves the test sentence with its accents intact.`,
];

const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function chapter(k) {
  const title = `E999 kit ${pad(k.n)}`;
  if (k.defect === "html4-doctype") {
    // The same text, written as legacy HTML would: entities instead of characters.
    const ent = (s) => esc(s).replace(/—/g, "&mdash;").replace(/“/g, "&ldquo;").replace(/”/g, "&rdquo;")
      .replace(/é/g, "&eacute;").replace(/ö/g, "&ouml;").replace(/’/g, "&rsquo;").replace(/ Kindle/g, "&nbsp;Kindle");
    return strToU8(`${XML_DECL}<!DOCTYPE HTML PUBLIC "-//W3C//DTD HTML 4.01 Transitional//EN" "http://www.w3.org/TR/html4/loose.dtd">
<html xmlns="http://www.w3.org/1999/xhtml" lang="en">
<head><title>${title}</title></head>
<body>
<h1 id="part-one">${title}</h1>
${paragraphs(k).map((p) => `<p>${ent(p)}</p>`).join("\n")}
</body>
</html>
`);
  }
  const bare = k.defect === "no-xml-decl" || k.defect === "no-charset-no-decl";
  const extra = k.defect === "broken-xml" ? `\n<p>Broken & unclosed paragraph</div>`
    : k.defect === "corrupt-image" ? `\n<p><img src="pic.jpg" alt="Corrupt test image"/></p>` : "";
  const xhtml = `${bare ? "" : XML_DECL}<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="en" xml:lang="en">
<head>${k.defect === "no-charset-no-decl" ? "" : `<meta charset="utf-8"/>`}<title>${title}</title></head>
<body>
<section epub:type="chapter">
<h1 id="part-one">${title}</h1>
${paragraphs(k).map((p) => `<p>${esc(p)}</p>`).join("\n")}${extra}
</section>
</body>
</html>
`;
  return k.defect === "cp1252-bytes" ? cp1252(xhtml) : strToU8(xhtml);
}

/** Encodes as Windows-1252, for the few non-ASCII characters the chapter uses. */
function cp1252(s) {
  const map = { "“": 0x93, "”": 0x94, "’": 0x92, "—": 0x97, "é": 0xe9, "ö": 0xf6 };
  const out = [];
  for (const ch of s) {
    const c = ch.codePointAt(0);
    if (c < 0x80) out.push(c);
    else if (map[ch] !== undefined) out.push(map[ch]);
    else throw new Error(`no Windows-1252 byte for ${ch}`);
  }
  return Uint8Array.from(out);
}

const bookId = (k) => `urn:uuid:e9990000-0000-4000-8000-${String(k.n).padStart(12, "0")}`;

function opf(k) {
  const bare = k.defect === "no-xml-decl" || k.defect === "no-charset-no-decl";
  return `${bare ? "" : XML_DECL}<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="bookid" xml:lang="en">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:identifier id="bookid">${bookId(k)}</dc:identifier>
    <dc:title>E999 kit ${pad(k.n)}: ${k.file.replace(/^\d+-|\.epub$/g, "")}</dc:title>
    <dc:creator>Postbook test kit</dc:creator>
${k.defect === "no-language" ? "" : `    <dc:language>${k.defect === "und-language" ? "und" : "en"}</dc:language>\n`}    <meta property="dcterms:modified">${ROUND[k.round].modified}</meta>
  </metadata>
  <manifest>
    <item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
    <item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>
    <item id="ch1" href="chapter-1.xhtml" media-type="application/xhtml+xml"/>
${k.defect === "missing-spine-file" ? `    <item id="ch2" href="chapter-2.xhtml" media-type="application/xhtml+xml"/>\n` : ""}${k.defect === "corrupt-image" ? `    <item id="img1" href="pic.jpg" media-type="image/jpeg"/>\n` : ""}  </manifest>
  <spine toc="ncx">
    <itemref idref="ch1"/>
${k.defect === "missing-spine-file" ? `    <itemref idref="ch2"/>\n` : ""}  </spine>
</package>
`;
}

/** The table of contents' entries: 08 adds one that points nowhere. */
const tocEntries = (k) => [
  { label: "The test", href: "chapter-1.xhtml#part-one" },
  ...(k.defect === "bad-nav-href" ? [{ label: "Part two", href: "missing chapter.xhtml#part two" }] : []),
];

function nav(k) {
  return `${XML_DECL}<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="en" xml:lang="en">
<head><meta charset="utf-8"/><title>Contents</title></head>
<body>
<nav epub:type="toc" id="toc">
<h1>Contents</h1>
<ol>
${tocEntries(k).map((e) => `<li><a href="${e.href}">${e.label}</a></li>`).join("\n")}
</ol>
</nav>
</body>
</html>
`;
}

function ncx(k) {
  return `${XML_DECL}<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1">
<head><meta name="dtb:uid" content="${bookId(k)}"/></head>
<docTitle><text>E999 kit ${pad(k.n)}</text></docTitle>
<navMap>
${tocEntries(k).map((e, i) => `<navPoint id="np${i + 1}" playOrder="${i + 1}"><navLabel><text>${e.label}</text></navLabel><content src="${e.href}"/></navPoint>`).join("\n")}
</navMap>
</ncx>
`;
}

const CONTAINER = `${XML_DECL}<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
  </rootfiles>
</container>
`;

// What Finder's Compress leaves behind: an AppleDouble file (magic 00 05 16 07) and a .DS_Store ("Bud1").
const APPLE_DOUBLE = Uint8Array.from([0x00, 0x05, 0x16, 0x07, 0x00, 0x02, 0x00, 0x00, ...strToU8("Mac OS X        "), 0x00, 0x00, ...new Array(56).fill(0)]);
// 16 bytes that aren't a JPEG (no FF D8 start): 00 01 02 ... 0F.
const CORRUPT_JPEG = Uint8Array.from({ length: 16 }, (_, i) => i);
const DS_STORE = Uint8Array.from([0x00, 0x00, 0x00, 0x01, ...strToU8("Bud1"), ...new Array(56).fill(0)]);

export function build(k) {
  const stored = (data) => [data, { level: 0 }];
  const mimetype = strToU8("application/epub+zip");
  const body = {
    "META-INF/container.xml": strToU8(CONTAINER),
    "OEBPS/content.opf": strToU8(opf(k)),
    "OEBPS/nav.xhtml": strToU8(nav(k)),
    "OEBPS/toc.ncx": strToU8(ncx(k)),
    "OEBPS/chapter-1.xhtml": chapter(k),
  };
  // fflate writes entries in key order.
  const entries = k.defect === "mimetype-order"
    ? { "META-INF/container.xml": body["META-INF/container.xml"], mimetype: [mimetype, { level: 6 }], ...body }
    : { mimetype: stored(mimetype), ...body };
  if (k.defect === "missing-container") delete entries["META-INF/container.xml"];
  if (k.defect === "corrupt-image") entries["OEBPS/pic.jpg"] = CORRUPT_JPEG;
  if (k.defect === "und-language") {
    // No language hint anywhere: strip every lang and xml:lang attribute.
    for (const name of Object.keys(entries)) {
      if (!/\.(xhtml|opf|ncx)$/.test(name)) continue;
      entries[name] = strToU8(new TextDecoder().decode(entries[name]).replace(/ (?:xml:)?lang="en"/g, ""));
    }
  }
  if (k.defect === "macos-junk") {
    entries[".DS_Store"] = DS_STORE;
    entries["OEBPS/.DS_Store"] = DS_STORE;
    entries["__MACOSX/OEBPS/._chapter-1.xhtml"] = APPLE_DOUBLE;
  }
  return zipSync(entries, { level: 6, mtime: ROUND[k.round].mtime });
}

const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");

/** RFC 4180 CSV: quoted fields, doubled quotes, commas and newlines inside quotes. */
function parseCsv(text) {
  const rows = [[]];
  let field = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") { rows.at(-1).push(field); field = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      rows.at(-1).push(field); field = ""; rows.push([]);
    } else field += c;
  }
  if (field || rows.at(-1).length) rows.at(-1).push(field);
  return rows.filter((r) => r.length > 1 || r[0]);
}
const sumsFile = (rows) => rows.map((r) => `${r.sha256}  ${r.file}\n`).join("");

function check() {
  const problems = [];
  const built = KIT.map((k) => ({ ...k, bytes: build(k) })).map((k) => ({ ...k, sha256: sha256(k.bytes) }));
  const json = JSON.parse(readFileSync(join(HERE, "results.json"), "utf8"));
  const csv = parseCsv(readFileSync(join(HERE, "results.csv"), "utf8"));
  const csvHead = csv[0];
  const [iFile, iSha, iBytes] = ["filename", "sha256", "bytes"].map((h) => csvHead.indexOf(h));
  const sums = readFileSync(join(HERE, "epubs", "SHA256SUMS.txt"), "utf8");
  if (sums !== sumsFile(built)) problems.push("epubs/SHA256SUMS.txt differs from the rebuilt files");
  for (const k of built) {
    const j = json.files.find((f) => f.filename === k.file);
    if (!j) problems.push(`${k.file}: missing from results.json`);
    else {
      if (j.sha256 !== k.sha256) problems.push(`${k.file}: results.json sha256 ${j.sha256} != rebuilt ${k.sha256}`);
      if (j.bytes !== k.bytes.length) problems.push(`${k.file}: results.json bytes ${j.bytes} != rebuilt ${k.bytes.length}`);
    }
    const row = csv.slice(1).find((c) => c[iFile] === k.file);
    if (!row) problems.push(`${k.file}: missing from results.csv`);
    else {
      if (row[iSha] !== k.sha256) problems.push(`${k.file}: results.csv sha256 ${row[iSha]} != rebuilt ${k.sha256}`);
      if (Number(row[iBytes]) !== k.bytes.length) problems.push(`${k.file}: results.csv bytes ${row[iBytes]} != rebuilt ${k.bytes.length}`);
    }
    let committed;
    try { committed = readFileSync(join(HERE, "epubs", k.file)); } catch { problems.push(`epubs/${k.file}: missing`); continue; }
    if (sha256(committed) !== k.sha256) problems.push(`epubs/${k.file}: committed file differs from the rebuilt one`);
  }
  for (const k of built) console.log(`${k.sha256}  ${k.file}`);
  if (problems.length) {
    console.error(`\n${problems.length} mismatch(es):\n- ${problems.join("\n- ")}`);
    process.exit(1);
  }
  console.log(`\nOK: all ${built.length} rebuilt files match epubs/, SHA256SUMS.txt, results.json and results.csv.`);
}

function generate(outDir) {
  mkdirSync(outDir, { recursive: true });
  const rows = KIT.map((k) => {
    const bytes = build(k);
    writeFileSync(join(outDir, k.file), bytes);
    console.log(`${k.file}  ${bytes.length} bytes`);
    return { file: k.file, sha256: sha256(bytes) };
  });
  writeFileSync(join(outDir, "SHA256SUMS.txt"), sumsFile(rows));
  console.log(`SHA256SUMS.txt\n${rows.length} files in ${outDir}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const arg = process.argv[2];
  if (arg === "--check") check();
  else generate(arg ?? join(HERE, "epubs"));
}
