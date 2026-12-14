import fs from "node:fs";
import path from "node:path";
import { bench, describe } from "vitest";
import { CaseProgramV1Schema, getTeachingPolicy } from "@dc/core";
import { initVM, reduceVM } from "./stepVm.js";

const case1Path = path.resolve(
  __dirname,
  "../../../../dist/packs/cb1-airport/cb1-01-lost-boarding-pass.case.json"
);
const case1Program = CaseProgramV1Schema.parse(JSON.parse(fs.readFileSync(case1Path, "utf8")));
const policy = getTeachingPolicy("R1");
const initial = initVM({ profileId: "bench", program: case1Program, policy });

describe("VM step performance", () => {
  bench("single VM ADVANCE transition (< 1 ms)", () => {
    reduceVM(initial.state, { type: "ADVANCE" }, case1Program, policy);
  });
});

