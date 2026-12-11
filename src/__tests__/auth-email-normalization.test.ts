import { describe, it, expect } from "vitest";
import { emailSchema, userCreateSchema, userUpdateSchema } from "@/lib/validation";

describe("auth email normalization", () => {
  it("normalizes email casing and surrounding whitespace", () => {
    expect(emailSchema.parse("  Mixed.Case@Example.COM  ")).toBe("mixed.case@example.com");
  });

  it("normalizes email during admin user creation", () => {
    const parsed = userCreateSchema.parse({
      name: "New Editor",
      email: "  New.Editor@GlobalLineSafaris.RW  ",
      password: "StrongPass123",
      role: "EDITOR",
    });

    expect(parsed.email).toBe("new.editor@globallinesafaris.rw");
    expect(parsed.role).toBe("EDITOR");
  });

  it("normalizes email during admin user update", () => {
    const parsed = userUpdateSchema.parse({
      email: "  Updated.Admin@Example.COM ",
      role: "ADMIN",
      active: true,
    });

    expect(parsed.email).toBe("updated.admin@example.com");
  });
});
