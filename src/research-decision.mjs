import { landCruiserChat } from "./land-cruiser.mjs";

export function decideLandCruiserResearch(input) {
  const answer = landCruiserChat(input);
  if (answer.status === "supported") return { decision: "bundled_answer", answer };
  if (answer.status === "clarification_needed") return { decision: "clarify", answer };
  if (!answer.missing?.length) return { decision: "evidence_hold", answer };
  // A market mentioned in the question can disagree with the form's default.
  if (/\b(?:canada|canadian|mexico|europe(?:an)?|uk|australia(?:n)?|japan(?:ese)?|uae|gcc|middle east)\b/i.test(input.question)) {
    return { decision: "clarify", answer: {
      status: "clarification_needed", citations: [],
      output: "Confirm that you are asking about a U.S.-market Toyota Land Cruiser.",
    } };
  }
  return { decision: "offer_research", answer, gaps: answer.missing };
}
