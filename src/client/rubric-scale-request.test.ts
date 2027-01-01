// OC-4: the weights and points of a rubric go out in `scale`, which the published package does not name yet.
import { expect, it } from "vitest";

import { createApi } from "./api";

async function sent(body: unknown) {
  const bodies: unknown[] = [];
  const api = createApi({
    baseUrl: "http://x",
    fetchImpl: async (_url, init) => {
      bodies.push(JSON.parse(String(init?.body)));
      return new Response(null, { status: 500 });
    },
  });
  await api("teacher.assignment-rubric.put", { params: { assignmentId: "018f47a0-0000-4000-8000-000000000001" }, query: {}, body } as never);
  return bodies;
}

const rubric = {
  expectedVersion: 1,
  criteria: [{ id: "tema", title: "Tema", levels: ["slabo", "dobro", "odlično"].map((label) => ({ label, descriptor: "" })) }],
};

it.each([[[{ id: "tema", weight: 40, points: [0, 5, 10] }]], [[]]])("sends the scale %j", async (scale) => {
  const body = { ...rubric, scale };
  expect(await sent(body)).toEqual([body]);
});
