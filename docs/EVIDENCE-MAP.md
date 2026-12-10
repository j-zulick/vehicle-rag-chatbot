# Evidence map: one supported year, one held year

Question shape: *Was factory height control offered on the U.S. Toyota Land Cruiser in 2007 and 2008?* The bundled answer is `partial`. 2007 is cited, and 2008 is held. Both outcomes replay from the bundled fixture with no account, key or network call.

## 2007 (U.S.): supported

| Step | Evidence | Where to check |
| --- | --- | --- |
| Vehicle identity | Toyota · Land Cruiser (full-size) · U.S. · 2007 · J100, resolved by `alias_and_market_year` | Reviewed rule `us 1998–2007 → J100` in `fixtures/land-cruiser.json` |
| Factory source | Toyota U.S. 2007 Land Cruiser eBrochure (`lc-2007-brochure`, kind `toyota_factory`, model year 2007, published 2006) | [Options, p. 6](https://cdn.dealereprocess.org/cdn/brochures/toyota/2007-landcruiser.pdf#page=6) |
| Passage | Page 6, headed "Options\*", lists Adaptive Variable Suspension (AVS) with Adjustable Height Control (AHC) and automatic load leveling. This is the brochure's only AHC mention. | Passage `lc-2007-ahc-availability`, locator `Options, p. 6` |
| Decision | `accepted` → outcome `offered_as_option` → answer `supported`. The passage scope equals the resolved vehicle on make, model, market, year and series. | Answer receipt (`land-cruiser-answer-receipt/1`), basis `curated_source_summary` |

The cited claim is limited to U.S. model year 2007. Option availability does not establish the equipment on a specific vehicle.

## 2008 (U.S.): held

| Step | Result |
| --- | --- |
| Vehicle identity | `unresolved`, reason `no_reviewed_market_year_rule`. No reviewed U.S. rule covers 2008. |
| Factory source | None in the collection. No passage is scoped to 2008. |
| Decision | Outcome `missing_evidence`. No 2008 citation. The receipt gap is `{2008, ahc_availability}`, and the answer reads "Unverified in this collection: 2008 AHC availability." |

The answer does not say whether 2008 had or lacked AHC.

## What would reopen 2008

The hold lifts only when the collection has both of these items:

1. **A reviewed U.S. 2008 identity rule.** It names the model and series as a Toyota source states them for U.S. model year 2008.
2. **A reviewed Toyota factory passage for that exact scope.** Examples are a U.S. 2008 Land Cruiser brochure or an order-guide page. The passage needs a page locator, and its text must state AHC availability for U.S. model year 2008.

The passage scope must equal the resolved vehicle on all five keys. Either item alone keeps 2008 held. A non-U.S. 2008 passage is rejected as `wrong_market`. If two reviewed passages disagree, the year goes on hold as `conflicting_evidence`.

The opt-in SerpVet path can also add a 2008 citation, under stricter conditions:

- The source must be on a Toyota host: `toyota.com`, `pressroom.toyota.com` or `assets.sia.toyota.com`.
- The quote must name 2008, the Land Cruiser and the U.S. market, with no other year and no other market.
- It needs a verified PageVet clearance.
- The exact quote must recheck as present.

A dealer-hosted brochure copy can enter only through route 1, as a reviewed passage. It cannot enter through research.
