// Animated Soroban storage diagrams, ported from the Docusaurus site (src/components/StorageStrategies).
// Mintlify snippets allow no imports or CSS files: styles ship in a <style> element and hooks are globals.
export const StorageDiagram = ({ n }) => {
  const CSS = `
/* Animated storage diagrams — ported from the Soroban storage field guide.
   All rules are scoped under .ssd; tier colors: amber=instance, teal=persistent, rose=temporary. */

.ssd {
  --ssd-page-bg: #ffffff;
  --accent: #a96a12;
  --amber: #a96a12;
  --amber-soft: #f0e2cb;
  --card-2: #ebf0ee;
  --danger: #b23a50;
  --ink: #1c2429;
  --line: #d8e0dd;
  --line-strong: #b9c6c2;
  --muted: #55666a;
  --rose: #b23a50;
  --rose-soft: #f2dbdf;
  --teal: #0e7d6f;
  --teal-soft: #d2e9e4;
}

html.dark .ssd,
[data-theme="dark"] .ssd {
  --ssd-page-bg: #0e0d0b;
  --accent: #e3a44b;
  --amber: #e3a44b;
  --amber-soft: #3a2f1b;
  --card-2: #202a2f;
  --danger: #e4677a;
  --ink: #e8edeb;
  --line: #2a363b;
  --line-strong: #3d4c52;
  --muted: #93a5a2;
  --rose: #e4677a;
  --rose-soft: #3d2027;
  --teal: #48bfad;
  --teal-soft: #16352f;
}

.ssd {
  position: relative;
  margin: 1.4em 0 1.6em;
  padding-top: 6px;
  overflow-x: auto;
}
.ssd svg {
  display: block;
  width: 100%;
  height: auto;
  min-width: 560px;
}
.ssd .caption {
  font-family: inherit;
  font-size: 0.78rem;
  color: var(--muted);
  text-align: center;
  margin: 10px 0 2px;
}
.ssd .diagram-controls {
  display: flex;
  justify-content: flex-end;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 4px;
}
#d0 {
  margin-top: 0.8em;
}
#d0 .diagram-controls {
  margin-bottom: 0;
}
.ssd .replay,
.ssd .restore {
  border: 1px solid var(--line-strong);
  background: var(--card-2);
  color: var(--muted);
  border-radius: 7px;
  font-family: inherit;
  font-size: 0.72rem;
  font-weight: 650;
  padding: 4px 10px;
  cursor: pointer;
}
.ssd .replay:hover,
.ssd .restore:hover {
  color: var(--ink);
  border-color: var(--accent);
}
.ssd .replay:focus-visible,
.ssd .restore:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}
.ssd .restore[aria-pressed="true"] {
  color: var(--ink);
  border-color: var(--teal);
  background: var(--teal-soft);
}

/* SVG vocabulary — every diagram is built from these */
.ssd svg text {
  font-family: inherit;
  fill: var(--muted);
}
.ssd svg .lbl {
  font-size: 11px;
  font-weight: 600;
}
.ssd svg .lbl-s {
  font-size: 9.5px;
  font-weight: 550;
}
.ssd svg .mono {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
}
.ssd svg .cell {
  fill: var(--card-2);
  stroke: var(--line-strong);
  stroke-width: 1.2;
  rx: 5;
}
.ssd svg .cell-inst {
  fill: var(--amber-soft);
  stroke: var(--amber);
}
.ssd svg .cell-pers {
  fill: var(--teal-soft);
  stroke: var(--teal);
}
.ssd svg .cell-temp {
  fill: var(--rose-soft);
  stroke: var(--rose);
}
.ssd svg .wire {
  stroke: var(--line-strong);
  stroke-width: 1.2;
  fill: none;
}
.ssd svg .dashed {
  stroke-dasharray: 4 3;
}
.ssd svg .ttl-track {
  fill: var(--line);
  rx: 2;
}
.ssd svg .ttl-fill-pers {
  fill: var(--teal);
  rx: 2;
}
.ssd svg .ttl-fill-temp {
  fill: var(--rose);
  rx: 2;
}
.ssd svg .ttl-fill-inst {
  fill: var(--amber);
  rx: 2;
}
.ssd svg .dot {
  fill: var(--ink);
}
.ssd svg .hatch {
  stroke: var(--muted);
  stroke-width: 1;
}

/* Animations: only run when .diagram has .play */
.ssd .anim {
  animation-play-state: paused !important;
}
.ssd.play .anim {
  animation-play-state: running !important;
}
@media (prefers-reduced-motion: reduce) {
  .ssd .anim {
    animation-duration: 0.001s !important;
    animation-delay: 0s !important;
    animation-iteration-count: 1 !important;
  }
}
/* Without JS, .play never lands and several elements' base opacity: 0 would
   never be revealed. Jump every animation straight to its settled final frame
   — the informative resting state — instead of freezing on frame 0. */
@media (scripting: none) {
  .ssd .anim {
    animation-play-state: running !important;
    animation-delay: -999s !important;
  }
}

#d0 .anim {
  animation-fill-mode: forwards;
}
#d0 .bar {
  transform-box: fill-box;
  transform-origin: left center;
}
@keyframes d0-drain {
  from {
    transform: scaleX(1);
  }
  to {
    transform: scaleX(0);
  }
}
@keyframes d0-in {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}
@keyframes d0-out {
  from {
    opacity: 1;
  }
  to {
    opacity: 0.12;
  }
}
@keyframes d0-gone {
  from {
    opacity: 1;
  }
  to {
    opacity: 0;
  }
}
#d0 .bar {
  animation: d0-drain 3.2s ease-in-out forwards;
}
/* Explicit expiry states: archived entries dim hard and get hatched over;
   the temporary entry disappears entirely. Outcome boxes appear at expiry. */
#d0 .d0-entry-inst,
#d0 .d0-entry-pers {
  animation: d0-out 0.6s ease-out 3.15s forwards;
}
#d0 .d0-entry-temp {
  animation: d0-gone 0.7s ease-in 3.15s forwards;
}
#d0 .d0-hatch {
  opacity: 0;
  animation: d0-in 0.6s ease-out 3.3s forwards;
}
#d0 .d0-arrow,
#d0 .d0-arrowhead {
  fill: none;
  stroke: var(--line-strong);
  stroke-width: 1.2;
}
#d0 .d0-expiry {
  paint-order: stroke;
  stroke: var(--ssd-page-bg);
  stroke-width: 6px;
  stroke-linejoin: round;
}
#d0 .d0-outcome {
  opacity: 0;
  animation: d0-in 0.6s ease-out 3.3s forwards;
}
#d0 .d0-result-inst {
  fill: var(--amber-soft);
  stroke: var(--amber);
}
#d0 .d0-result-pers {
  fill: var(--teal-soft);
  stroke: var(--teal);
}
#d0 .d0-result-temp {
  fill: var(--rose-soft);
  stroke: var(--rose);
}
#d0 .d0-result-title {
  fill: var(--ink);
  font-size: 10px;
}
#d0 .d0-inst-restored,
#d0 .d0-pers-restored {
  display: none;
}
#d0.restored-instance .d0-inst-archived,
#d0.restored-persistent .d0-pers-archived {
  display: none;
}
#d0.restored-instance .d0-inst-restored,
#d0.restored-persistent .d0-pers-restored {
  display: inline;
}
/* Restoring revives the entry: back to full opacity, TTL bar refilled,
   hatching removed. Temporary has no restore path by design. */
#d0.restored-instance .d0-entry-inst,
#d0.restored-persistent .d0-entry-pers {
  animation: none;
  opacity: 1;
}
#d0.restored-instance .ttl-fill-inst,
#d0.restored-persistent .ttl-fill-pers {
  animation: none;
  transform: scaleX(1);
}
#d0.restored-instance .d0-hatch-inst,
#d0.restored-persistent .d0-hatch-pers {
  animation: none;
  opacity: 0;
}

@keyframes d1-fly {
  0% {
    transform: translateX(0);
    opacity: 0;
  }
  12% {
    opacity: 1;
  }
  78% {
    opacity: 1;
    transform: translateX(118px);
  }
  100% {
    transform: translateX(118px);
    opacity: 0;
  }
}
@keyframes d1-glow {
  0%,
  100% {
    stroke: var(--amber);
    stroke-width: 1.4;
  }
  50% {
    stroke-width: 3;
  }
}
#d1 .inv {
  opacity: 0;
  animation: d1-fly 1.6s ease-in-out 3;
}
#d1 .inv2 {
  animation-delay: 0.55s;
}
#d1 .inv3 {
  animation-delay: 1.1s;
}
#d1 .box {
  animation: d1-glow 1.6s ease-in-out 3;
}

@keyframes d2-grow {
  0% {
    transform: scale(1);
  }
  70% {
    transform: scale(1.22);
  }
  100% {
    transform: scale(1.24);
  }
}
@keyframes d2-alarm {
  0%,
  100% {
    stroke: var(--line-strong);
  }
  60%,
  90% {
    stroke: var(--danger);
    stroke-width: 2.4;
  }
}
@keyframes d2-in {
  from {
    opacity: 0;
    transform: translateY(6px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}
@keyframes d2-dim {
  to {
    opacity: 0.45;
  }
}
#d2 .badside {
  animation: d2-dim 0.8s ease-out 2.6s forwards;
}
#d2 .blob {
  transform-box: fill-box;
  transform-origin: center;
  animation:
    d2-grow 2.4s ease-in forwards,
    d2-alarm 2.4s ease-in forwards;
}
#d2 .warn {
  opacity: 0;
  animation: d2-in 0.5s ease-out 2s forwards;
}
#d2 .u1 {
  opacity: 0;
  animation: d2-in 0.5s ease-out 0.4s forwards;
}
#d2 .u2 {
  opacity: 0;
  animation: d2-in 0.5s ease-out 0.9s forwards;
}
#d2 .u3 {
  opacity: 0;
  animation: d2-in 0.5s ease-out 1.4s forwards;
}
#d2 .u4 {
  opacity: 0;
  animation: d2-in 0.5s ease-out 1.9s forwards;
}

@keyframes d3-hit {
  0%,
  100% {
    fill: var(--teal-soft);
    stroke: var(--line-strong);
  }
  40%,
  70% {
    fill: var(--teal);
    stroke: var(--teal);
  }
}
@keyframes d3-in {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}
#d3 .hit {
  animation: d3-hit 2.6s ease-in-out 0.8s 2;
}
#d3 .keylbl {
  opacity: 0;
  animation: d3-in 0.6s ease-out 1.2s forwards;
}

#d4 .bar {
  transform-box: fill-box;
  transform-origin: left center;
}
@keyframes d4-drain {
  from {
    transform: scaleX(1);
  }
  to {
    transform: scaleX(0);
  }
}
@keyframes d4-gone {
  from {
    opacity: 1;
  }
  to {
    opacity: 0;
  }
}
@keyframes d4-in {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}
@keyframes d4-slide {
  from {
    transform: translateX(24px);
    opacity: 0;
  }
  to {
    transform: translateX(0);
    opacity: 1;
  }
}
#d4 .b1 {
  animation: d4-drain 2.6s linear forwards;
}
#d4 .cell1 {
  animation: d4-gone 0.6s ease-in 2.6s forwards;
}
#d4 .gonelbl {
  opacity: 0;
  animation: d4-in 0.5s ease-out 3.1s forwards;
}
#d4 .old {
  animation: d4-gone 0.8s ease-in 1.2s forwards;
}
#d4 .new {
  opacity: 0;
  animation: d4-slide 0.7s ease-out 1.6s forwards;
}

#d5 .extend-zone {
  fill: var(--danger);
  opacity: 0.14;
}
#d5 .threshold {
  stroke: var(--danger);
  stroke-width: 1.6;
  stroke-dasharray: 4 3;
}
#d5 .bar {
  transform-box: fill-box;
  transform-origin: left center;
}
@keyframes d5-drain1 {
  0% {
    transform: scaleX(1);
  }
  100% {
    transform: scaleX(0.72);
  }
}
@keyframes d5-drain2 {
  0% {
    transform: scaleX(0.72);
  }
  100% {
    transform: scaleX(0.42);
  }
}
@keyframes d5-refill {
  0% {
    transform: scaleX(0.42);
  }
  100% {
    transform: scaleX(1);
  }
}
@keyframes d5-bolt {
  0% {
    transform: translateY(-16px);
    opacity: 0;
  }
  40% {
    opacity: 1;
    transform: translateY(0);
  }
  100% {
    opacity: 0;
    transform: translateY(0);
  }
}
@keyframes d5-in {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}
/* One bar, three chained transform animations: the later one wins while it
   runs or fills, so the bar drains, drains past the threshold, then refills. */
#d5 .pbar {
  animation:
    d5-drain1 1.6s linear forwards,
    d5-drain2 1.6s linear 2.4s forwards,
    d5-refill 0.5s ease-out 5.1s forwards;
}
#d5 .bolt1 {
  opacity: 0;
  animation: d5-bolt 1s ease-out 1.3s;
}
#d5 .bolt2 {
  opacity: 0;
  animation: d5-bolt 1s ease-out 4.1s;
}
#d5 .noop {
  opacity: 0;
  animation:
    d5-in 0.4s ease-out 1.6s forwards,
    d5-in 0.4s ease-out reverse 2.8s forwards;
}
#d5 .bump {
  opacity: 0;
  animation: d5-in 0.4s ease-out 5.2s forwards;
}

@keyframes d6-in {
  from {
    opacity: 0;
    transform: scale(0.6);
  }
  to {
    opacity: 1;
    transform: scale(1);
  }
}
@keyframes d6-approach {
  0% {
    transform: translate(0, 0);
    opacity: 0;
  }
  30% {
    opacity: 1;
  }
  60% {
    transform: translate(-46px, 0);
  }
  78% {
    transform: translate(-34px, 0);
  }
  100% {
    transform: translate(-38px, 0);
    opacity: 1;
  }
}
#d6 .slot {
  transform-box: fill-box;
  transform-origin: center;
  opacity: 0;
}
#d6 .s1 {
  animation: d6-in 0.4s ease-out 0.3s forwards;
}
#d6 .s2 {
  animation: d6-in 0.4s ease-out 0.7s forwards;
}
#d6 .s3 {
  animation: d6-in 0.4s ease-out 1.1s forwards;
}
#d6 .s4 {
  animation: d6-in 0.4s ease-out 1.5s forwards;
}
#d6 .s5 {
  animation: d6-in 0.4s ease-out 1.9s forwards;
}
#d6 .s6 {
  animation: d6-in 0.4s ease-out 2.3s forwards;
}
#d6 .reject {
  opacity: 0;
  animation: d6-approach 1.6s ease-in-out 2.8s forwards;
}
#d6 .panic {
  opacity: 0;
  /* settle visible so the resting frame still shows why #31 was rejected */
  animation: d6-stay 0.4s ease-out 4.2s forwards;
}
@keyframes d6-stay {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}

@keyframes d7-flash {
  0%,
  100% {
    fill: var(--teal-soft);
  }
  45%,
  65% {
    fill: color-mix(in srgb, var(--teal) 30%, var(--teal-soft));
  }
}
@keyframes d7-in {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}
#d7 .wholeblob {
  animation: d7-flash 2.2s ease-in-out 0.8s 2;
}
#d7 .onefield {
  animation: d7-flash 2.2s ease-in-out 0.8s 2;
}
#d7 .u1 {
  opacity: 0;
  animation: d7-in 0.5s ease-out 1.6s forwards;
}
#d7 .u2 {
  opacity: 0;
  animation: d7-in 0.5s ease-out 1.6s forwards;
}

@keyframes d8-remove {
  0%,
  40% {
    opacity: 1;
  }
  60%,
  100% {
    opacity: 0;
  }
}
@keyframes d8-move {
  0%,
  55% {
    transform: translateX(0);
  }
  85%,
  100% {
    transform: translateX(-264px);
  }
}
@keyframes d8-tail {
  0%,
  70% {
    opacity: 1;
  }
  95%,
  100% {
    opacity: 0.18;
  }
}
@keyframes d8-in {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}
#d8 .gone {
  animation: d8-remove 3s ease-in-out forwards;
}
#d8 .mover {
  animation: d8-move 3s ease-in-out forwards;
}
#d8 .tail {
  animation: d8-tail 3s ease-in-out forwards;
}
#d8 .note1 {
  opacity: 0;
  animation: d8-in 0.5s ease-out 1s forwards;
}
#d8 .note2 {
  opacity: 0;
  animation: d8-in 0.5s ease-out 1.7s forwards;
}
#d8 .note3 {
  opacity: 0;
  animation: d8-in 0.5s ease-out 2.2s forwards;
}
#d8 .note4 {
  opacity: 0;
  animation: d8-in 0.5s ease-out 2.7s forwards;
}

#d9 .bar {
  transform-box: fill-box;
  transform-origin: left center;
}
@keyframes d9-rise {
  from {
    transform: scaleX(0.3);
  }
  to {
    transform: scaleX(0.85);
  }
}
@keyframes d9-in {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}
@keyframes d9-arrive {
  0% {
    transform: translateY(26px);
    opacity: 0;
  }
  100% {
    transform: translateY(0);
    opacity: 1;
  }
}
#d9 .gidx {
  animation: d9-rise 3.4s linear forwards;
}
#d9 .alice {
  animation: d9-arrive 0.7s ease-out 1.6s both;
}
#d9 .delta {
  opacity: 0;
  animation: d9-in 0.5s ease-out 2.3s forwards;
}
#d9 .dline {
  opacity: 0;
  animation: d9-in 0.5s ease-out 2.3s forwards;
}
/* Ghost entries settle at partial opacity — visibly "untouched". */
@keyframes d9-ghost-in {
  from {
    opacity: 0;
  }
  to {
    opacity: 0.45;
  }
}
#d9 .ghost {
  opacity: 0;
  animation: d9-ghost-in 0.5s ease-out 3s forwards;
}

/* d10 — checkpoints: entries append left-to-right, then a historical query
   probes cells by binary search and settles on the last one ≤ the target. */
@keyframes d10-in {
  from {
    opacity: 0;
    transform: translateY(6px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}
@keyframes d10-flash {
  0%,
  100% {
    stroke-width: 1.2;
  }
  40%,
  70% {
    stroke: var(--ink);
    stroke-width: 2.6;
  }
}
@keyframes d10-stay {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}
#d10 .cp1,
#d10 .cp2,
#d10 .cp3,
#d10 .cp4 {
  transform-box: fill-box;
  transform-origin: center;
  opacity: 0;
}
#d10 .cp1 {
  animation: d10-in 0.4s ease-out 0.3s forwards;
}
#d10 .cp2 {
  animation: d10-in 0.4s ease-out 0.7s forwards;
}
#d10 .cp3 {
  animation: d10-in 0.4s ease-out 1.1s forwards;
}
#d10 .cp4 {
  animation: d10-in 0.4s ease-out 1.5s forwards;
}
#d10 .cnt {
  opacity: 0;
  animation: d10-stay 0.5s ease-out 2s forwards;
}
#d10 .q {
  opacity: 0;
  animation: d10-stay 0.5s ease-out 2.6s forwards;
}
/* Probe order mirrors the code: check the newest checkpoint first,
   then binary-search down to the last one at or before the target. */
#d10 .pr3 {
  animation: d10-flash 0.9s ease-in-out 3.2s;
}
#d10 .plbl3 {
  opacity: 0;
  animation: d10-stay 0.4s ease-out 3.5s forwards;
}
#d10 .pr2 {
  animation: d10-flash 0.9s ease-in-out 4s;
}
#d10 .plbl2 {
  opacity: 0;
  animation: d10-stay 0.4s ease-out 4.3s forwards;
}
#d10 .winring {
  opacity: 0;
  fill: none;
  stroke: var(--teal);
  stroke-width: 2.2;
  animation: d10-stay 0.5s ease-out 4.6s forwards;
}
#d10 .ans {
  opacity: 0;
  animation: d10-stay 0.5s ease-out 4.8s forwards;
}

@keyframes d11-fade {
  from {
    opacity: 1;
  }
  to {
    opacity: 0.16;
  }
}
@keyframes d11-glow {
  0% {
    stroke-width: 1.2;
  }
  60% {
    stroke-width: 3;
  }
  100% {
    stroke-width: 2;
  }
}
@keyframes d11-in {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}
@keyframes d11-relight {
  to {
    opacity: 1;
  }
}
#d11 .leaves {
  animation: d11-fade 1.8s ease-in 1s forwards;
}
#d11 .proof {
  animation:
    d11-fade 1.8s ease-in 1s forwards,
    d11-relight 0.7s ease-out 3.4s forwards;
}
#d11 .proof .cell {
  animation: d11-glow 0.7s ease-out 3.4s forwards;
}
#d11 .root {
  animation: d11-glow 1.4s ease-out 2.4s forwards;
}
#d11 .onchain {
  opacity: 0;
  animation: d11-in 0.6s ease-out 2.6s forwards;
}
#d11 .claimcap {
  opacity: 0;
  animation: d11-in 0.6s ease-out 3.6s forwards;
}
#d11 .claim {
  opacity: 0;
  animation: d11-in 0.6s ease-out 4.3s forwards;
}

@keyframes d12-spawn {
  0% {
    opacity: 0;
    transform: translateX(-40px) scale(0.7);
  }
  100% {
    opacity: 1;
    transform: translateX(0) scale(1);
  }
}
@keyframes d12-in {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}
#d12 .pair {
  transform-box: fill-box;
  transform-origin: center;
  opacity: 0;
}
#d12 .w1 {
  opacity: 0;
  animation: d12-in 0.4s ease-out 0.4s forwards;
}
#d12 .w2 {
  opacity: 0;
  animation: d12-in 0.4s ease-out 1.1s forwards;
}
#d12 .w3 {
  opacity: 0;
  animation: d12-in 0.4s ease-out 1.8s forwards;
}
#d12 .pr1 {
  animation: d12-spawn 0.7s ease-out 0.4s forwards;
}
#d12 .pr2 {
  animation: d12-spawn 0.7s ease-out 1.1s forwards;
}
#d12 .pr3 {
  animation: d12-spawn 0.7s ease-out 1.8s forwards;
}
#d12 .reg1 {
  opacity: 0;
  animation: d12-in 0.4s ease-out 0.8s forwards;
}
#d12 .reg2 {
  opacity: 0;
  animation: d12-in 0.4s ease-out 1.5s forwards;
}
#d12 .reg3 {
  opacity: 0;
  animation: d12-in 0.4s ease-out 2.2s forwards;
}
#d12 .iso {
  opacity: 0;
  animation: d12-in 0.6s ease-out 2.7s forwards;
}

/* Color utilities — SVG presentation attributes (fill="var(--x)") lose to any
   CSS rule above, so accent colors must be classes. Keep these last: they
   share specificity with .cell/.wire/text rules and win on source order. */
.ssd svg .fill-ink {
  fill: var(--ink);
}
.ssd svg .fill-amber {
  fill: var(--amber);
}
.ssd svg .fill-teal {
  fill: var(--teal);
}
.ssd svg .fill-rose {
  fill: var(--rose);
}
.ssd svg .fill-danger {
  fill: var(--danger);
}
.ssd svg .fill-none {
  fill: none;
}
.ssd svg .stroke-ink {
  stroke: var(--ink);
}
.ssd svg .stroke-teal {
  stroke: var(--teal);
}
.ssd svg .stroke-danger {
  stroke: var(--danger);
}
`;

const CAPTIONS = {};
const SVGS = {
    d0: (<svg viewBox="0 0 660 192" role="img" aria-label="Interactive comparison of storage expiry outcomes and restoration methods. An expired contract instance entry is archived; contract code is a separate entry with its own TTL. An expired persistent key is archived individually. Either can be restored automatically through an invocation restore list or manually with RestoreFootprintOp. An expired temporary entry is deleted permanently.">
      <text x="105" y="16" textAnchor="middle" className="lbl">
        instance()
      </text>
      <g className="d0-entry d0-entry-inst anim">
        <rect className="cell cell-inst" x="30" y="26" width="150" height="48"/>
        <text x="105" y="48" textAnchor="middle" className="lbl-s">
          contract instance
        </text>
        <text x="105" y="65" textAnchor="middle" className="lbl-s mono">
          Admin, Config…
        </text>
      </g>
      <g className="d0-hatch d0-hatch-inst anim">
        <line className="hatch" x1="42" y1="72" x2="86" y2="28"/>
        <line className="hatch" x1="74" y1="72" x2="118" y2="28"/>
        <line className="hatch" x1="106" y1="72" x2="150" y2="28"/>
        <line className="hatch" x1="138" y1="72" x2="176" y2="34"/>
      </g>
      <rect className="ttl-track" x="30" y="82" width="150" height="6"/>
      <rect className="ttl-fill-inst bar anim" x="30" y="82" width="150" height="6"/>
      <line className="d0-arrow" x1="105" y1="94" x2="105" y2="110"/>
      <path className="d0-arrowhead" d="M101 106 L105 112 L109 106"/>
      <text x="105" y="104" textAnchor="middle" className="lbl-s d0-expiry">
        TTL expires
      </text>
      <g className="d0-outcome d0-inst-archived anim">
        <rect className="cell d0-result-inst" x="25" y="119" width="160" height="68"/>
        <text x="105" y="139" textAnchor="middle" className="lbl d0-result-title">
          ARCHIVED
        </text>
        <text x="105" y="157" textAnchor="middle" className="lbl-s">
          contract instance entry
        </text>
        <text x="105" y="177" textAnchor="middle" className="lbl-s">
          code has its own TTL
        </text>
      </g>
      <g className="d0-inst-restored">
        <rect className="cell d0-result-inst" x="25" y="119" width="160" height="68"/>
        <text x="105" y="141" textAnchor="middle" className="lbl d0-result-title">
          RESTORED
        </text>
        <text x="105" y="161" textAnchor="middle" className="lbl-s">
          instance entry
          <tspan x="105" dy="15">
            + code, if also archived
          </tspan>
        </text>
      </g>

      <text x="330" y="16" textAnchor="middle" className="lbl">
        persistent()
      </text>
      <g className="d0-entry d0-entry-pers anim">
        <rect className="cell cell-pers" x="255" y="26" width="150" height="48"/>
        <text x="330" y="48" textAnchor="middle" className="lbl-s mono">
          Balance(alice)
        </text>
        <text x="330" y="65" textAnchor="middle" className="lbl-s mono">
          → 1_000_000
        </text>
      </g>
      <g className="d0-hatch d0-hatch-pers anim">
        <line className="hatch" x1="267" y1="72" x2="311" y2="28"/>
        <line className="hatch" x1="299" y1="72" x2="343" y2="28"/>
        <line className="hatch" x1="331" y1="72" x2="375" y2="28"/>
        <line className="hatch" x1="363" y1="72" x2="401" y2="34"/>
      </g>
      <rect className="ttl-track" x="255" y="82" width="150" height="6"/>
      <rect className="ttl-fill-pers bar anim" x="255" y="82" width="150" height="6"/>
      <line className="d0-arrow" x1="330" y1="94" x2="330" y2="110"/>
      <path className="d0-arrowhead" d="M326 106 L330 112 L334 106"/>
      <text x="330" y="104" textAnchor="middle" className="lbl-s d0-expiry">
        TTL expires
      </text>
      <g className="d0-outcome d0-pers-archived anim">
        <rect className="cell d0-result-pers" x="250" y="119" width="160" height="68"/>
        <text x="330" y="139" textAnchor="middle" className="lbl d0-result-title">
          ARCHIVED
        </text>
        <text x="330" y="157" textAnchor="middle" className="lbl-s">
          one persistent entry
        </text>
        <text x="330" y="177" textAnchor="middle" className="lbl-s">
          independent TTL
        </text>
      </g>
      <g className="d0-pers-restored">
        <rect className="cell d0-result-pers" x="250" y="119" width="160" height="68"/>
        <text x="330" y="141" textAnchor="middle" className="lbl d0-result-title">
          RESTORED
        </text>
        <text x="330" y="169" textAnchor="middle" className="lbl-s">
          this exact key only
        </text>
      </g>

      <text x="555" y="16" textAnchor="middle" className="lbl">
        temporary()
      </text>
      <g className="d0-entry d0-entry-temp anim">
        <rect className="cell cell-temp" x="480" y="26" width="150" height="48"/>
        <text x="555" y="48" textAnchor="middle" className="lbl-s mono">
          Allowance(a,b)
        </text>
        <text x="555" y="65" textAnchor="middle" className="lbl-s mono">
          → 500
        </text>
      </g>
      <rect className="ttl-track" x="480" y="82" width="150" height="6"/>
      <rect className="ttl-fill-temp bar anim" x="480" y="82" width="150" height="6"/>
      <line className="d0-arrow" x1="555" y1="94" x2="555" y2="110"/>
      <path className="d0-arrowhead" d="M551 106 L555 112 L559 106"/>
      <text x="555" y="104" textAnchor="middle" className="lbl-s d0-expiry">
        TTL expires
      </text>
      <g className="d0-outcome anim">
        <rect className="cell d0-result-temp" x="475" y="119" width="160" height="68"/>
        <text x="555" y="139" textAnchor="middle" className="lbl d0-result-title">
          DELETED
        </text>
        <text x="555" y="157" textAnchor="middle" className="lbl-s">
          permanent
        </text>
        <text x="555" y="177" textAnchor="middle" className="lbl-s">
          no restore path
        </text>
      </g>
    </svg>),
    d1: (<svg viewBox="0 0 660 170" role="img" aria-label="Animation: every invocation loads the contract instance entry, so its config needs no separate footprint entry.">
      <text x="120" y="52" textAnchor="middle" className="lbl">
        invocations
      </text>
      <circle className="inv anim fill-ink" cx="60" cy="86" r="5"/>
      <circle className="inv inv2 anim fill-ink" cx="60" cy="86" r="5"/>
      <circle className="inv inv3 anim fill-ink" cx="60" cy="86" r="5"/>
      <line className="wire" x1="52" y1="86" x2="196" y2="86"/>
      <rect className="cell cell-inst box anim" x="210" y="30" width="240" height="112" rx="10"/>
      <text x="330" y="54" textAnchor="middle" className="lbl fill-amber">
        contract instance — one entry
      </text>
      <rect className="cell" x="232" y="66" width="60" height="26" rx="4"/>
      <text x="262" y="83" textAnchor="middle" className="lbl-s mono">
        Admin
      </text>
      <rect className="cell" x="300" y="66" width="60" height="26" rx="4"/>
      <text x="330" y="83" textAnchor="middle" className="lbl-s mono">
        Token0
      </text>
      <rect className="cell" x="368" y="66" width="60" height="26" rx="4"/>
      <text x="398" y="83" textAnchor="middle" className="lbl-s mono">
        Token1
      </text>
      <rect className="cell" x="232" y="100" width="94" height="26" rx="4"/>
      <text x="279" y="117" textAnchor="middle" className="lbl-s mono">
        Reserve0
      </text>
      <rect className="cell" x="334" y="100" width="94" height="26" rx="4"/>
      <text x="381" y="117" textAnchor="middle" className="lbl-s mono">
        Reserve1
      </text>
      <text x="330" y="162" textAnchor="middle" className="lbl-s">
        loaded with each invocation → no separate config footprint entry
      </text>
    </svg>),
    d2: (<svg viewBox="0 0 660 190" role="img" aria-label="Animation: one shared map entry swells toward the 64-kibibyte entry cap, while one-entry-per-user stays small and supports independent access.">
      <g className="badside anim">
        <text x="165" y="22" textAnchor="middle" className="lbl">
          ✗ one shared map
        </text>
        <rect className="cell blob anim" x="105" y="42" width="120" height="86" rx="8"/>
        <text x="165" y="76" textAnchor="middle" className="lbl-s mono">
          Map&lt;Address,i128&gt;
        </text>
        <text x="165" y="94" textAnchor="middle" className="lbl-s">
          every user, one entry
        </text>
      </g>
      <text x="165" y="166" textAnchor="middle" className="lbl warn anim fill-danger">
        → 64 KiB cap · rewrites · contention
      </text>

      <line className="wire dashed" x1="330" y1="30" x2="330" y2="160"/>

      <text x="495" y="22" textAnchor="middle" className="lbl">
        ✓ one entry per holder
      </text>
      <g className="u1 anim">
        <rect className="cell cell-pers" x="390" y="40" width="210" height="24" rx="4"/>
        <text x="495" y="56" textAnchor="middle" className="lbl-s mono">
          Balance(alice) → 120
        </text>
      </g>
      <g className="u2 anim">
        <rect className="cell cell-pers" x="390" y="70" width="210" height="24" rx="4"/>
        <text x="495" y="86" textAnchor="middle" className="lbl-s mono">
          Balance(bob) → 7_500
        </text>
      </g>
      <g className="u3 anim">
        <rect className="cell cell-pers" x="390" y="100" width="210" height="24" rx="4"/>
        <text x="495" y="116" textAnchor="middle" className="lbl-s mono">
          Balance(carol) → 41
        </text>
      </g>
      <g className="u4 anim">
        <text x="495" y="146" textAnchor="middle" className="lbl-s">
          …one independently addressed entry per user,
        </text>
        <text x="495" y="162" textAnchor="middle" className="lbl-s">
          transactions touch only the entries they need
        </text>
      </g>
    </svg>),
    d3: (<svg viewBox="0 0 660 190" role="img" aria-label="Animation: a two-dimensional key like owner and spender maps to exactly one independent ledger entry.">
      <text x="120" y="40" textAnchor="end" className="lbl">
        owners ↓
      </text>
      <text x="255" y="22" textAnchor="middle" className="lbl">
        spenders →
      </text>
      <g>
        <rect className="cell" x="140" y="34" width="70" height="34" rx="4"/>
        <rect className="cell" x="218" y="34" width="70" height="34" rx="4"/>
        <rect className="cell" x="296" y="34" width="70" height="34" rx="4"/>
        <rect className="cell" x="140" y="76" width="70" height="34" rx="4"/>
        <rect className="cell hit anim" x="218" y="76" width="70" height="34" rx="4"/>
        <rect className="cell" x="296" y="76" width="70" height="34" rx="4"/>
        <rect className="cell" x="140" y="118" width="70" height="34" rx="4"/>
        <rect className="cell" x="218" y="118" width="70" height="34" rx="4"/>
        <rect className="cell" x="296" y="118" width="70" height="34" rx="4"/>
      </g>
      <g className="keylbl anim">
        <line className="wire" x1="366" y1="93" x2="428" y2="93"/>
        <rect className="cell cell-pers" x="430" y="70" width="196" height="46" rx="6"/>
        <text x="528" y="89" textAnchor="middle" className="lbl-s mono">
          Allowance(alice, bob)
        </text>
        <text x="528" y="105" textAnchor="middle" className="lbl-s">
          one independent entry per pair
        </text>
      </g>
      <text x="330" y="180" textAnchor="middle" className="lbl-s">
        every (owner, spender) combination = its own ledger entry — no nested
        maps
      </text>
    </svg>),
    d4: (<svg viewBox="0 0 660 200" role="img" aria-label="Animation: a temporary allowance entry is deleted when its TTL runs out, and timestamp-keyed price-history entries are deleted as their derived TTLs expire.">
      <g className="cell1 anim">
        <rect className="cell cell-temp" x="40" y="34" width="190" height="52" rx="6"/>
        <text x="135" y="56" textAnchor="middle" className="lbl-s mono">
          Allowance(from, spender)
        </text>
        <text x="135" y="72" textAnchor="middle" className="lbl-s mono">
          &#123; amount, live_until_ledger &#125;
        </text>
      </g>
      <rect className="ttl-track" x="40" y="98" width="190" height="6"/>
      <rect className="ttl-fill-temp bar b1 anim" x="40" y="98" width="190" height="6"/>
      <text x="40" y="122" className="lbl-s">
        TTL aligned to the deadline when possible
      </text>
      <text x="135" y="70" textAnchor="middle" className="lbl gonelbl anim fill-rose">
        deleted without a cleanup transaction
      </text>

      <text x="470" y="26" textAnchor="middle" className="lbl">
        self-pruning oracle history
      </text>
      <g className="old anim">
        <rect className="cell cell-temp" x="330" y="40" width="56" height="34" rx="4"/>
        <text x="358" y="61" textAnchor="middle" className="lbl-s mono">
          t−4
        </text>
      </g>
      <rect className="cell cell-temp" x="394" y="40" width="56" height="34" rx="4"/>
      <text x="422" y="61" textAnchor="middle" className="lbl-s mono">
        t−3
      </text>
      <rect className="cell cell-temp" x="458" y="40" width="56" height="34" rx="4"/>
      <text x="486" y="61" textAnchor="middle" className="lbl-s mono">
        t−2
      </text>
      <rect className="cell cell-temp" x="522" y="40" width="56" height="34" rx="4"/>
      <text x="550" y="61" textAnchor="middle" className="lbl-s mono">
        t−1
      </text>
      <g className="new anim">
        <rect className="cell cell-temp" x="586" y="40" width="40" height="34" rx="4"/>
        <text x="606" y="61" textAnchor="middle" className="lbl-s mono">
          t
        </text>
      </g>
      <text x="470" y="100" textAnchor="middle" className="lbl-s">
        one entry per price round, keyed by timestamp;
      </text>
      <text x="470" y="116" textAnchor="middle" className="lbl-s">
        TTL derived from retention → old rounds can expire independently
      </text>
      <text x="330" y="180" textAnchor="middle" className="lbl-s">
        temporary entries are deleted on expiry without a cleanup transaction;
        rent is half the persistent rate
      </text>
    </svg>),
    d5: (<svg viewBox="0 0 660 190" role="img" aria-label="Animation: extend_ttl is a no-op while plenty of TTL remains, and extends the TTL to the bump amount once it is at or below the threshold.">
      <text x="60" y="30" className="lbl">
        TTL of <tspan className="mono">Balance(alice)</tspan>
      </text>
      <rect className="ttl-track" x="60" y="70" width="540" height="14" rx="3"/>
      <rect className="extend-zone" x="60" y="70" width="324" height="14" rx="3"/>
      <text x="222" y="110" textAnchor="middle" className="lbl-s fill-danger">
        in this zone, an extend_ttl() call extends the TTL
      </text>
      <rect className="ttl-fill-pers bar pbar anim" x="60" y="70" width="540" height="14" rx="3"/>
      <line className="threshold" x1="384" y1="58" x2="384" y2="96"/>
      <text x="384" y="52" textAnchor="middle" className="lbl-s fill-danger">
        THRESHOLD
      </text>
      <text x="60" y="110" className="lbl-s">
        0
      </text>
      <text x="600" y="110" textAnchor="end" className="lbl-s">
        BUMP
      </text>
      <g className="bolt1 anim">
        <text x="470" y="46" textAnchor="middle" className="lbl fill-ink">
          extend_ttl()
        </text>
      </g>
      <text x="470" y="132" textAnchor="middle" className="lbl-s noop anim">
        above threshold → extend_ttl is a no-op
      </text>
      <g className="bolt2 anim">
        <text x="270" y="46" textAnchor="middle" className="lbl fill-ink">
          extend_ttl()
        </text>
      </g>
      <text x="270" y="132" textAnchor="middle" className="lbl-s bump anim fill-teal">
        at or below threshold → extended to BUMP · rent charged with transaction fees
      </text>
      <text x="330" y="160" textAnchor="middle" className="lbl-s">
        if called on every access → at most one extension per 17,280 ledgers
      </text>
      <text x="330" y="178" textAnchor="middle" className="lbl-s">
        not to scale — with THRESHOLD = BUMP − 17,280 ledgers, the no-op zone
        is only the top ~3% of the bar
      </text>
    </svg>),
    d6: (<svg viewBox="0 0 660 160" role="img" aria-label="Animation: a list inside one entry fills up to the hard cap the contract chose for itself; the next insert is rejected by contract code, not by a network limit.">
      <rect className="cell cell-pers" x="60" y="40" width="400" height="60" rx="8"/>
      <text x="260" y="30" textAnchor="middle" className="lbl fill-teal">
        ResList — ONE entry, hard cap in code
      </text>
      <rect className="cell slot s1 anim" x="76" y="54" width="56" height="32" rx="4"/>
      <text x="104" y="75" textAnchor="middle" className="lbl-s mono">
        USDC
      </text>
      <rect className="cell slot s2 anim" x="140" y="54" width="56" height="32" rx="4"/>
      <text x="168" y="75" textAnchor="middle" className="lbl-s mono">
        XLM
      </text>
      <rect className="cell slot s3 anim" x="204" y="54" width="56" height="32" rx="4"/>
      <text x="232" y="75" textAnchor="middle" className="lbl-s mono">
        EURC
      </text>
      <rect className="cell slot s4 anim" x="268" y="54" width="56" height="32" rx="4"/>
      <text x="296" y="75" textAnchor="middle" className="lbl-s mono">
        wBTC
      </text>
      <rect className="cell slot s5 anim" x="332" y="54" width="56" height="32" rx="4"/>
      <text x="360" y="75" textAnchor="middle" className="lbl-s mono">
        wETH
      </text>
      <rect className="cell slot s6 anim" x="396" y="54" width="48" height="32" rx="4"/>
      <text x="420" y="75" textAnchor="middle" className="lbl-s mono">
        …30
      </text>
      <g className="reject anim">
        <rect className="cell stroke-danger" x="530" y="54" width="56" height="32" rx="4"/>
        <text x="558" y="75" textAnchor="middle" className="lbl-s mono fill-danger">
          #31
        </text>
      </g>
      <text x="558" y="114" textAnchor="middle" className="lbl-s panic anim fill-danger">
        <tspan x="558">rejected: contract&apos;s own cap</tspan>
        <tspan x="558" dy="14">
          — not a network limit
        </tspan>
      </text>
      <text x="260" y="130" textAnchor="middle" className="lbl-s">
        whole list read in 1 footprint entry · iterate in memory
      </text>
    </svg>),
    d7: (<svg viewBox="0 0 660 200" role="img" aria-label="Animation: a packed entry rewrites the whole blob on any update, while split entries update one small piece at a time.">
      <text x="165" y="24" textAnchor="middle" className="lbl">
        packed — read/written together
      </text>
      <rect className="cell cell-pers wholeblob anim" x="55" y="36" width="220" height="92" rx="8"/>
      <text x="165" y="58" textAnchor="middle" className="lbl-s mono fill-ink">
        Positions(user)
      </text>
      <text x="165" y="78" textAnchor="middle" className="lbl-s mono fill-ink">
        liabilities · collateral · supply
      </text>
      <text x="165" y="98" textAnchor="middle" className="lbl-s fill-ink">
        all user positions = 1 read
      </text>
      <text x="165" y="150" textAnchor="middle" className="lbl-s u1 anim">
        any update rewrites the whole blob
      </text>

      <line className="wire dashed" x1="330" y1="30" x2="330" y2="170"/>

      <text x="495" y="24" textAnchor="middle" className="lbl">
        split — updated independently
      </text>
      <rect className="cell cell-pers onefield anim" x="390" y="36" width="210" height="24" rx="4"/>
      <text x="495" y="52" textAnchor="middle" className="lbl-s mono fill-ink">
        ResData(asset) — rates, hot
      </text>
      <rect className="cell cell-pers" x="390" y="68" width="210" height="24" rx="4"/>
      <text x="495" y="84" textAnchor="middle" className="lbl-s mono">
        ResConfig(asset) — admin, cold
      </text>
      <text x="495" y="150" textAnchor="middle" className="lbl-s u2 anim">
        hot data updates without rewriting cold config
      </text>
      <text x="330" y="188" textAnchor="middle" className="lbl-s">
        heuristic: pack data usually read and written together
      </text>
    </svg>),
    d8: (<svg viewBox="0 0 660 214" role="img" aria-label="Animation: swap-and-pop removal in four steps — read the last item, move it into the removed slot, fix its reverse pointer, remove the tail — all in constant time.">
      <text x="330" y="22" textAnchor="middle" className="lbl">
        remove C from &#123;A B C D E&#125; — swap-and-pop, O(1)
      </text>
      <text x="93" y="52" textAnchor="middle" className="lbl-s mono">
        idx 0
      </text>
      <text x="225" y="52" textAnchor="middle" className="lbl-s mono">
        idx 1
      </text>
      <text x="357" y="52" textAnchor="middle" className="lbl-s mono">
        idx 2
      </text>
      <text x="489" y="52" textAnchor="middle" className="lbl-s mono">
        idx 3
      </text>
      <text x="621" y="52" textAnchor="middle" className="lbl-s mono">
        idx 4
      </text>
      <rect className="cell cell-pers" x="45" y="62" width="96" height="40" rx="5"/>
      <text x="93" y="87" textAnchor="middle" className="lbl mono fill-ink">
        A
      </text>
      <rect className="cell cell-pers" x="177" y="62" width="96" height="40" rx="5"/>
      <text x="225" y="87" textAnchor="middle" className="lbl mono fill-ink">
        B
      </text>
      <g className="gone anim">
        <rect className="cell cell-pers" x="309" y="62" width="96" height="40" rx="5"/>
        <text x="357" y="87" textAnchor="middle" className="lbl mono fill-ink">
          C
        </text>
      </g>
      <rect className="cell cell-pers" x="441" y="62" width="96" height="40" rx="5"/>
      <text x="489" y="87" textAnchor="middle" className="lbl mono fill-ink">
        D
      </text>
      <g className="mover anim">
        <rect className="cell cell-pers" x="573" y="62" width="96" height="40" rx="5"/>
        <text x="621" y="87" textAnchor="middle" className="lbl mono fill-ink">
          E
        </text>
      </g>
      <rect className="cell tail anim fill-none dashed" x="573" y="62" width="96" height="40" rx="5"/>
      <text x="264" y="122" className="lbl-s note1 anim">
        1 · read the last item
      </text>
      <text x="264" y="138" className="lbl-s note2 anim">
        2 · move it into the hole
      </text>
      <text x="264" y="154" className="lbl-s note3 anim">
        3 · fix its reverse pointer
      </text>
      <text x="264" y="170" className="lbl-s note4 anim">
        4 · remove the tail
      </text>
      <text x="330" y="200" textAnchor="middle" className="lbl-s">
        a constant number of entry updates, regardless of set size — order is
        not preserved
      </text>
    </svg>),
    d9: (<svg viewBox="0 0 660 216" role="img" aria-label="Animation: a global cumulative index rises over time; a user who shows up settles only their own delta into accrued; everyone else's entries are untouched.">
      <text x="330" y="22" textAnchor="middle" className="lbl">
        global entry — cumulative rewards-per-share, only ever increases
      </text>
      <rect className="cell cell-pers" x="130" y="32" width="400" height="34" rx="6"/>
      <rect className="ttl-track" x="146" y="45" width="368" height="8"/>
      <rect className="bar gidx anim ttl-fill-pers" x="146" y="45" width="368" height="8"/>
      <text x="330" y="86" textAnchor="middle" className="lbl-s mono">
        index: 1.0842… ↑ (advanced lazily when emissions are updated)
      </text>

      <g className="alice anim">
        <rect className="cell cell-pers" x="80" y="118" width="180" height="64" rx="6"/>
        <text x="170" y="136" textAnchor="middle" className="lbl-s mono">
          UserEmis(alice)
        </text>
        <text x="170" y="152" textAnchor="middle" className="lbl-s mono">
          index: 0.9310 → 1.0842
        </text>
        <text x="170" y="168" textAnchor="middle" className="lbl-s mono">
          accrued: 12.40 → 27.72
        </text>
      </g>
      <line className="wire dline anim stroke-teal" x1="220" y1="66" x2="185" y2="116"/>
      <text x="170" y="202" textAnchor="middle" className="lbl-s delta anim fill-teal">
        accrued += shares × Δindex — settles when alice shows up
      </text>

      <g className="ghost anim">
        <rect className="cell dashed" x="330" y="118" width="130" height="64" rx="6"/>
        <text x="395" y="144" textAnchor="middle" className="lbl-s mono">
          UserEmis(bob)
        </text>
        <text x="395" y="161" textAnchor="middle" className="lbl-s">
          untouched
        </text>
        <rect className="cell dashed" x="474" y="118" width="130" height="64" rx="6"/>
        <text x="539" y="144" textAnchor="middle" className="lbl-s mono">
          …× 10,000
        </text>
        <text x="539" y="161" textAnchor="middle" className="lbl-s">
          untouched
        </text>
      </g>
    </svg>),
    d10: (<svg viewBox="0 0 660 216" role="img" aria-label="Animation: voting-power checkpoints append as one persistent entry per change; a query for a past ledger binary-searches the indexed entries and lands on the last checkpoint at or before it.">
      <text x="330" y="20" textAnchor="middle" className="lbl">
        alice&apos;s voting power — one persistent checkpoint entry per change
      </text>
      <text x="105" y="44" textAnchor="middle" className="lbl-s mono">
        idx 0
      </text>
      <text x="245" y="44" textAnchor="middle" className="lbl-s mono">
        idx 1
      </text>
      <text x="385" y="44" textAnchor="middle" className="lbl-s mono">
        idx 2
      </text>
      <text x="525" y="44" textAnchor="middle" className="lbl-s mono">
        idx 3
      </text>
      <g className="cp1 anim">
        <rect className="cell cell-pers" x="45" y="52" width="120" height="44" rx="5"/>
        <text x="105" y="70" textAnchor="middle" className="lbl-s mono">
          ledger 100
        </text>
        <text x="105" y="86" textAnchor="middle" className="lbl-s mono">
          votes 40
        </text>
      </g>
      <g className="cp2 anim">
        <rect className="cell cell-pers" x="185" y="52" width="120" height="44" rx="5"/>
        <text x="245" y="70" textAnchor="middle" className="lbl-s mono">
          ledger 250
        </text>
        <text x="245" y="86" textAnchor="middle" className="lbl-s mono">
          votes 90
        </text>
      </g>
      <g className="cp3 anim">
        <rect className="cell cell-pers pr2 anim" x="325" y="52" width="120" height="44" rx="5"/>
        <text x="385" y="70" textAnchor="middle" className="lbl-s mono">
          ledger 400
        </text>
        <text x="385" y="86" textAnchor="middle" className="lbl-s mono">
          votes 75
        </text>
      </g>
      <g className="cp4 anim">
        <rect className="cell cell-pers pr3 anim" x="465" y="52" width="120" height="44" rx="5"/>
        <text x="525" y="70" textAnchor="middle" className="lbl-s mono">
          ledger 620
        </text>
        <text x="525" y="86" textAnchor="middle" className="lbl-s mono">
          votes 130
        </text>
      </g>
      <rect className="winring anim" x="325" y="52" width="120" height="44" rx="5"/>
      <text x="330" y="122" textAnchor="middle" className="lbl-s cnt anim">
        NumCheckpoints(alice) → 4 — writes touch only the tail + counter
      </text>
      <text x="330" y="148" textAnchor="middle" className="lbl q anim fill-ink">
        voting power at ledger 500? → binary-search the indexes
      </text>
      <text x="525" y="172" textAnchor="middle" className="lbl-s mono plbl3 anim fill-danger">
        620 &gt; 500 ✗
      </text>
      <text x="385" y="172" textAnchor="middle" className="lbl-s mono plbl2 anim fill-teal">
        400 ≤ 500 ✓
      </text>
      <text x="330" y="200" textAnchor="middle" className="lbl-s ans anim">
        last checkpoint at or before ledger 500 → 75 votes · each probe reads
        one entry
      </text>
    </svg>),
    d11: (<svg viewBox="0 0 660 232" role="img" aria-label="Animation: a whole airdrop list collapses to a 32-byte Merkle root on-chain; to claim, alice re-submits her record plus proof, the path from her leaf to the root lights back up as the contract re-hashes it, and only a small Claimed(0) flag is written.">
      <g className="leaves anim">
        <rect className="cell" x="180" y="140" width="100" height="30" rx="4"/>
        <text x="230" y="159" textAnchor="middle" className="lbl-s mono">
          bob, 1200
        </text>
        <rect className="cell" x="300" y="140" width="100" height="30" rx="4"/>
        <text x="350" y="159" textAnchor="middle" className="lbl-s mono">
          carol, 90
        </text>
        <rect className="cell" x="420" y="140" width="100" height="30" rx="4"/>
        <text x="470" y="159" textAnchor="middle" className="lbl-s mono">
          …10,000 more
        </text>
        <line className="wire" x1="230" y1="140" x2="170" y2="106"/>
        <line className="wire" x1="350" y1="140" x2="410" y2="106"/>
        <line className="wire" x1="470" y1="140" x2="410" y2="106"/>
        <rect className="cell" x="370" y="82" width="80" height="24" rx="4"/>
        <text x="410" y="98" textAnchor="middle" className="lbl-s mono">
          h₂₃
        </text>
        <line className="wire" x1="410" y1="82" x2="290" y2="52"/>
      </g>
      <g className="proof anim">
        <rect className="cell anim" x="60" y="140" width="100" height="30" rx="4"/>
        <text x="110" y="159" textAnchor="middle" className="lbl-s mono">
          alice, 500
        </text>
        <line className="wire" x1="110" y1="140" x2="170" y2="106"/>
        <rect className="cell anim" x="130" y="82" width="80" height="24" rx="4"/>
        <text x="170" y="98" textAnchor="middle" className="lbl-s mono">
          h₀₁
        </text>
        <line className="wire" x1="170" y1="82" x2="290" y2="52"/>
      </g>
      <text x="290" y="196" textAnchor="middle" className="lbl-s">
        the full list lives off-chain
      </text>
      <text x="290" y="214" textAnchor="middle" className="lbl-s claimcap anim">
        to claim, alice brings her record + proof — the contract re-hashes her
        path back to the root
      </text>
      <rect className="cell root anim stroke-ink" x="230" y="26" width="120" height="28" rx="5"/>
      <text x="290" y="45" textAnchor="middle" className="lbl-s mono fill-ink">
        RootHash
      </text>
      <text x="222" y="44" textAnchor="end" className="lbl-s onchain anim fill-ink">
        32-byte root in instance storage →
      </text>
      <g className="claim anim">
        <rect className="cell" x="372" y="26" width="104" height="28" rx="5"/>
        <text x="424" y="45" textAnchor="middle" className="lbl-s mono">
          Claimed(0)
        </text>
        <text x="488" y="44" className="lbl-s">
          ← one flag per actual claim
        </text>
      </g>
    </svg>),
    d12: (<svg viewBox="0 0 660 210" role="img" aria-label="Animation: a factory contract deploys one contract per trading pair and keeps the pair registry plus factory configuration; each deployed contract gets its own storage domain.">
      <rect className="cell stroke-ink" x="40" y="46" width="150" height="120" rx="10"/>
      <text x="115" y="72" textAnchor="middle" className="lbl fill-ink">
        factory
      </text>
      <text x="115" y="94" textAnchor="middle" className="lbl-s">
        registry + factory config
      </text>
      <g className="reg1 anim">
        <text x="115" y="114" textAnchor="middle" className="lbl-s mono">
          0 → pair XLM/USDC
        </text>
      </g>
      <g className="reg2 anim">
        <text x="115" y="130" textAnchor="middle" className="lbl-s mono">
          1 → pair XLM/EURC
        </text>
      </g>
      <g className="reg3 anim">
        <text x="115" y="146" textAnchor="middle" className="lbl-s mono">
          2 → pair BTC/USDC
        </text>
      </g>

      <line className="wire dashed w1 anim" x1="190" y1="80" x2="268" y2="60"/>
      <line className="wire dashed w2 anim" x1="190" y1="106" x2="268" y2="106"/>
      <line className="wire dashed w3 anim" x1="190" y1="132" x2="268" y2="152"/>

      <g className="pair pr1 anim">
        <rect className="cell cell-inst" x="270" y="36" width="170" height="46" rx="8"/>
        <text x="355" y="56" textAnchor="middle" className="lbl-s mono">
          pair XLM/USDC
        </text>
        <text x="355" y="72" textAnchor="middle" className="lbl-s">
          own instance · own TTLs
        </text>
      </g>
      <g className="pair pr2 anim">
        <rect className="cell cell-inst" x="270" y="88" width="170" height="46" rx="8"/>
        <text x="355" y="108" textAnchor="middle" className="lbl-s mono">
          pair XLM/EURC
        </text>
        <text x="355" y="124" textAnchor="middle" className="lbl-s">
          own instance · own TTLs
        </text>
      </g>
      <g className="pair pr3 anim">
        <rect className="cell cell-inst" x="270" y="140" width="170" height="46" rx="8"/>
        <text x="355" y="160" textAnchor="middle" className="lbl-s mono">
          pair BTC/USDC
        </text>
        <text x="355" y="176" textAnchor="middle" className="lbl-s">
          own instance · own TTLs
        </text>
      </g>
      <g className="iso anim">
        <text x="545" y="100" textAnchor="middle" className="lbl-s fill-teal">
          independent storage domains:
        </text>
        <text x="545" y="118" textAnchor="middle" className="lbl-s fill-teal">
          pair-local entries do not conflict across pairs
        </text>
      </g>
    </svg>),
};

  const id = `d${n}`;
  const caption = CAPTIONS[id];
  const children = SVGS[id];

  // The first diagram carries the stylesheet so it is present on first paint; the effect covers pages without it.
  useEffect(() => {
    if (document.getElementById("ssd-styles")) return;
    const style = document.createElement("style");
    style.id = "ssd-styles";
    style.textContent = CSS;
    document.head.appendChild(style);
  }, []);

    const ref = useRef(null);
    // .play must live in React state: it gates animation-play-state in CSS, and
    // an imperatively added class would be dropped on the next re-render.
    const [playing, setPlaying] = useState(false);
    const [restored, setRestored] = useState({
        instance: false,
        persistent: false,
    });
    useEffect(() => {
        const el = ref.current;
        if (!el) {
            return undefined;
        }
        const io = new IntersectionObserver((entries) => {
            entries.forEach((entry) => {
                if (entry.isIntersecting) {
                    setPlaying(true);
                    io.unobserve(el);
                }
            });
        }, { threshold: 0.45 });
        io.observe(el);
        return () => io.disconnect();
    }, []);
    const replay = () => {
        const el = ref.current;
        if (!el) {
            return;
        }
        setRestored({ instance: false, persistent: false });
        setPlaying(true);
        // Toggling .play only pauses/resumes; to restart from frame 0 the
        // animations themselves must be torn down and recreated.
        const anims = el.querySelectorAll(".anim");
        anims.forEach((a) => {
            a.style.animation = "none";
        });
        void el.offsetWidth;
        anims.forEach((a) => {
            a.style.animation = "";
        });
    };
    const className = [
        "ssd",
        playing ? "play" : "",
        restored.instance ? "restored-instance" : "",
        restored.persistent ? "restored-persistent" : "",
    ]
        .filter(Boolean)
        .join(" ");
    return (<div className={className} id={id} ref={ref}>
      {n === 0 ? <style id="ssd-styles-inline">{CSS}</style> : null}
      <div className="diagram-controls">
        {id === "d0" ? (<>
            <button className="restore" type="button" aria-pressed={restored.instance} onClick={() => setRestored((current) => ({ ...current, instance: true }))}>
              Restore instance
            </button>
            <button className="restore" type="button" aria-pressed={restored.persistent} onClick={() => setRestored((current) => ({ ...current, persistent: true }))}>
              Restore persistent entry
            </button>
          </>) : null}
        <button className="replay" type="button" onClick={replay}>
          {id === "d0" ? "↻ Replay expiry" : "↻ Replay"}
        </button>
      </div>
      {children}
      {caption ? <p className="caption">{caption}</p> : null}
    </div>);
};
