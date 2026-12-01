function citationEvidence(citation, parent = citation) {
  return {
    passageId: citation.id,
    scope: citation.scope ?? { market: "us", year: parent.year },
    topic: parent.topic,
    source: {
      id: citation.source?.id ?? citation.url,
      kind: citation.source?.kind ?? "toyota_factory",
      title: citation.title, url: citation.url,
      ...(citation.source?.publicationYear ? { publicationYear: citation.source.publicationYear } : {}),
    },
    locator: citation.locator ?? null,
    basis: citation.basis ?? parent.basis,
    decision: "accepted",
    outcome: citation.outcome ?? "supported",
  };
}

export function withAnswerReceipt(answer) {
  const { citations, status, vehicles = [], evidence = [], missing = [], forumExperience = [], retrieval = [] } = answer;
  const accepted = citations.flatMap(citation => [
    citationEvidence(citation),
    ...(citation.supporting ?? []).map(row => citationEvidence(row, citation)),
  ]);
  const reviewed = evidence.flatMap(fact => fact.decisions.filter(row => row.decision !== "accepted").map(row => ({
    ...row,
    scope: vehicles.find(vehicle => vehicle.year === fact.year) ?? { market: "us", year: fact.year },
    topic: fact.topic,
    outcome: fact.outcome,
  })));
  const forum = forumExperience.map(row => ({
    passageId: row.id, scope: row.scope, topic: "ahc_availability", source: row.source,
    locator: row.locator, decision: "context_only", outcome: "forum_experience",
  }));
  const excluded = retrieval.flatMap(run => run.excluded.map(row => ({
    passageId: row.passageId, source: { id: row.sourceId, kind: row.kind }, scope: run.scope,
    topic: run.topic, decision: row.reason, outcome: run.outcome,
  })));
  return {
    ...answer,
    receipt: {
      schema: "land-cruiser-answer-receipt/1", outcome: status,
      scope: vehicles.length ? vehicles : typeof answer.market === "string" ? [{ market: answer.market }] : [],
      evidence: [...accepted, ...reviewed, ...forum, ...excluded],
      gaps: missing, retrieval: retrieval.map(({ scope, topic, outcome }) => ({ scope, topic, outcome })),
    },
  };
}
