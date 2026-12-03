---
name: marketplace-listing
description: "Drafts Facebook Marketplace listings: identifies the item, prices it against retail and sold comps, and writes the title and description. Use when the user wants to sell or list something, hands over a UPC, model number, or product photo, asks what an item is worth, or asks for bulk pricing tiers. Drafts only."
---

# Marketplace listing

Research decides the number, the copy quotes only retail, and the user does the posting.

## Inputs

Ask for whatever is missing before researching:

- **The item.** UPC, model number, product name, photo, or a link.
- **Quantity.** One, or how many.
- **Handoff.** Pickup or local meetup, which picks the footer.

**Home area** is the user's city and its combined sales-tax rate, read from
[home-area.md](${CLAUDE_SKILL_DIR}/../../local/home-area.md). The profile repo is public and
`local/` is untracked, so the city appears nowhere else in this skill. When the file is missing,
ask the user for the city, look up its combined rate, and save both there with the rate's source
and date. `{city}` below stands for that city.

**Cost per unit** is optional and feeds only the price script. Ask for one all-in number that
already folds in freight, pallet fees, and storage, not an itemized buy.

When the user hands over item photos for the listing, prepare them with the **listing-photos**
skill. The model number and UPC it reads from label close-ups feed step 1.

Condition defaults to new and sealed. Ask when the item looks used.

## 1. Identify, then confirm

Resolve the identifier to an exact product: brand, model number, variant (color, size, finish),
and unit of sale, including what one case or box contains. WebSearch the raw UPC first, which
usually lands the product page directly.

Report the match with its source URL and wait for the user to confirm before pricing. A wrong
variant poisons every number after it. Only the user can check the item in hand against the match,
so this confirmation is missing access with no available substitute, a blocker under CLAUDE.md.

## 2. Anchor on retail

The **anchor** is what a buyer would pay at retail today, including tax. It is the only outside
price the listing quotes.

- Prefer the retailer the item actually comes from: Home Depot, Lowe's, Amazon, the manufacturer's
  own store.
- Read the live retail page, not a cached copy, an old search snippet, or a price tracker's
  history. Home Depot, Lowe's, and Best Buy often block plain fetching, so read them through the
  **agent-chrome** skill. Ask the worker to report the store the page shows and not to change the
  account's selected store. When that store is not near {city}, have it read a nearby store's
  price from the page's store-availability list without selecting that store, or report the store
  shown and tell the user.
- Take the shelf price for a store near {city}, then add the home area's combined sales-tax rate.
  Recheck the rate against the state's official rate lookup when its saved date is more than a year
  before the listing, because district taxes change, and update the file.
- When the item is discontinued or has no live retail page, say so and anchor on the nearest
  current equivalent, naming what you substituted.

## 3. Pull comps

**Comps** set the ask. Both sources need the user's signed-in browser, so use the **agent-chrome**
skill with one worker per source. In each brief, name the exact product and variant confirmed in
step 1, so the worker skips parts, accessories, and other models:

- **eBay sold, last 90 days.** Search the product, then filter to Sold Items. What actually sold
  beats active asks. Signed-out eBay hits a login wall on sold searches, so a plain fetch cannot do
  this step.
- **Local Facebook Marketplace.** Search the product within about 50 miles of {city}. Capture
  asking prices, how long listings have sat, and whether anyone else is moving the same volume.

Ask each worker for one row per comp, up to ten: price, condition, quantity, date sold or posted,
and URL.

Handle a `blocked` or `partial` worker, and any rerun, as the **agent-chrome** skill directs. When a
source still comes back empty, stop and tell the user. Never invent a comp.

## 4. Set the ask

Open at **75% of the anchor**, then adjust:

- Sold comps landing well under 75% pull the ask down. Thin supply and no local competition let it
  hold or climb.
- For a lot, the single-unit ask carries the margin; the bulk tiers move the pile.
- Used, opened, or missing packaging drops it further, and the copy says why.

The listed price is an opening position. The user relists lower when something sits, so price for
room to fall rather than for a fast clear.

Cost never lifts the ask. A bad buy surfaces as a shallower ladder or a halt, never as a marked-up
listing.

### Price script and bulk tiers

Run the bundled script for every item, quantity 1 included. The tiers and the lowest price the
negotiating agent accepts come from one formula, so a quoted tier never undercuts what the agent
may give.

```bash
bun "${CLAUDE_SKILL_DIR}/scripts/price-ladder.ts" --list <ask> --units <quantity> [--cost <cost ea>] [--retail <anchor with tax>] [--pace <units per week>] [--firm]
```

- Pass `--cost` whenever the user gave one and `--pace` when the user knows how fast the item sells.
  Both change the tiers. `--retail` is the with-tax anchor from step 2.
- Pass `--firm` when the user says the price is firm.
- Pass `--at <quantity>` when the user asks what a specific quantity can go for.

Put the printed `Bulk Discounts lines` in the listing exactly as printed, adding the unit to the
first break when it helps (`10+ cases`). Never derive, add, or adjust a tier by hand; to change the
ladder, change the ask.

Report the `Minimum ea` column to the user beside the tiers, outside the two copy blocks. It feeds
the negotiating agent.

Weekly drops: after a week with no sale and no new buyer message, the user may lower the ask by
5% of the first ask, rounded to whole dollars. Rerun with `--list <new ask>`, `--original-list
<first ask>`, and `--floor <whole-pile minimum>` from the first run.

The two shapes it produces, pace unknown:

- 390 cases at \$30, cost \$15: `10+ cases = \$29 ea`, `30+ = \$27 ea`, `100+ = \$25 ea`,
  `All = \$24 ea`.
