# Replication report

Copy this file, fill it in, and publish it: as an issue or pull request on this repository, or anywhere public with a link back. One report per route and device. Leave a field blank rather than guess.

## Setup

| | |
|---|---|
| Date of the test (YYYY-MM-DD) | |
| Time zone of the times below | |
| Kindle model (Settings → Device Options → Device Info) | |
| Firmware version (same screen) | |
| Amazon marketplace of the account (amazon.com, .co.uk, .de …) | |
| Delivery method: `email` / `web uploader` / `Send to Kindle app` (which: Windows, macOS, Android, iOS) / other | |
| For email: sending service (Gmail, Outlook …), one file per email? | |
| For an app: app name and version | |
| Files sent: from this repository's `epubs/` unchanged? If not, how were they made? | |
| `sha256sum -c epubs/SHA256SUMS.txt` all OK? (yes / no: which failed) | |
| Gap between sends | |
| How arrival was judged (library on the device after sync, Kindle app, Manage Your Content …) | |

## Per-file outcomes

**Outcome** is one of: `arrived`, `arrived_garbled` (delivered, but text or images displayed wrongly: describe), `e999_bounce`, `other_error` (give the code and the email's subject), `not_arrived` (no book and no email after 24 hours), `not_sent`.

**Latency** is the time from sending to the book showing in the library, or to the error email. Seconds if you have them.

| # | File | Sent (HH:MM:SS) | Outcome | Latency | Notes (what was displayed, error text) |
|---|---|---|---|---|---|
| 01 | `01-control-valid.epub` | | | | |
| 02 | `02-bad-mimetype-order.epub` | | | | |
| 03 | `03-macos-junk.epub` | | | | |
| 04 | `04-missing-xml-decl.epub` | | | | |
| 05 | `05-missing-dc-language.epub` | | | | |
| 06 | `06-windows-1252-bytes.epub` | | | | |
| 07 | `07-legacy-html-doctype.epub` | | | | |
| 08 | `08-bad-nav-href.epub` | | | | |
| 09 | `09-invalid-dc-language.epub` | | | | |
| 10 | `10-no-charset-no-xml-decl.epub` | | | | |
| 11 | `11-broken-xhtml-xml.epub` | | | | |
| 12 | `12-missing-spine-file.epub` | | | | |
| 13 | `13-missing-container.epub` | | | | |
| 14 | `14-corrupt-image.epub` | | | | |

## Anything else

- Did 01 (the control) arrive first? If not, stop: the other results don't tell us anything.
- Photos of anything that displayed wrongly (attach, or link).
- Full text of any error email, with headers removed except From, Subject and Date.
- Files you sent that are not in this repository (for example, file 12 after Calibre's EPUB-to-EPUB conversion), with their SHA-256 and how they were made.

## Machine-readable (optional)

If you can, also give the outcomes in the shape of `results.csv`, one line per file:

```csv
number,filename,sha256,route,device,firmware,date,outcome,latency_seconds,notes
01,01-control-valid.epub,15743aca02f18dee46b448aeb5d1f895196181947210da1a07adafb00757a08e,email,,,,,,
```
