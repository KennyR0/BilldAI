import { describe, expect, it } from "vitest";
import { validateFiles } from "../src/lib/fileValidation";

describe("file validation", () => {
  it("accepts supported invoice files", () => {
    const file = new File(["invoice"], "invoice.pdf", {
      type: "application/pdf"
    });
    expect(validateFiles([file])).toEqual([]);
  });

  it("rejects active content formats", () => {
    const file = new File(["<svg/>"], "invoice.svg", {
      type: "image/svg+xml"
    });
    expect(validateFiles([file])).toContain("invoice.svg: formato no permitido.");
  });
});
