import { expect, it } from "vitest";
import { readPasses } from "./passes";

it("reads the passes of a conference", () => {
  const text =
    "The Standard Pass provides access to the exhibit floor and keynotes. The Premium Pass includes access to all standard features.";
  expect(readPasses(text)).toEqual([
    { name: "Standard Pass", text: "The exhibit floor and keynotes" },
    { name: "Premium Pass", text: "Access to all standard features" },
  ]);
});

it("leaves any other text alone", () => {
  expect(readPasses(null)).toEqual([]);
  expect(readPasses("Pizza and board games.")).toEqual([]);
  expect(readPasses("The Standard Pass includes lunch.")).toEqual([]);
  expect(readPasses("The Standard Pass includes lunch. Attendance is limited.")).toEqual([]);
});
