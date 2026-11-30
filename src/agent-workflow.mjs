import { readFile } from "node:fs/promises";
import { scopeLandCruiserQuestion, retrieveLandCruiserYear, composeLandCruiserAnswer } from "./land-cruiser.mjs";

const corpus = JSON.parse(await readFile(new URL("../fixtures/land-cruiser.json", import.meta.url)));

export const workflow = {
  name: "vehicle-rag-chatbot",
  toolName: "answer_land_cruiser",
  description: "Answer a scoped Toyota Land Cruiser question with the bundled U.S. source catalog.",
  inputDescription: "A question and optional market. Omit to run the sample question.",
  demo: () => ({ question: "Compare AHC on 2006 and 2007 Land Cruisers", market: "us" }),
  roles: {
    scope_question: input => scopeLandCruiserQuestion({ ...input, corpus }),
    retrieve_year: input => retrieveLandCruiserYear({ ...input, corpus }),
    compose_answer: composeLandCruiserAnswer,
  },
  stages: [
    ({ question, market = "us" }) => [{ id: "scope", role: "scope_question", input: { question, market } }],
    (_input, outcomes) => {
      const scope = outcomes.get("scope").output;
      return (scope.years ?? []).map(year => ({ id: "year-" + year, role: "retrieve_year",
        input: { year, topics: scope.topics } }));
    },
    (_input, outcomes) => {
      const scope = outcomes.get("scope").output;
      if (scope.decision) return [];
      return [{ id: "answer", role: "compose_answer", input: {
        market: scope.market, retrieved: scope.years.map(year => outcomes.get("year-" + year).output),
      } }];
    },
  ],
  finish(_input, outcomes) {
    return outcomes.get("scope").output.decision ?? outcomes.get("answer").output;
  },
};
