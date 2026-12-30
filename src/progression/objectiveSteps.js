/** Mission progress as discrete steps for XP/Marks payouts. */

export function countObjectiveSteps(game) {
  if (!game?.objectives) return 0;
  const o = game.objectives;
  const m = o.mission;
  const g = game;
  switch (m) {
    case 'fuses':
      return g.installed + (g.world?.powered ? 1 : 0);
    case 'keycard':
      return o.notesFound + (o.hasCard ? 1 : 0);
    case 'radio':
      return (o.carryingRadio ? 1 : 0) + (o.radioPlaced ? 1 : 0);
    case 'rescue':
      return (o.survivor ? 1 : 0) + (o.survivor?.following ? 1 : 0);
    case 'dawn':
      return o.dawnWon || g.mode === 'escaped' ? 3 : Math.min(3, Math.floor((o.dawnElapsed ?? g.seconds) / 120));
    case 'getaway':
      return (o.fuelLoaded || 0) + (o.hasKeys ? 1 : 0) + (o.vehicleStarted ? 1 : 0);
    case 'evidence':
      return Number(o.photos) || 0;
    case 'beacons':
      return (Number(o.beaconsLit) || 0) + (o.extractionReady ? 1 : 0);
    case 'supply':
      return Number(o.delivered) || 0;
    case 'lockdown':
      return (Number(o.breakersSolved) || 0) + (o.doorOpen ? 1 : 0);
    default:
      return g.installed || 0;
  }
}