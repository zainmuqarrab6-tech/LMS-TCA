import assert from "node:assert/strict";
import { test } from "node:test";
import * as input from "../src/lib/input.ts";
import {
  addDaysPK,
  errorText,
  formatDatePK,
  formatDateTimePK,
  formatFileSize,
  parseVideoSource,
  sessionEnd,
  todayPK,
  toNotesPreviewUrl,
  validateUploadFile,
} from "../src/lib/utils.ts";

test("dates are Pakistan time wherever the server runs", () => {
  assert.equal(todayPK(new Date("2026-12-31T20:00:00Z")), "2027-01-01");
  assert.equal(todayPK(new Date("2026-12-31T18:59:00Z")), "2026-12-31");
  assert.equal(addDaysPK("2026-12-28", 7), "2027-01-04");
  assert.equal(formatDatePK("2026-12-30"), "30 Dec 2026");
  assert.equal(formatDateTimePK("2026-12-30 18:05:00"), "30 Dec 2026, 6:05 PM");
  assert.equal(formatDatePK(null), "—");
});

test("a course of some months ends on the right day", () => {
  for (const [start, months, end] of [
    ["2026-12-28", 3, "2027-03-27"],
    ["2027-01-01", 3, "2027-03-31"],
    ["2026-11-30", 3, "2027-02-28"],
    ["2027-11-30", 3, "2028-02-29"],
    ["2026-11-29", 3, "2027-02-28"],
    ["2027-01-31", 3, "2027-04-30"],
    ["2027-03-01", 12, "2028-02-29"],
    ["2026-12-31", 1, "2027-01-30"],
  ]) assert.equal(sessionEnd(start, months), end, `${start} + ${months}`);
});

test("only real dates, times and numbers pass", () => {
  assert.equal(input.date("2028-02-29", "Date"), "2028-02-29");
  for (const bad of ["2026-02-30", "30-12-2026", "", null, "2026-1-1"]) assert.throws(() => input.date(bad, "Date"));
  assert.equal(input.dateTime("2026-12-30T18:00", "Time"), "2026-12-30 18:00:00");
  assert.throws(() => input.dateTime("2026-12-30T25:00", "Time"));
  for (const bad of ["", null, "abc", -1, 101, Infinity]) assert.throws(() => input.number(bad, "Marks", 0, 100));
  assert.equal(input.number("0", "Marks", 0, 100), 0);
});

test("links that would run code are refused", () => {
  assert.equal(input.webLink("zoom.us/j/1", "Link"), "https://zoom.us/j/1");
  for (const bad of ["javascript:alert(1)", " JavaScript:alert(1)", "data:text/html,x", "file:///c:/x", "hello", "/course-materials/../secret"]) {
    assert.throws(() => input.webLink(bad, "Link"), bad);
  }
  assert.equal(input.webLink("/course-materials/basic-computer/notes/Week-01-Notes.pdf", "Link"), "/course-materials/basic-computer/notes/Week-01-Notes.pdf");
  assert.equal(toNotesPreviewUrl("/course-materials/basic-computer/notes/Week-01-Notes.pdf"), "/course-materials/basic-computer/notes/Week-01-Notes.pdf");
  assert.equal(toNotesPreviewUrl("/course-materials/../secret"), null);
  assert.equal(toNotesPreviewUrl("javascript:alert(1)"), null);
});

test("files: known types, true size, type taken from the name", () => {
  const data = (bytes, type = "text/html") => `data:${type};base64,${Buffer.alloc(bytes, 1).toString("base64")}`;
  assert.ok(input.file("a.PDF", data(10)).data.startsWith("data:application/pdf;base64,"));
  assert.ok(input.file("portfolio.zip", data(10)).data.startsWith("data:application/zip;base64,"));
  assert.ok(input.file("sheet.xlsx", data(10)).data.startsWith("data:application/vnd.openxmlformats-officedocument.spreadsheetml.sheet;base64,"));
  assert.equal(input.file("x.png", data(4 * 1024 * 1024)).mime, "image/png");
  assert.throws(() => input.file("x.png", data(4 * 1024 * 1024 + 10)), /too large/);
  assert.throws(() => input.file("x.html", data(10)), /not allowed/);
  assert.throws(() => input.file("x.pdf", "https://example.com"), /could not be read/);
  assert.equal(input.file("x.pdf", null), null);
});

test("video links", () => {
  const id = "abcdefghij1";
  for (const url of [
    `https://www.youtube.com/watch?v=${id}&t=5`,
    `https://youtu.be/${id}?si=x`,
    `https://m.youtube.com/watch?v=${id}`,
    `https://youtube.com/shorts/${id}`,
    `https://www.youtube.com/live/${id}`,
    `https://www.youtube.com/embed/${id}`,
  ]) {
    assert.equal(parseVideoSource(url).youtubeId, id, url);
  }
  assert.equal(parseVideoSource("https://vimeo.com/123").provider, "vimeo");
  assert.equal(parseVideoSource("https://drive.google.com/file/d/AB_c-1/view").provider, "drive");
  for (const url of ["https://youtube.com/@channel", "https://youtube.com.evil.com/watch?v=" + id, "x", null]) {
    assert.equal(parseVideoSource(url).provider, "none", String(url));
  }
});

test("technical errors are not shown to people, while real messages stay intact", () => {
  assert.equal(errorText(new Error("SERVER_ERROR"), "Failed."), "Failed.");
  assert.equal(errorText(new Error("DB_NOT_READY"), "Failed."), "The server is still starting up. Please try again in a few seconds.");
  assert.equal(errorText(new TypeError("Failed to fetch"), "Failed."), "Failed.");
  assert.equal(errorText(new Error("Failed to fetch"), "Failed."), "Failed.");
  assert.equal(errorText(new Error("Computer Networking"), "Failed."), "Computer Networking");
  assert.equal(errorText(new Error("Marks must be between 0 and 20."), "Failed."), "Marks must be between 0 and 20.");
});

test("file size formatting and pre-submit validation", () => {
  assert.equal(formatFileSize(512), "512 B");
  assert.equal(formatFileSize(2048), "2 KB");
  assert.equal(formatFileSize(2 * 1024 * 1024), "2.0 MB");
  const bigPdf = { name: "notes.pdf", type: "application/pdf", size: 5 * 1024 * 1024 };
  assert.match(validateUploadFile(bigPdf, ["pdf", "png"]) || "", /too large/i);
  const badExt = { name: "evil.html", type: "text/html", size: 100 };
  assert.match(validateUploadFile(badExt, ["pdf", "png"]) || "", /not allowed/i);
  const bigPhoto = { name: "receipt.jpg", type: "image/jpeg", size: 6 * 1024 * 1024 };
  assert.equal(validateUploadFile(bigPhoto, ["pdf", "jpg", "jpeg"]), null);
});
