import { expect, it } from "vitest";
import { ticksFor } from "./chartScale";

it("chooses round numbers around the values", () => {
  expect(ticksFor([1203, 1251, 1238])).toEqual([1200, 1250, 1300]);
  expect(ticksFor([46, 48])).toEqual([46, 47, 48]);
  expect(ticksFor([10, 900])).toEqual([0, 500, 1000]);
  expect(ticksFor([5, 5])).toEqual([4, 5, 6]);
  expect(ticksFor([0, 0])).toEqual([0, 1]);
});
