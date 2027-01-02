// Test-only dummy variants. Not shipped, not in the picker or stray pool by default.
export const DUMMY_MAIN_VARIANT = Object.freeze({
  id: 'patientzero-dummy',
  parent: 'patientzero',
  family: 'infected',
  role: 'main',
  twist: 'It waits in the vents.',
  afterChapters: 3,
});

export const DUMMY_STRAY_VARIANT = Object.freeze({
  id: 'faceless-dummy',
  parent: 'faceless',
  family: 'stray-impostors',
  role: 'stray',
  twist: 'It only appears on rescue nights.',
  afterChapters: 3,
});
