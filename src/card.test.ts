import { describe, expect, it } from "vitest";
import { cardOf, fitName } from "./card";

const width = (text: string, px: number) => [...text].length * px * 0.7; // every letter as wide

describe("the profile card", () => {
  it("fits any name on two lines at most", () => {
    expect(fitName("Mikey", 520, width)).toEqual({ px: 118, lines: ["Mikey"] });
    expect(fitName("Good taste.", 520, width)).toEqual({ px: 118, lines: ["Good", "taste."] });
    for (const name of ["Alexandria Montgomery-Featherstone", "W".repeat(40), "a b c d e f g h i j k l m n o p q r s t", "  x  "]) {
      const { px, lines } = fitName(name, 520, width);
      expect(lines.length).toBeLessThanOrEqual(2);
      for (const l of lines) expect(width(l, px)).toBeLessThanOrEqual(520);
    }
  });
  it("changes with the name or picture, and there's none without a picture", async () => {
    const avatar = "data:image/jpeg;base64,AAAA", of = await cardOf({ name: "A", avatar });
    expect(of).toBe("3e73e54c694bab678be96183c7e58def28b8310d269f7c4a5a466f1708ce5715"); // the server's sum: sha256 of name, newline, picture
    expect(await cardOf({ name: "B", avatar })).not.toBe(of);
    expect(await cardOf({ name: "", handle: "a", avatar })).not.toBe("");
    expect(await cardOf({ name: "A" })).toBe("");
  });
});
