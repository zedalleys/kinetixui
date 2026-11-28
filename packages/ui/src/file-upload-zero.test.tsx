import { it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { FileUpload, formatBytes } from "./components/file-upload";
it("legacy zero bytes differs from missing size", () => { expect(formatBytes(0)).toBe("0 B"); expect(formatBytes(undefined)).toBe(""); });
it("legacy controlled zero-byte file shows supplied zero", () => { render(<FileUpload files={[{ id: "zero", name: "empty.txt", size: 0 }]}/>); expect(screen.getByText("0 B")).toBeInTheDocument(); });
