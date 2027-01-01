// Future variants subclass the closest monster and override one hook.
// Keep the variant's own id for saves and networking.

export function subclassVariant(Parent, { id, twist = null } = {}) {
  if (typeof Parent !== 'function') throw new Error('variant parent class required');
  return class VariantMonster extends Parent {
    constructor(options = {}) {
      super(options);
      this.kind = id;
      this.variantTwist = twist;
    }
  };
}