- 3 machines at \$300, cost \$200: `2 = \$286 ea`, `All 3 = \$280 ea`.

### Margin check

Skip it when cost per unit is unknown. Before writing any copy, report the script's table (each
tier's quote, minimum, and margins) and its totals.

**Halt when the single-unit ask is at or below cost.** The script prints `HALT`. Say by how much,
then wait for the user before writing anything: holding, selling slowly at a loss, or eating it is
the user's call. When the user chooses to sell at a loss, rerun without `--cost` and tell the user
that the agent's minimums are then not checked against cost. Report a thin but positive margin;
do not halt on it.

## 5. Write and hand off

Follow the title and description shapes below and count the title. Return two plain blocks, title
and description, with nothing interleaved, so the user can copy each one straight into Facebook.
Cost, comps, and minimums never appear in either block.

# Reference

## Title

```text
NEW <brand> <model or line> <variant> <key spec> (<unit size>)
```

- **100 characters, hard.** Facebook truncates past 100, and the tail is where the specs live.
- `NEW` leads only when the item is genuinely new and sealed.
- Front-load what a buyer types: brand, then model, then the distinguishing spec.
- Keep the manufacturer's spelling of model numbers and finishes. Those are search terms.

Count a title with this command. The quoted heredoc passes inch marks and quotes without escaping.
Do not use `wc -m`, which counts bytes under a C locale, so every curly inch mark adds 2:

```bash
bun -e 'console.log((await Bun.stdin.text()).replace(/\r?\n$/, "").length)' <<'EOF'
<title>
EOF
```

Bad to good:

- `Flooring for sale - great deal!!` becomes
  `NEW TrafficMaster Bridge Coast Oak 7"x48" ClickLock Waterproof Vinyl Plank (23.77sqft/case)`.
  The first matches nothing a buyer searches: no brand, no model, no spec.
- `NEW TrafficMaster Bridge Coast Oak, 7" x 48" ClickLock Waterproof Luxury Vinyl Plank (23.77sqft/box)`
  fits at exactly 100. Dropping the comma, the dimension spaces, and `Luxury`, and using the
  retailer's unit `case`, gives the 91-character version above. It keeps every search term and
  leaves 9 characters for another spec.

## Description

Blank line between every block:

```text
<full product name, longer than the title>

<2 to 4 specs that matter, comma separated>

<condition>

$<ask> <unit> — <N>% off <retailer> (~$<anchor> including tax)

<quantity> available (<derived total, when it helps>)

Open to offers, especially on bulk deals        [when the script prints tiers]

Bulk Discounts:                                 [when the script prints tiers]
<the script's Bulk Discounts lines, exactly as printed>

<footer>
```

Rules that decide the numbers:

- Compute `% off` against the **with-tax anchor**, not the shelf price, and round to a clean 5%.
  The parenthetical shows that same with-tax figure, so the two always agree.
- Give the derived total whenever the unit is not obvious: `390 cases available (~9300 sq ft)`.
- The em dash in the price line is deliberate and stays. It is the established format.

## Footer

Pickup:

```text
Pickup in {city}.
Zelle or cash only. Sold as-is.

Message me to arrange pickup or ask questions!
```

Local meetup:

```text
Local meetup in {city} (ask before).
Zelle or cash only. Sold as-is.

Message me to arrange a time to meet or ask questions!
```

## Worked example

The benchmark listing. Its tiers come from
`price-ladder.ts --list 30 --units 390 --cost 15 --retail 36`.

Title:

```text
NEW TrafficMaster Bridge Coast Oak 7"x48" ClickLock Waterproof Vinyl Plank (23.77sqft/case)
```

Description:

```text
TrafficMaster Bridge Coast Oak 7 in. W x 48 in. L Click-Lock Waterproof Luxury Vinyl Plank Flooring (23.77 sq ft/case)

6mil wear layer, waterproof, click-lock

Brand new, factory sealed in box

\$30 case — 15% off Home Depot (~\$36 including tax)

390 cases available (~9300 sq ft)

Open to offers, especially on bulk deals

Bulk Discounts:
• 10+ cases = \$29 ea
• 30+ = \$27 ea
• 100+ = \$25 ea
• All = \$24 ea

Pickup in {city}.
Zelle or cash only. Sold as-is.

Message me to arrange pickup or ask questions!
```

## Bad to good, whole listing

An earlier listing, and the same item normalized:

Bad:

```text
NEW Henry 887G Tropi-Cool Gray 100% Silicone Reflective Roof Coating 4.75 gal.

All new, unopened, still sealed

I have 3, selling \$210 for 1 or \$600 for 3

Retails for \$349 on Home Depot, I'm selling as low as \$200, that's \$149 or 42% off

Local pickup and cash or Zelle only, first come first serve, item comes as is and all sales are final
```

Four problems. The quantity and the bulk price are mashed into one line that makes the buyer do
division. The discount is computed against the shelf price instead of the with-tax anchor. There
are no specs, only condition. The footer is a run-on that buries the call to action.

Good, as the title block and then the description block:

```text
NEW Henry 887G Tropi-Cool Gray 100% Silicone Reflective Roof Coating (4.75 gal.)
```

```text
Henry 887G Tropi-Cool 100% Silicone Reflective Roof Coating in Gray, 4.75 gallon pail

100% silicone, reflective finish, seals and waterproofs

Brand new, unopened, factory sealed

\$210 each — 45% off Home Depot (~\$381 including tax)

3 available

Open to offers, especially on bulk deals

Bulk Discounts:
• 2 = \$203 ea
• All 3 = \$199 ea

Pickup in {city}.
Zelle or cash only. Sold as-is.

Message me to arrange pickup or ask questions!
```
