import assert from "node:assert/strict";
import test from "node:test";
import { answerFromDemoData, assistantSources, projectSnapshot } from "../src/lib/assistant.ts";

test("risk answers identify the blocked task, owner, and handoff timing", () => {
  const answer = answerFromDemoData("What might put our launch date at risk?");

  assert.match(answer, /Finalize mobile navigation/);
  assert.match(answer, /blocked/);
  assert.match(answer, /October 22/);
  assert.match(answer, /development handoff/);
});

test("assistant sources link to the project and task details shown in the UI", () => {
  assert.equal(assistantSources.length, 2);
  assert.equal(assistantSources[0].href, "#project-website-redesign");
  assert.equal(assistantSources[1].href, "#tasks-website-redesign");
  assert.equal(projectSnapshot.name, "Website redesign");
});
