# Send to Kindle E999: a 14-file EPUB experiment

On 9 December 2026, 14 EPUB files were emailed one at a time to a Kindle through Amazon's Send to Kindle service. File 01 was a valid EPUB 3. Files 02–14 each carried one deliberate defect, chosen from the causes commonly blamed for the E999 error ("E999 - Send to Kindle Internal Error").

**Result:** 13 of the 14 files were delivered. Only file 12, whose manifest and spine name a chapter that is not in the ZIP, was refused. Amazon's E999 email arrived 7 seconds after it was sent. File 06, a chapter declared as UTF-8 but encoded in Windows-1252, was delivered without an error, but its accented letters and curly quotes displayed as replacement characters (�).

This repository has the test files, a deterministic generator for them, the per-file results in JSON and CSV, a photo of file 06 on the device, and a template for reporting a replication.

## Contents

| Path | What |
|---|---|
| `epubs/*.epub` | The 14 test files (32 KB in all) |
| `epubs/SHA256SUMS.txt` | SHA-256 of each file, in `sha256sum` format |
| `generate.mjs` | Rebuilds the 14 files byte for byte, and checks them against the data (`--check`) |
| `results.json`, `results.csv` | Per-file round, defect, generator status, checksum, size, send time, outcome, bounce latency, notes |
| `REPLICATE.md` | Template for reporting a replication |
| `evidence/kindle-e999-kit-06.jpg` | File 06 as displayed on the Kindle |

## Method

- **Date:** 9 December 2026. Times are CET (UTC+01:00).
- **Route:** each file in its own email, as an attachment, sent from a Gmail address on the Amazon account's Approved Personal Document E-mail List to the device's `@kindle.com` address.
- **Spacing:** about 3 minutes between sends within each round, so that a bounce could not be attributed to the wrong file. File 01, the control, was sent first (09:20); files 02–08 followed from 10:06; round 2 (09–14) started at 10:38.
- **Outcome:** a file counts as arrived when it appeared in the Kindle's library and no error email came back. A bounce is Amazon's reply email to the sending address.
- **Files:** each file has its own title and `dc:identifier`, so the service could not treat two of them as the same document. Apart from that and its one defect, each round-1 file is identical to 01. Round-2 files share the same structure but differ slightly in wording and date (see Provenance).

### Limits

One Kindle, one Amazon account, one day, and the email route only. The web uploader (amazon.com/sendtokindle) and the Send to Kindle desktop and mobile apps were not tested with these files. Amazon can change its conversion service at any time, so a defect that was accepted on 9 December 2026 may not be accepted later. The test log does not record the device model or firmware version.

## Results

| # | File | The one defect | Round | Sent (CET) | Outcome |
|---|---|---|---|---|---|
| 01 | `01-control-valid.epub` | None: valid EPUB 3 with nav and NCX, `mimetype` first and stored | 1 | 09:20:30 | Arrived |
| 02 | `02-bad-mimetype-order.epub` | `mimetype` is the second ZIP entry and is deflated | 1 | 10:06:07 | Arrived |
| 03 | `03-macos-junk.epub` | `__MACOSX/` AppleDouble file and two `.DS_Store` files | 1 | 10:09:36 | Arrived |
| 04 | `04-missing-xml-decl.epub` | No `<?xml …?>` declaration in the chapter or the OPF | 1 | 10:12:52 | Arrived; accented text intact |
| 05 | `05-missing-dc-language.epub` | No `<dc:language>` | 1 | 10:16:08 | Arrived |
| 06 | `06-windows-1252-bytes.epub` | Chapter declares UTF-8 but is Windows-1252 bytes | 1 | 10:19:25 | **Arrived garbled:** "A caf� in Malm�" |
| 07 | `07-legacy-html-doctype.epub` | HTML 4.01 doctype and HTML named entities (`&mdash;`, `&eacute;` …) | 1 | 10:22:42 | Arrived; every entity displayed correctly |
| 08 | `08-bad-nav-href.epub` | Table of contents links to a missing file, with unescaped spaces | 1 | 10:26:00 | Arrived |
| 09 | `09-invalid-dc-language.epub` | `<dc:language>und</dc:language>`, no `lang`/`xml:lang` anywhere | 2 | 10:38:34 | Arrived |
| 10 | `10-no-charset-no-xml-decl.epub` | UTF-8 chapter with neither `<?xml …?>` nor `<meta charset>` (the OPF has no `<?xml …?>` either) | 2 | 10:41:54 | Arrived; accented text intact |
| 11 | `11-broken-xhtml-xml.epub` | Not well-formed: a bare `&`, an unclosed `<p>`, a stray `</div>` | 2 | 10:45:16 | Arrived; rendered past the unclosed `<p>` |
| 12 | `12-missing-spine-file.epub` | Manifest and spine name `chapter-2.xhtml`, not in the ZIP | 2 | 10:48:35 | **E999 bounce at 10:48:42 (7 s)** |
| 13 | `13-missing-container.epub` | No `META-INF/container.xml` | 2 | 10:52:07 | Arrived |
| 14 | `14-corrupt-image.epub` | The chapter's `pic.jpg` is 16 bytes (00 01 … 0F) that are not a JPEG | 2 | 10:55:25 | Arrived |

