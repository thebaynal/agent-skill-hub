import { describe, expect, it } from "vitest";
import { categorizeSkill } from "../src/core/categories.js";

describe("skill categorization engine", () => {
  it("categorizes anti-AI-slop and humanizer skills under anti-slop", () => {
    expect(
      categorizeSkill({
        name: "anti-slop",
        description: "Prevent generic AI UI patterns and boilerplate copywriting.",
        sourceRef: "miqdadbadjuber/anti-slop"
      })
    ).toBe("anti-slop");

    expect(
      categorizeSkill({
        name: "humanizer",
        description: "Remove signs of AI writing from markdown prose.",
        sourceRef: "blader/humanizer"
      })
    ).toBe("anti-slop");

    expect(
      categorizeSkill({
        name: "no-ai-design-slop",
        description: "Catch lazy component defaults and generic gradients.",
        sourceRef: "MengTo/Skills"
      })
    ).toBe("anti-slop");
  });

  it("categorizes frontend, backend, testing/security, devops, ai-agents, docs, and core development", () => {
    expect(
      categorizeSkill({
        name: "frontend-design",
        description: "Create polished Tailwind and React interfaces with strong typography."
      })
    ).toBe("frontend-ui");

    expect(
      categorizeSkill({
        name: "test-driven-development",
        description: "Write failing Playwright and Vitest tests before implementation."
      })
    ).toBe("testing-security");

    expect(
      categorizeSkill({
        name: "postgres-migrations",
        description: "Safe PostgreSQL database schema and REST API migrations."
      })
    ).toBe("backend-api");

    expect(
      categorizeSkill({
        name: "docker-deploy",
        description: "Build Docker containers and CI/CD pipelines with OpenTelemetry tracing."
      })
    ).toBe("devops-cloud");

    expect(
      categorizeSkill({
        name: "mcp-builder",
        description: "Build Model Context Protocol servers and multi-agent tools."
      })
    ).toBe("ai-agents");

    expect(
      categorizeSkill({
        name: "pdf-extractor",
        description: "Extract tables from PDF and DOCX files."
      })
    ).toBe("docs-workflow");
  });
});
