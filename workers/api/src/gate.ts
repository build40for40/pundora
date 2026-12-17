/**
 * The no-go gate. Invisible, always on. It stops a card whose source text
 * touches grief, illness, money trouble, bodies, race, religion, disability,
 * sexuality, minors or slurs, whatever the dials say. A word list is the thin
 * first version: Nic's prompt rules still apply to the real engine.
 */
const NO_GO =
  /\b(funeral|died|dies|passed away|bereave\w*|grief|cancer|chemo\w*|diagnos\w*|hospital|surgery|overdose|suicid\w*|depress\w*|debt|bankrupt\w*|evict\w*|can'?t afford|redundan\w*|fat|obese|weight|disabled|disability|autis\w*|gay|lesbian|trans|muslim|jewish|christian|hindu|racis\w*|nazi|retard\w*|slut|whore)\b/i;

export function isNoGo(text: string): boolean {
  return NO_GO.test(text);
}
