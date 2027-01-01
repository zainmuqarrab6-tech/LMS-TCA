import assert from "node:assert/strict";
import { test } from "node:test";
import {
  FEE_GRACE_DAYS,
  addMonthsPK,
  duePeriods,
  lateBefore,
  voucherMonthLabel,
  weekFeeLocked,
} from "../src/lib/fee-schedule.ts";

test("a month later is the same day, or the last day of a shorter month", () => {
  assert.equal(addMonthsPK("2027-01-15", 1), "2027-02-15");
  assert.equal(addMonthsPK("2027-01-31", 1), "2027-02-28");
  assert.equal(addMonthsPK("2028-01-31", 1), "2028-02-29");
  assert.equal(addMonthsPK("2027-11-30", 3), "2028-02-29");
  assert.equal(addMonthsPK("2027-12-15", 1), "2028-01-15");
  assert.equal(voucherMonthLabel("2027-02-15"), "February 2027");
});

test("months 2 and 3 of the Jan 15 batch: made a week before they are due, none after the end", () => {
  const start = "2027-01-15";
  const end = "2027-04-14";
  assert.deepEqual(duePeriods(start, end, "2027-01-15"), []);
  assert.deepEqual(duePeriods(start, end, "2027-02-07"), []);
  assert.deepEqual(duePeriods(start, end, "2027-02-08"), [{ periodNo: 2, dueDate: "2027-02-15", label: "February 2027" }]);
  assert.deepEqual(
    duePeriods(start, end, "2027-06-01").map((p) => [p.periodNo, p.dueDate]),
    [[2, "2027-02-15"], [3, "2027-03-15"]],
  );
  // A date-time from MySQL is fine too
  assert.equal(duePeriods(`${start} 00:00:00`, `${end} 00:00:00`, "2027-06-01").length, 2);
});

test("a batch without an end date is billed month by month, up to a safe limit", () => {
  assert.equal(duePeriods("2027-01-15", null, "2027-05-20").length, 4);
  assert.equal(duePeriods("2020-01-01", null, "2030-01-01").length, 23);
});

test("weeks close only when the fee is more than a week late, and only from its due date", () => {
  assert.equal(FEE_GRACE_DAYS, 7);
  assert.equal(lateBefore("2027-02-23"), "2027-02-16");
  // Due 15 Feb: on 22 Feb it is 7 days late (not yet), on 23 Feb more than 7
  assert.equal("2027-02-15" < lateBefore("2027-02-22"), false);
  assert.equal("2027-02-15" < lateBefore("2027-02-23"), true);
  assert.equal(weekFeeLocked("2027-02-12 16:00:00", "2027-02-15"), false);
  assert.equal(weekFeeLocked("2027-02-15 16:00:00", "2027-02-15"), true);
  assert.equal(weekFeeLocked("2027-02-19 16:00:00", "2027-02-15"), true);
  assert.equal(weekFeeLocked(null, "2027-02-15"), false);
  assert.equal(weekFeeLocked("2027-02-19 16:00:00", undefined), false);
});
