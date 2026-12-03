import { render, screen } from "@testing-library/react";
import { describe, it, expect } from "vitest";
import { ConfidenceBadge } from "../ConfidenceBadge";

describe("ConfidenceBadge", () => {
  it("renders the label for a given confidence level", () => {
    render(<ConfidenceBadge level="high" />);
    expect(screen.getByText("High confidence")).toBeInTheDocument();
  });

  it("switches label with level", () => {
    const { rerender } = render(<ConfidenceBadge level="medium" />);
    expect(screen.getByText("Medium confidence")).toBeInTheDocument();
    rerender(<ConfidenceBadge level="low" />);
    expect(screen.getByText("Low confidence")).toBeInTheDocument();
  });
});
