// Keep canonical Stellar Docs links in the same tab without changing their
// absolute URLs in OpenAPI descriptions or other downstream content.
(function () {
  "use strict";

  const docsOrigin = "https://developers.stellar.org";
  const selector = "a[href][target]";

  function normalizeLink(link) {
    if (!link.matches(selector) || link.hasAttribute("download")) return;
    if (link.getAttribute("target").toLowerCase() !== "_blank") return;

    try {
      // No base URL: only absolute links need this override.
      if (new URL(link.getAttribute("href")).origin !== docsOrigin) return;
    } catch {
      return;
    }

    // Preserve the href, rel, and native modifier-click behavior.
    link.setAttribute("target", "_self");
  }

  function normalizeTree(root) {
    if (root.nodeType === 1) normalizeLink(root);
    root.querySelectorAll(selector).forEach(normalizeLink);
  }

  normalizeTree(document);

  // Mintlify can mount or update links after client-side navigation,
  // including links rendered from OpenAPI descriptions.
  const observer = new MutationObserver((mutations) => {
    for (const mutation of mutations) {
      if (mutation.type === "attributes") {
        normalizeLink(mutation.target);
      } else {
        for (const node of mutation.addedNodes) {
          if (node.nodeType === 1) normalizeTree(node);
        }
      }
    }
  });

  observer.observe(document.documentElement, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ["href", "target"],
  });
})();
