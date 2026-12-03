const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");

test("manual OS choice survives new tabs when session storage is blocked", () => {
  const groups = [];
  let clickListener;
  let notifyMutation;
  function group() {
    const attrs = new Map();
    const tabs = ["Windows", "macOS"].map((textContent, i) => ({
      textContent,
      selected: i === 0,
      getAttribute() { return String(this.selected); },
      closest() { return this; },
      click() {
        tabs.forEach(tab => { tab.selected = tab === this; });
        clickListener({ target: this });
      },
    }));
    return {
      tabs,
      getAttribute(key) { return attrs.get(key); },
      setAttribute(key, value) { attrs.set(key, value); },
      querySelectorAll() { return tabs; },
    };
  }
  groups.push(group());
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "os-tab-sync.js"), "utf8"), {
    navigator: { platform: "MacIntel", userAgent: "Macintosh" },
    window: { location: { hash: "" }, setTimeout(fn) { fn(); } },
    document: {
      readyState: "complete", documentElement: {},
      querySelectorAll() { return groups; },
      addEventListener(name, listener) { if (name === "click") clickListener = listener; },
    },
    sessionStorage: {
      getItem() { throw new Error("storage blocked"); },
      setItem() { throw new Error("storage blocked"); },
    },
    MutationObserver: class {
      constructor(callback) { notifyMutation = callback; }
      observe() {}
    },
  });
  assert.equal(groups[0].tabs[1].selected, true);
  groups[0].tabs[0].click();
  groups.push(group());
  notifyMutation();
  assert.equal(groups[1].tabs[0].selected, true);
});
