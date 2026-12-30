// Player-facing copy for secondary threats ("Strays").
// Change these two strings if Max renames the group again.
// Internal ids, URL params (?wildcard= / ?wildcards=) and code identifiers stay as-is.
// Optional aliases: ?stray= / ?strays= (same meaning as wildcard / wildcards).

/** Plural group label shown in settings, lobby and marketing copy. */
export const WILDCARD_GROUP_LABEL = 'Strays';

/** Singular form for one secondary threat ("a Stray", "Max Strays per round"). */
export const WILDCARD_GROUP_SINGULAR = 'Stray';

/** Lowercase plural for mid-sentence use ("…plus strays that…"). */
export function wildcardGroupLower() {
  return WILDCARD_GROUP_LABEL.toLowerCase();
}

/** Lowercase singular. */
export function wildcardGroupSingularLower() {
  return WILDCARD_GROUP_SINGULAR.toLowerCase();
}
