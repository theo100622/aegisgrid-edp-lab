/** Minimal tree for native EventTarget tests. Exposes accidental HTML parsing as a failure. */
export function createDocument() {
  const document = { activeElement: null, createElement: tag => new Element(tag) };

  /** Implement only the element operations used by the widget. */
  class Element extends EventTarget {
    /** Create an unattached element. */
    constructor(tag) {
      super();
      this.tagName = tag;
      this.children = [];
      this.dataset = {};
      this.attributes = new Map();
    }
    /** Fail immediately if a view tries to interpret text as markup. */
    set innerHTML(value) { throw new Error("Unexpected HTML sink: " + value); }
    /** Attach child elements in document order. */
    append(...nodes) { for (const node of nodes) { node.parent = this; this.children.push(node); } }
    /** Insert a new first child. */
    prepend(node) { node.parent = this; this.children.unshift(node); }
    /** Detach this element from its parent. */
    remove() {
      if (this.parent) this.parent.children = this.parent.children.filter(node => node !== this);
      this.parent = null;
    }
    /** Store an accessibility or presentation attribute. */
    setAttribute(name, value) { this.attributes.set(name, value); }
    /** Clear a previously assigned attribute. */
    removeAttribute(name) { this.attributes.delete(name); }
    /** Track focus changes made during keyboard interaction. */
    focus() { document.activeElement = this; }
    /** Determine whether an element belongs to this subtree. */
    contains(node) { return this === node || this.children.some(child => child.contains(node)); }
  }
  return document;
}
