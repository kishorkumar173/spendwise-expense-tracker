import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import { AuthScreen } from "../src/components/AuthScreen";

describe("SpendWise Web UI", () => {
  it("renders AuthScreen with sign-in and demo login button", () => {
    render(<AuthScreen onSuccess={() => {}} />);
    expect(screen.getByText(/Master every rupee, dollar/i)).toBeInTheDocument();
    expect(screen.getByText(/Sign In with Pre-Seeded Demo Account/i)).toBeInTheDocument();
  });
});