The bounce for file 12 was the only email from Amazon that day. It came from `do-not-reply@amazon.com` with the subject "There was a problem with the document(s) you sent to Kindle"; its body said the file "could not be delivered due to E999 - Send to Kindle Internal Error" and gave no other reason. Full defect descriptions, checksums and notes are in `results.json`.

![File 06 on the Kindle: "A caf� in Malm�", each accented letter and curly quote replaced by a replacement character](evidence/kindle-e999-kit-06.jpg)

## Provenance

**Every file in `epubs/` is the file that was sent.** Each was recovered on 14 December 2026 from the attachment of its email in the sender's Gmail Sent folder and compared byte for byte; `SHA256SUMS.txt` lists those checksums. `generate.mjs` reproduces all 14 exactly. Send times are the Date of each sent email, and the bounce time is the Date of Amazon's reply in the same mailbox. Arrival and how each book displayed were observed on the device and logged the same day.

The files were made in two rounds. Round 1 (01–08) was generated on 8 December 2026. Round 2 (09–14) was generated on the morning of the test, from the same base, with three incidental differences: the in-book wording ("Round 2 E999 kit", its own defect descriptions), the date (`dcterms:modified` and ZIP times of 9 December), and the corrupt picture's bytes. File 10's OPF also lacks the `<?xml …?>` declaration, the same omission file 04 tested on its own.

`generator_status` in `results.json` and `results.csv` is `original` for all 14.

## Regenerating the files

Requires Node.js 18 or later.

```bash
npm ci
node generate.mjs            # writes epubs/*.epub and epubs/SHA256SUMS.txt
node generate.mjs --check    # rebuilds in memory and compares with epubs/, SHA256SUMS.txt, results.json and results.csv
sha256sum -c epubs/SHA256SUMS.txt    # or, on macOS: cd epubs && shasum -a 256 -c SHA256SUMS.txt
```

The only dependency is the ZIP library [fflate](https://github.com/101arrowz/fflate), pinned to 0.8.3 in `package-lock.json`. ZIP entry timestamps are stored in local time, so `generate.mjs` pins its time zone to UTC+1, where the files were made; without that, the files would differ by a few bytes from one time zone to another. Round-1 entries are dated 8 December 2026, 13:00, round-2 entries 9 December 2026, 10:00.

To inspect a file: `unzip -l epubs/02-bad-mimetype-order.epub`, `unzip -p epubs/06-windows-1252-bytes.epub OEBPS/chapter-1.xhtml | xxd | head`, or `epubcheck epubs/12-missing-spine-file.epub`.

## Replicating

Send each file **in its own email or upload**, one at a time, waiting for each to settle (in the library, or bounced) before the next. Send 01 first: if the control does not arrive, the other results mean nothing.

The open questions, roughly in order of value:

1. **The same files through the web uploader** and the **Send to Kindle apps** (Windows, macOS, Android, iOS). These were not tested.
2. **Other Kindle models, firmware versions and Amazon marketplaces** (amazon.com, .co.uk, .de, .co.jp …).
3. **Later dates**, to see whether Amazon's behaviour changes.
4. **Calibre's EPUB-to-EPUB conversion of file 12**, to see whether the rebuilt file is accepted.

Fill in `REPLICATE.md` and publish it (as an issue, a pull request or anywhere public), with the date, the route, the device and the outcome of each file, and the checksums of the files you sent if they differ from `epubs/SHA256SUMS.txt`.

## Licence

`CC0-1.0`: the test files, the data, the generator and the photo are dedicated to the public domain. See `LICENSE`. Citation is appreciated but not required.

## Source

The experiment was run for Postbook's write-up of the E999 error, https://postbook.app/guides/kindle-e999-error, and its file checker, https://postbook.app/tools/send-to-kindle-checker.
